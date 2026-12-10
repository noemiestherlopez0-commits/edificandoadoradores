-- Editar también el título y el artista (con la clave de edición).
-- Una sola llamada guarda todo junto: si algo falla, no queda nada a medias.
-- El slug (la dirección de la canción) NO cambia, así los links compartidos siguen andando.
create or replace function public.editar_cancion_completa(
  p_clave text, p_slug text, p_titulo text, p_artista text,
  p_tono text, p_tono_mujer text, p_tono_hombre text, p_bpm integer, p_ritmo text,
  p_letra text default null)
returns json
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);
  r json;
  v_contenido text;
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;
  p_titulo := nullif(btrim(regexp_replace(coalesce(p_titulo, ''), '\s+', ' ', 'g')), '');
  p_artista := nullif(btrim(regexp_replace(coalesce(p_artista, ''), '\s+', ' ', 'g')), '');
  begin
    if p_titulo is null then
      raise exception 'Falta el nombre de la canción.' using errcode = 'P0002';
    end if;
    if p_artista is null then
      raise exception 'Falta el nombre del artista.' using errcode = 'P0002';
    end if;
    if length(p_titulo) > 120 or length(p_artista) > 120 then
      raise exception 'El nombre es demasiado largo (máximo 120 letras).' using errcode = 'P0002';
    end if;
    if p_titulo ~ '[{}]' or p_artista ~ '[{}]' then
      raise exception 'El nombre no puede tener llaves { }.' using errcode = 'P0002';
    end if;

    if p_letra is not null then
      r := public.editar_letra(p_clave, p_slug, p_letra);
      if not coalesce((r->>'ok')::boolean, false) then
        raise exception '%', r->>'error' using errcode = 'P0002';
      end if;
    end if;
    r := public.editar_cancion(p_clave, p_slug, p_tono, p_tono_mujer, p_tono_hombre, p_bpm, p_ritmo);
    if not coalesce((r->>'ok')::boolean, false) then
      raise exception '%', r->>'error' using errcode = 'P0002';
    end if;

    select contenido into v_contenido from public.canciones where slug = p_slug for update;
    v_contenido := regexp_replace(v_contenido, '^\{title:[^}\n]*\}', '{title: ' || replace(p_titulo, '\', '\\') || '}', 'n');
    v_contenido := regexp_replace(v_contenido, '^\{artist:[^}\n]*\}', '{artist: ' || replace(p_artista, '\', '\\') || '}', 'n');
    update public.canciones set titulo = p_titulo, artista = p_artista, contenido = v_contenido where slug = p_slug;
  exception when sqlstate 'P0002' or sqlstate 'P0001' then
    return json_build_object('ok', false, 'error', sqlerrm);
  end;
  return json_build_object('ok', true, 'error', null);
end;
$$;

revoke all on function public.editar_cancion_completa(text, text, text, text, text, text, text, integer, text, text) from public;
grant execute on function public.editar_cancion_completa(text, text, text, text, text, text, text, integer, text, text) to anon, authenticated;
