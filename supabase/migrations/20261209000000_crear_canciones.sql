-- Cancionero Edificando Adoradores: tabla de canciones, seguridad e historial de cambios.

-- 1) Canciones
create table public.canciones (
  id          bigint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo      text not null,
  artista     text not null default '',
  tono        text not null,
  bpm         smallint check (bpm between 20 and 300),
  ritmo       text check (ritmo in ('rapida', 'lenta')),   -- lo elige el equipo a mano; null = sin elegir
  contenido   text not null,                               -- letra y acordes en formato ChordPro
  fuente      text,                                        -- link de donde se importó
  creada      timestamptz not null default now(),
  actualizada timestamptz not null default now()
);
comment on table public.canciones is 'Canciones del cancionero (letra y acordes en ChordPro).';

-- 2) Seguridad: cualquiera puede LEER; nadie puede escribir desde la web.
--    (Las canciones se cargan desde la conexión de administración, que no pasa por estas reglas.)
alter table public.canciones enable row level security;
create policy "Cualquiera puede leer canciones"
  on public.canciones for select
  to anon, authenticated
  using (true);

-- 3) Historial: cada vez que se edita o borra una canción, se guarda cómo estaba antes.
create table public.canciones_historial (
  id         bigint generated always as identity primary key,
  cancion_id bigint not null,
  operacion  text not null,          -- UPDATE o DELETE
  antes      jsonb not null,         -- la fila completa como estaba
  fecha      timestamptz not null default now()
);
comment on table public.canciones_historial is 'Versiones anteriores de cada canción, para poder deshacer cambios.';
alter table public.canciones_historial enable row level security;   -- sin reglas: nadie lo ve desde la web

create function public.guardar_historial_cancion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.canciones_historial (cancion_id, operacion, antes)
  values (old.id, tg_op, to_jsonb(old));
  if tg_op = 'UPDATE' then
    new.actualizada := now();
    return new;
  end if;
  return old;
end;
$$;
revoke execute on function public.guardar_historial_cancion() from public, anon, authenticated;

create trigger canciones_guardar_historial
  before update or delete on public.canciones
  for each row execute function public.guardar_historial_cancion();
