-- Editar desde la web el tono original, los tonos de mujer y hombre, el BPM y si es rápida o lenta.
-- Solo con la clave del equipo. La clave se guarda cifrada (nunca en texto) en un esquema que la web no ve.
-- Cada cambio queda en canciones_historial (lo hace el disparador que ya existía), así se puede deshacer.

-- 1) Lugar privado: la API de Supabase no lo expone
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table privado.clave_edicion (
  id          smallint primary key default 1 check (id = 1),   -- una sola fila
  hash        text not null,                                    -- clave cifrada con bcrypt
  actualizada timestamptz not null default now()
);

-- Intentos con la clave (para frenar a quien quiera adivinarla)
create table privado.intentos_clave (
  id     bigint generated always as identity primary key,
  origen text not null,
  ok     boolean not null,
  fecha  timestamptz not null default now()
);
create index intentos_clave_fecha on privado.intentos_clave (fecha);
alter table privado.clave_edicion enable row level security;   -- sin reglas: nadie entra desde la web
alter table privado.intentos_clave enable row level security;

-- 2) Revisa la clave. Si alguien se equivoca muchas veces, frena un rato.
--    Devuelve null si está bien, o el motivo si no. (No tira error a propósito: si lo hiciera,
--    la base desharía también el registro del intento y el freno no funcionaría.)
create function privado.revisar_clave(p_clave text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origen text := coalesce(
    split_part(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ',', 1),
    'desconocido');
  v_hash text;
begin
  delete from privado.intentos_clave where fecha < now() - interval '1 day';
  if (select count(*) from privado.intentos_clave
      where not ok and origen = v_origen and fecha > now() - interval '15 minutes') >= 8
     or (select count(*) from privado.intentos_clave
      where not ok and fecha > now() - interval '15 minutes') >= 30 then
    return 'Demasiados intentos con la clave. Esperá unos minutos y probá de nuevo.';
  end if;

  select hash into v_hash from privado.clave_edicion where id = 1;
  if v_hash is null or p_clave is null or extensions.crypt(p_clave, v_hash) <> v_hash then
    insert into privado.intentos_clave (origen, ok) values (v_origen, false);
    return 'Clave incorrecta.';
  end if;
  insert into privado.intentos_clave (origen, ok) values (v_origen, true);
  return null;
end;
$$;
revoke execute on function privado.revisar_clave(text) from public, anon, authenticated;

-- 3) Para la web: comprobar la clave antes de mostrar el editor
create function public.comprobar_clave_edicion(p_clave text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_error text := privado.revisar_clave(p_clave);
begin
  return json_build_object('ok', v_error is null, 'error', v_error);
end;
$$;

-- 4) Para la web: guardar los datos de una canción
create function public.editar_cancion(
  p_clave text, p_slug text, p_tono text, p_tono_mujer text, p_tono_hombre text, p_bpm integer, p_ritmo text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contenido text;
  v_menor boolean;
  v_bloque text;
  v_error text := privado.revisar_clave(p_clave);
begin
  if v_error is not null then
    return json_build_object('ok', false, 'error', v_error);
  end if;

  p_tono := nullif(trim(p_tono), '');
  p_tono_mujer := nullif(trim(p_tono_mujer), '');
  p_tono_hombre := nullif(trim(p_tono_hombre), '');
  p_ritmo := nullif(trim(p_ritmo), '');

  if p_tono is null or p_tono !~ '^[A-G][#b]?m?$' then
    raise exception 'Tono original inválido.' using errcode = 'P0001';
  end if;
  v_menor := p_tono ~ 'm$';
  if p_tono_mujer is not null and (p_tono_mujer !~ '^[A-G][#b]?m?$' or (p_tono_mujer ~ 'm$') <> v_menor) then
    raise exception 'El tono de mujer tiene que ser %.', case when v_menor then 'menor, como el original' else 'mayor, como el original' end using errcode = 'P0001';
  end if;
  if p_tono_hombre is not null and (p_tono_hombre !~ '^[A-G][#b]?m?$' or (p_tono_hombre ~ 'm$') <> v_menor) then
    raise exception 'El tono de hombre tiene que ser %.', case when v_menor then 'menor, como el original' else 'mayor, como el original' end using errcode = 'P0001';
  end if;
  if p_bpm is not null and (p_bpm < 30 or p_bpm > 250) then
    raise exception 'El BPM tiene que estar entre 30 y 250.' using errcode = 'P0001';
  end if;
  if p_ritmo is not null and p_ritmo not in ('rapida', 'lenta') then
    raise exception 'Ritmo inválido.' using errcode = 'P0001';
  end if;

  select contenido into v_contenido from public.canciones where slug = p_slug for update;
  if v_contenido is null then
    raise exception 'No encontré esa canción.' using errcode = 'P0001';
  end if;

  -- El encabezado del archivo (ChordPro) también se actualiza, para que la letra y los datos digan lo mismo
  v_contenido := regexp_replace(v_contenido, '^\{(key|tempo|ritmo|tono_mujer|tono_hombre):[^}\n]*\}\n', '', 'gn');
  v_bloque := '{key: ' || p_tono || '}' || E'\n'
    || coalesce('{tempo: ' || p_bpm || '}' || E'\n', '')
    || coalesce('{ritmo: ' || case p_ritmo when 'rapida' then 'rápida' else p_ritmo end || '}' || E'\n', '')
    || coalesce('{tono_mujer: ' || p_tono_mujer || '}' || E'\n', '')
    || coalesce('{tono_hombre: ' || p_tono_hombre || '}' || E'\n', '');
  if v_contenido ~ '(^|\n)\{artist:[^}\n]*\}\n' then
    v_contenido := regexp_replace(v_contenido, '(^|\n)(\{artist:[^}\n]*\}\n)', '\1\2' || replace(v_bloque, '\', '\\'));
  else
    v_contenido := regexp_replace(v_contenido, '^(\{title:[^}\n]*\}\n)', '\1' || replace(v_bloque, '\', '\\'));
  end if;

  update public.canciones
     set tono = p_tono, tono_mujer = p_tono_mujer, tono_hombre = p_tono_hombre,
         bpm = p_bpm, ritmo = p_ritmo, contenido = v_contenido
   where slug = p_slug;
  return json_build_object('ok', true, 'error', null);
end;
$$;

revoke execute on function public.comprobar_clave_edicion(text) from public;
revoke execute on function public.editar_cancion(text, text, text, text, text, integer, text) from public;
grant execute on function public.comprobar_clave_edicion(text) to anon, authenticated;
grant execute on function public.editar_cancion(text, text, text, text, text, integer, text) to anon, authenticated;
