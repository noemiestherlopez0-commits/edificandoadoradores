-- Cambiar el tono original Y pasar los acordes al tono nuevo, todo junto.
-- La web calcula la letra con los acordes ya transpuestos y la manda en p_letra.
-- Hace lo mismo que editar_letra + editar_cancion, pero en una sola operación:
-- si una de las dos falla, no se guarda nada (así nunca quedan la etiqueta y los acordes desparejos).
-- Las dos versiones anteriores quedan en canciones_historial.

create or replace function public.editar_cancion_y_letra(
  p_clave text, p_slug text, p_tono text, p_tono_mujer text, p_tono_hombre text,
  p_bpm integer, p_ritmo text, p_letra text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);   -- afuera del bloque: un intento fallido siempre cuenta
  r json;
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;
  begin
    r := public.editar_letra(p_clave, p_slug, p_letra);
    if not coalesce((r->>'ok')::boolean, false) then
      raise exception '%', r->>'error' using errcode = 'P0002';
    end if;
    r := public.editar_cancion(p_clave, p_slug, p_tono, p_tono_mujer, p_tono_hombre, p_bpm, p_ritmo);
    if not coalesce((r->>'ok')::boolean, false) then
      raise exception '%', r->>'error' using errcode = 'P0002';
    end if;
  exception when sqlstate 'P0002' then
    return json_build_object('ok', false, 'error', sqlerrm);   -- se deshace todo lo de este bloque
  end;
  return json_build_object('ok', true, 'error', null);
end;
$$;

revoke execute on function public.editar_cancion_y_letra(text, text, text, text, text, integer, text, text) from public;
grant execute on function public.editar_cancion_y_letra(text, text, text, text, text, integer, text, text) to anon, authenticated;
