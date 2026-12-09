-- Pedidos de canciones: cualquiera con el link de la web puede pedir una canción y ver los pendientes.
-- Desde la web NO se puede editar ni borrar ningún pedido. Cuando una canción se agrega al cancionero,
-- el administrador marca el pedido como "agregada" y deja de aparecer en la lista (pero queda guardado).

create table public.pedidos (
  id           bigint generated always as identity primary key,
  cancion      text not null check (char_length(cancion) between 2 and 120),
  artista      text check (char_length(artista) <= 80),
  link         text check (char_length(link) <= 300 and link ~* '^https?://[^\s]+$'),
  nombre       text check (char_length(nombre) <= 60),
  comentario   text check (char_length(comentario) <= 300),
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'agregada', 'descartada')),
  cancion_slug text,                       -- al agregarla: qué canción del cancionero es
  creado       timestamptz not null default now(),
  resuelto     timestamptz
);
comment on table public.pedidos is 'Canciones que pidieron los músicos desde la web. Pendientes = visibles en la lista.';

-- Seguridad
alter table public.pedidos enable row level security;

-- Permisos por columna: desde la web solo se pueden LEER los datos del pedido
-- y ESCRIBIR los campos del formulario (nunca el estado, las fechas ni el id).
revoke all on public.pedidos from anon, authenticated;
grant select (id, cancion, artista, link, nombre, comentario, creado) on public.pedidos to anon, authenticated;
grant insert (cancion, artista, link, nombre, comentario) on public.pedidos to anon, authenticated;

create policy "Cualquiera ve los pedidos pendientes"
  on public.pedidos for select
  to anon, authenticated
  using (estado = 'pendiente');

create policy "Cualquiera puede pedir una canción"
  on public.pedidos for insert
  to anon, authenticated
  with check (estado = 'pendiente' and resuelto is null and cancion_slug is null);

-- Limpieza y freno anti-spam (se ejecuta antes de guardar cada pedido nuevo)
create function public.preparar_pedido()
returns trigger
language plpgsql
security definer          -- necesita contar todos los pedidos, aunque la web solo vea los pendientes
set search_path = ''
as $$
begin
  new.cancion    := btrim(regexp_replace(new.cancion, '\s+', ' ', 'g'));
  new.artista    := nullif(btrim(regexp_replace(new.artista, '\s+', ' ', 'g')), '');
  new.link       := nullif(btrim(new.link), '');
  new.nombre     := nullif(btrim(regexp_replace(new.nombre, '\s+', ' ', 'g')), '');
  new.comentario := nullif(btrim(new.comentario), '');

  if (select count(*) from public.pedidos where estado = 'pendiente') >= 100 then
    raise exception 'Ya hay 100 canciones pedidas esperando. Avisale al encargado del cancionero.';
  end if;
  if (select count(*) from public.pedidos where creado > now() - interval '1 hour') >= 30 then
    raise exception 'Se hicieron muchos pedidos en la última hora. Probá de nuevo más tarde.';
  end if;
  return new;
end;
$$;
revoke execute on function public.preparar_pedido() from public, anon, authenticated;

create trigger pedidos_preparar
  before insert on public.pedidos
  for each row execute function public.preparar_pedido();

create index pedidos_pendientes on public.pedidos (creado) where estado = 'pendiente';
