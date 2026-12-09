#!/usr/bin/env node
// importar.mjs — Convierte una canción de lacuerda.net al formato del cancionero.
//
// Uso:
//   node scripts/importar.mjs <link> [--ritmo rapida|lenta] [--bpm 72] [--tono D#m] [--mujer Gm] [--hombre D#m] [--guardar]
//
// Sin --guardar solo muestra el resultado (vista previa). Con --guardar crea canciones/<nombre>.cho
// (Nota: en la máquina de Claude se corre con NODE_USE_ENV_PROXY=1 para salir a internet.)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearSlug, normalizarRitmo, normalizarTonoGuardado } from './chordpro.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodificar = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTIDADES[e.toLowerCase()] ?? m;
});
const sinEtiquetas = (s) => s.replace(/<[^>]*>/g, '');

// Un acorde: C, D#m, Bb7, Asus4, C#m7b5, G/B, F#º ...
const ACORDE = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|\+|°|º|\d|\(|\)|[#b](?=\d))*(?:\/[A-G][#b]?)?$/;
const esGrupoDeAcordes = (tok) => tok.split('-').every((p) => ACORDE.test(p));

const SECCIONES = /^(intro|introducci[oó]n|coro|estribillo|pre-?coro|estrofa|verso|puente|interludio|final|outro|solo|instrumental)\b/i;

// Separa una línea de acordes en tokens con su columna: [{texto, col, acorde}]
function tokensDeLinea(texto) {
  const out = [];
  for (const m of texto.matchAll(/\S+/g)) {
    const limpio = m[0].replace(/[,.;]+$/, '');
    if (!limpio) continue;
    out.push({ texto: limpio, col: m.index, acorde: esGrupoDeAcordes(limpio) });
  }
  return out;
}

// Inserta [acordes] dentro de la letra según la columna en que estaban
function insertarAcordes(letra, acordes) {
  let s = letra;
  for (const a of [...acordes].sort((x, y) => y.col - x.col)) {
    let col = a.col;
    // si el acorde cae justo en el espacio antes de una palabra, lo pegamos a esa palabra
    if (s[col] === ' ' && s[col + 1] && s[col + 1] !== ' ') col++;
    if (col > s.length) s = s.padEnd(col, ' ');
    s = s.slice(0, col) + `[${a.texto}]` + s.slice(col);
  }
  return s.replace(/\s+$/, '');
}

export function convertirLacuerda(html, opciones = {}) {
  const titulo = decodificar(sinEtiquetas((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '')).trim();
  const artista = decodificar(sinEtiquetas((html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || '')).trim();
  const bloque = html.match(/<div id=["']?t_body["']?[^>]*>\s*<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (!titulo || !bloque) throw new Error('No encontré la canción en esa página. ¿Es un link de acordes de lacuerda.net?');

  const crudas = bloque[1].replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const lineas = crudas.map((l) => {
    const tieneAcordes = /<a\b/i.test(l);
    // los corchetes de la letra (ej: [X2]) se cambian por paréntesis para no confundirlos con acordes
    let texto = decodificar(sinEtiquetas(l)).replace(/\s+$/, '');
    if (!tieneAcordes) texto = texto.replace(/\[([^\]]*)\]/g, '($1)');
    return { texto, tieneAcordes };
  });

  const cuerpo = [];
  let primerAcorde = null;
  for (let i = 0; i < lineas.length; i++) {
    const { texto, tieneAcordes } = lineas[i];
    if (tieneAcordes) {
      const toks = tokensDeLinea(texto);
      const acordes = toks.filter((t) => t.acorde);
      const etiqueta = toks.filter((t) => !t.acorde).map((t) => t.texto.replace(/:$/, '')).join(' ');
      if (!primerAcorde && acordes.length) primerAcorde = acordes[0].texto.split('-')[0];
      const sig = lineas[i + 1];
      if (!etiqueta && sig && !sig.tieneAcordes && sig.texto.trim() !== '') {
        cuerpo.push(insertarAcordes(sig.texto, acordes));   // acordes + letra
        i++;
      } else {
        if (etiqueta) cuerpo.push(`{section: ${etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1)}}`);
        cuerpo.push(acordes.map((a) => `[${a.texto}]`).join(' '));  // línea solo de acordes
      }
    } else {
      const t = texto.trim();
      const sec = t.match(/^\(?([^():]+?)\)?:?$/);
      if (t && sec && SECCIONES.test(sec[1]) && t.length < 30) cuerpo.push(`{section: ${sec[1].charAt(0).toUpperCase() + sec[1].slice(1).toLowerCase()}}`);
      else cuerpo.push(texto);
    }
  }
  // Quitar líneas en blanco repetidas y del principio/final
  const limpio = cuerpo
    .map((l) => l.replace(/\s{3,}(\([xX]\d+\))\s*$/, '  $1'))    // "cruz        (x2)" -> "cruz  (x2)"
    .join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');

  const tono = opciones.tono || primerAcorde;
  if (!tono) throw new Error('No encontré acordes en la canción.');
  const cab = [`{title: ${titulo}}`, `{artist: ${artista}}`, `{key: ${tono}}`];
  if (opciones.bpm) cab.push(`{tempo: ${opciones.bpm}}`);
  const mujer = normalizarTonoGuardado(opciones.mujer, tono, 'Tono de mujer');
  const hombre = normalizarTonoGuardado(opciones.hombre, tono, 'Tono de hombre');
  if (mujer) cab.push(`{tono_mujer: ${mujer}}`);
  if (hombre) cab.push(`{tono_hombre: ${hombre}}`);
  if (opciones.ritmo) cab.push(`{ritmo: ${normalizarRitmo(opciones.ritmo) === 'rapida' ? 'rápida' : 'lenta'}}`);
  if (opciones.fuente) cab.push(`{source: ${opciones.fuente}}`);
  cab.push(`{added: ${opciones.fecha || new Date().toISOString().slice(0, 10)}}`);
  return { titulo, artista, tono, slug: crearSlug(titulo), texto: cab.join('\n') + '\n\n' + limpio + '\n' };
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith('--') && /^https?:\/\//.test(a));
  const valor = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
  if (!url || !/lacuerda\.net\//.test(url)) {
    console.error('Uso: node scripts/importar.mjs <link de lacuerda.net> [--ritmo rapida|lenta] [--bpm 72] [--tono D#m] [--mujer Gm] [--hombre D#m] [--guardar]');
    process.exit(1);
  }
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (cancionero)' } });
  if (!r.ok) throw new Error(`lacuerda.net respondió ${r.status}`);
  const html = await r.text();
  const res = convertirLacuerda(html, { ritmo: valor('ritmo'), bpm: valor('bpm'), tono: valor('tono'), mujer: valor('mujer'), hombre: valor('hombre'), fuente: url });

  console.log(res.texto);
  if (args.includes('--guardar')) {
    const destino = path.join(RAIZ, 'canciones', res.slug + '.cho');
    if (fs.existsSync(destino) && !args.includes('--reemplazar')) {
      throw new Error(`Ya existe ${path.relative(RAIZ, destino)}. Usá --reemplazar si querés pisarla.`);
    }
    fs.writeFileSync(destino, res.texto);
    console.error(`Guardada en ${path.relative(RAIZ, destino)}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
}
