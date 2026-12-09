// chordpro.mjs — Funciones compartidas por los scripts del cancionero.
// Formato de cada canción (ChordPro):
//   {title: ...} {artist: ...} {key: D#m} {tempo: 72} {ritmo: lenta} {source: link}
//   y la letra con los acordes entre corchetes: [D#m]Santo es el que vive

import fs from 'node:fs';
import path from 'node:path';

// Lee las líneas {clave: valor} del comienzo de la canción
export function leerMeta(texto) {
  const meta = {};
  for (const linea of texto.split('\n')) {
    const m = linea.match(/^\{(\w+):\s*(.*?)\s*\}\s*$/);
    if (m) meta[m[1].toLowerCase()] = m[2];
  }
  return meta;
}

// "Santo es el que vive" -> "santo-es-el-que-vive"
export function crearSlug(titulo) {
  return titulo
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function normalizarRitmo(valor) {
  if (!valor) return null;
  const v = valor.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (v.startsWith('rap')) return 'rapida';
  if (v.startsWith('len')) return 'lenta';
  throw new Error(`Ritmo desconocido: "${valor}". Usá "rapida" o "lenta".`);
}

// Convierte un archivo .cho en el objeto que guardamos en Supabase y en el respaldo
export function cancionDesdeArchivo(ruta) {
  const contenido = fs.readFileSync(ruta, 'utf8').replace(/\r/g, '').trim() + '\n';
  const meta = leerMeta(contenido);
  const slug = path.basename(ruta, '.cho');
  if (!meta.title) throw new Error(`${ruta}: falta {title: ...}`);
  if (!meta.key) throw new Error(`${ruta}: falta {key: ...}`);
  const bpm = meta.tempo ? Number(meta.tempo) : null;
  if (bpm !== null && !(bpm >= 20 && bpm <= 300)) throw new Error(`${ruta}: BPM inválido (${meta.tempo})`);
  return {
    slug,
    titulo: meta.title,
    artista: meta.artist || '',
    tono: meta.key,
    bpm,
    ritmo: normalizarRitmo(meta.ritmo),
    contenido,
    fuente: meta.source || null,
    creada: meta.added || null,
  };
}

export function listarArchivos(carpeta) {
  return fs.readdirSync(carpeta).filter((f) => f.endsWith('.cho')).sort().map((f) => path.join(carpeta, f));
}
