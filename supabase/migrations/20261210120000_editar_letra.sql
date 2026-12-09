-- Editar la letra y los acordes desde la web, con la clave de edición.
-- Solo se cambia el cuerpo de la canción: los datos de arriba ({title}, {artist}, {key}, {tempo},
-- {ritmo}, {tono_mujer}, {tono_hombre}, {source}, {added}) se conservan tal cual estaban.
-- Cada cambio queda en canciones_historial (lo guarda el disparador), así se puede volver atrás.

create or replace function public.editar_letra(p_clave text, p_slug text, p_letra text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);
  v_contenido text;
  v_cabecera text;
  v_letra text;
  c_dato constant text := '^\s*\{(title|artist|key|tempo|ritmo|tono_mujer|tono_hombre|source|added):[^}]*\}\s*$';
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;

  select contenido into v_contenido from public.canciones where slug = p_slug and borrada is null for update;
  if not found then
    return json_build_object('ok', false, 'error', 'No encontré esa canción.');
  end if;

  -- Letra nueva: sin \r, sin caracteres de control, sin las líneas de datos (esas no se tocan desde acá)
  v_letra := regexp_replace(coalesce(p_letra, ''), E'\r', '', 'g');
  v_letra := regexp_replace(v_letra, E'[\\x01-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]', '', 'g');
  select string_agg(l, E'\n' order by n) into v_letra
    from unnest(string_to_array(v_letra, E'\n')) with ordinality as t(l, n)
    where l !~* c_dato;
  v_letra := btrim(coalesce(v_letra, ''), E' \n\t');

  if v_letra = '' then
    return json_build_object('ok', false, 'error', 'La letra no puede quedar vacía.');
  end if;
  if length(v_letra) > 40000 then
    return json_build_object('ok', false, 'error', 'La letra es demasiado larga.');
  end if;

  -- Cabecera actual (las líneas de datos)
  -- (una sola línea por dato: si hubiera repetidas, vale la primera)
  select string_agg(l, E'\n' order by n) into v_cabecera
    from (select distinct on (lower(substring(l from '\{(\w+):'))) btrim(l) as l, n
            from unnest(string_to_array(regexp_replace(v_contenido, E'\r', '', 'g'), E'\n')) with ordinality as t(l, n)
           where l ~* c_dato
           order by lower(substring(l from '\{(\w+):')), n) d;

  update public.canciones
     set contenido = coalesce(v_cabecera || E'\n\n', '') || v_letra || E'\n',
         actualizada = now()
   where slug = p_slug;

  return json_build_object('ok', true, 'error', null);
end;
$$;

revoke execute on function public.editar_letra(text, text, text) from public;
grant execute on function public.editar_letra(text, text, text) to anon, authenticated;
