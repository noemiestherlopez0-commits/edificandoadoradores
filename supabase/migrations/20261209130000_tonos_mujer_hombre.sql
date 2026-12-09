-- Dos tonos principales por canción: uno para voz de mujer y otro para voz de hombre.
-- Solo AGREGA columnas (no borra ni cambia nada de lo que ya existe). Vacías = sin elegir.
alter table public.canciones
  add column tono_mujer  text check (tono_mujer  ~ '^[A-G][#b]?m?$'),
  add column tono_hombre text check (tono_hombre ~ '^[A-G][#b]?m?$');

comment on column public.canciones.tono_mujer  is 'Tono principal para voz de mujer (ej: Gm). La web transpone la canción a este tono.';
comment on column public.canciones.tono_hombre is 'Tono principal para voz de hombre (ej: D#m).';
