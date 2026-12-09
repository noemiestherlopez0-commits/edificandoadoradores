-- Papelera: borrar una canción desde la web, con la clave de edición.
-- La canción NO se elimina: queda marcada con la fecha en "borrada" y deja de verse en la web.
-- Se puede recuperar (desde la web con "Deshacer", o con: update public.canciones set borrada = null where slug = '...').

alter table public.canciones add column borrada timestamptz;
comment on column public.canciones.borrada is 'Si tiene fecha, la canción está en la papelera (no se muestra en la web).';

-- La web solo ve las canciones que no están en la papelera
drop policy "Cualquiera puede leer canciones" on public.canciones;
create policy "Cualquiera puede leer canciones"
  on public.canciones for select
  to anon, authenticated
  using (borrada is null);

-- Mandar a la papelera
create function public.borrar_cancion(p_clave text, p_slug text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;
  update public.canciones set borrada = now() where slug = p_slug and borrada is null;
  if not found then
    return json_build_object('ok', false, 'error', 'No encontré esa canción (quizás ya estaba borrada).');
  end if;
  return json_build_object('ok', true, 'error', null);
end;
$$;

-- Sacar de la papelera (para el botón "Deshacer")
create function public.restaurar_cancion(p_clave text, p_slug text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;
  update public.canciones set borrada = null where slug = p_slug and borrada is not null;
  if not found then
    return json_build_object('ok', false, 'error', 'Esa canción no está en la papelera.');
  end if;
  return json_build_object('ok', true, 'error', null);
end;
$$;

revoke execute on function public.borrar_cancion(text, text) from public;
revoke execute on function public.restaurar_cancion(text, text) from public;
grant execute on function public.borrar_cancion(text, text) to anon, authenticated;
grant execute on function public.restaurar_cancion(text, text) to anon, authenticated;
