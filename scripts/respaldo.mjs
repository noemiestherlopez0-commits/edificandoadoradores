#!/usr/bin/env node
// respaldo.mjs — Junta todas las canciones de la carpeta canciones/ en respaldo/canciones.json.
// La web usa ese archivo si Supabase no responde, así los músicos nunca se quedan sin canciones.
//
// Uso:
//   node scripts/respaldo.mjs              -> actualiza respaldo/canciones.json
//   node scripts/respaldo.mjs --sql [slug] -> muestra el SQL para cargar/actualizar canciones en Supabase

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cancionDesdeArchivo, listarArchivos } from './chordpro.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const canciones = listarArchivos(path.join(RAIZ, 'canciones')).map(cancionDesdeArchivo);

const slugs = new Set();
for (const c of canciones) {
  if (slugs.has(c.slug)) throw new Error(`Canción repetida: ${c.slug}`);
  slugs.add(c.slug);
}

const args = process.argv.slice(2);
if (args.includes('--sql')) {
  const filtro = args.filter((a) => !a.startsWith('--'));
  const lista = filtro.length ? canciones.filter((c) => filtro.includes(c.slug)) : canciones;
  if (!lista.length) throw new Error('No encontré esas canciones.');
  const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
  const filas = lista.map((c) =>
    `  (${q(c.slug)}, ${q(c.titulo)}, ${q(c.artista)}, ${q(c.tono)}, ${c.bpm ?? 'null'}, ${q(c.ritmo)}, ${q(c.tono_mujer)}, ${q(c.tono_hombre)}, ${q(c.contenido)}, ${q(c.fuente)}, coalesce(${q(c.creada)}::timestamptz, now()))`);
  console.log(`insert into public.canciones (slug, titulo, artista, tono, bpm, ritmo, tono_mujer, tono_hombre, contenido, fuente, creada)
values
${filas.join(',\n')}
on conflict (slug) do update set
  titulo = excluded.titulo, artista = excluded.artista, tono = excluded.tono, bpm = excluded.bpm,
  ritmo = excluded.ritmo, tono_mujer = excluded.tono_mujer, tono_hombre = excluded.tono_hombre,
  contenido = excluded.contenido, fuente = excluded.fuente
where (canciones.titulo, canciones.artista, canciones.tono, canciones.bpm, canciones.ritmo, canciones.tono_mujer, canciones.tono_hombre, canciones.contenido, canciones.fuente)
  is distinct from (excluded.titulo, excluded.artista, excluded.tono, excluded.bpm, excluded.ritmo, excluded.tono_mujer, excluded.tono_hombre, excluded.contenido, excluded.fuente);`);
} else {
  const destino = path.join(RAIZ, 'respaldo', 'canciones.json');
  fs.writeFileSync(destino, JSON.stringify(canciones, null, 1) + '\n');
  console.log(`Respaldo actualizado: ${canciones.length} canciones -> ${path.relative(RAIZ, destino)}`);
}
