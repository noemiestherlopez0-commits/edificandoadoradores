#!/usr/bin/env node
// traer-de-supabase.mjs — Trae a los archivos canciones/*.cho lo que el equipo editó desde la web
// (tonos, BPM, rápida/lenta) y aparta las que se borraron. Solo LEE de Supabase: no cambia nada allá.
//
// Uso:
//   node scripts/traer-de-supabase.mjs            -> muestra qué canciones cambiaron (no escribe nada)
//   node scripts/traer-de-supabase.mjs --guardar  -> actualiza los archivos y después: node scripts/respaldo.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = fs.readFileSync(path.join(RAIZ, 'js/config.js'), 'utf8');
const url = (config.match(/supabaseUrl:\s*'([^']+)'/) || [])[1];
const clave = (config.match(/supabaseKey:\s*'([^']+)'/) || [])[1];
if (!url || !clave) throw new Error('No encontré los datos de Supabase en js/config.js');

const r = await fetch(`${url}/rest/v1/canciones?select=slug,contenido&order=slug`, { headers: { apikey: clave } });
if (!r.ok) throw new Error('Supabase respondió ' + r.status);
const canciones = await r.json();
const guardar = process.argv.includes('--guardar');

let cambiadas = 0, nuevas = 0;
for (const { slug, contenido } of canciones) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) { console.log('Salteo un nombre raro:', slug); continue; }
  const archivo = path.join(RAIZ, 'canciones', slug + '.cho');
  const texto = contenido.replace(/\r/g, '').trim() + '\n';
  const antes = fs.existsSync(archivo) ? fs.readFileSync(archivo, 'utf8').replace(/\r/g, '').trim() + '\n' : null;
  if (antes === texto) continue;
  if (antes === null) nuevas++; else cambiadas++;
  console.log(`${antes === null ? 'NUEVA   ' : 'CAMBIADA'} ${slug}`);
  if (guardar) fs.writeFileSync(archivo, texto);
}
// Canciones que están en los archivos pero ya no en la web: las borraron desde el editor (están en la papelera).
// No se eliminan: se mueven a canciones/papelera/ (el respaldo no las incluye). Para recuperar una, se la vuelve a mover.
const enLaWeb = new Set(canciones.map((c) => c.slug));
const papelera = path.join(RAIZ, 'canciones', 'papelera');
let borradas = 0;
for (const f of fs.readdirSync(path.join(RAIZ, 'canciones')).filter((f) => f.endsWith('.cho'))) {
  const slug = f.replace(/\.cho$/, '');
  if (enLaWeb.has(slug)) continue;
  borradas++;
  console.log(`BORRADA  ${slug}  (está en la papelera de la web)`);
  if (guardar) { fs.mkdirSync(papelera, { recursive: true }); fs.renameSync(path.join(RAIZ, 'canciones', f), path.join(papelera, f)); }
}

console.log(`\n${cambiadas} cambiadas, ${nuevas} nuevas, ${borradas} borradas, de ${canciones.length} en Supabase.` +
  (guardar ? (cambiadas + nuevas + borradas ? ' Archivos actualizados (las borradas quedaron en canciones/papelera/): ahora corré node scripts/respaldo.mjs' : '') : ' (no se escribió nada; agregá --guardar)'));
