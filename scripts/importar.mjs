#!/usr/bin/env node
// importar.mjs — Convierte una canción de lacuerda.net al formato del cancionero.
//
// Uso:
//   node scripts/importar.mjs <link> [--ritmo rapida|lenta] [--bpm 72] [--tono D#m] [--mujer Gm] [--hombre D#m] [--titulo "Nombre"] [--artista "Grupo"] [--guardar]
//
// Sin --guardar solo muestra el resultado (vista previa). Con --guardar crea canciones/<nombre>.cho
// (Nota: en la máquina de Claude se corre con NODE_USE_ENV_PROXY=1 para salir a internet.)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearSlug, normalizarRitmo, normalizarTonoGuardado } from './chordpro.mjs';
import { arreglarAcordes } from './arreglar-acordes.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodificar = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENTIDADES[e.toLowerCase()] ?? m;
});
const sinEtiquetas = (s) => s.replace(/<[^>]*>/g, '');

// Un acorde: C, D#m, Bb7, Asus4, C#m7b5, G/B, F#º ...
const ACORDE = /^[A-G][#b]?(?:maj|min|dim|aug|sus|add|omit|m|M|\+|°|º|\d|\(|\)|[#b](?=\d))*(?:\/[A-G][#b]?)?$/;
const esGrupoDeAcordes = (tok) => tok.split('-').every((p) => ACORDE.test(p));

const SECCIONES = /^(intro|introducci[oó]n|coro|estribillo|pre[- ]?coro|estrofa|verso|puente|interludio|inter|final|outro|solo|instrumental|intrumental|selah|entra)\b/i;

// Separa una línea de acordes en tokens con su columna: [{texto, col, acorde}]
function tokensDeLinea(texto) {
  const out = [];
  for (const m of texto.matchAll(/\S+/g)) {
    if (/^[-–—|.:/\\]+$/.test(m[0])) continue;                    // guiones y barras de relleno: "G - Am - G"
    const delante = m[0].match(/^[-/]*/)[0].length;                 // "///C" o "-Bm-": marcas de rasgueo
    const limpio = m[0].slice(delante).replace(/[-/]+$/, '').replace(/[,.;]+$/, '');
    if (!limpio) continue;
    const entreParentesis = limpio.match(/^\(([^()]+)\)$/);       // "(D)" = acorde opcional
    const acorde = esGrupoDeAcordes(entreParentesis ? entreParentesis[1] : limpio);
    out.push(acorde ? { texto: limpio, col: m.index + delante, largo: limpio.length, acorde } : { texto: m[0].replace(/[,.;]+$/, ''), col: m.index, acorde });
  }
  // Acordes escritos en español ("FA#m", "SOL7"): solo si la línea ya tiene acordes comunes,
  // así un "MI amado" de la letra no se convierte en acorde
  if (out.some((t) => t.acorde)) {
    for (const t of out) {
      if (t.acorde) continue;
      const es = t.texto.match(/^(DO|RE|MI|FA|SOL|LA|SI)([#b]?)(.*)$/);
      const ingles = es && ({ DO: 'C', RE: 'D', MI: 'E', FA: 'F', SOL: 'G', LA: 'A', SI: 'B' })[es[1]] + es[2] + es[3];
      if (ingles && esGrupoDeAcordes(ingles)) { t.largo = t.texto.length; t.texto = ingles; t.acorde = true; }
    }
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

// ---------- Traer la página de lacuerda.net ----------
// Si el link termina en .shtml es una versión puntual. Si no, es la página con TODAS las versiones,
// que solo muestra un adelanto de cada una: buscamos la versión completa que aparece primera ahí
// (la mejor valorada). Devuelve { html, url } de la versión completa.
const AGENTE = { headers: { 'User-Agent': 'Mozilla/5.0 (cancionero)' } };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const textoPlano = (pre) => decodificar(sinEtiquetas(pre)).replace(/\s+/g, ' ').trim();
const cuerpoDe = (html) => (html.match(/<div id=["']?t_body["']?[^>]*>\s*<pre[^>]*>([\s\S]*?)<\/pre>/i) || [])[1];

export async function traerPaginaLacuerda(url) {
  const limpio = url.trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  if (/\.shtml$/.test(limpio)) {
    const r = await fetch(limpio, AGENTE);
    if (!r.ok) throw new Error(`lacuerda.net respondió ${r.status}`);
    return { html: await r.text(), url: limpio };
  }
  const ri = await fetch(limpio, AGENTE);
  if (!ri.ok) throw new Error(`lacuerda.net respondió ${ri.status}`);
  const indice = await ri.text();
  const adelanto = [...indice.matchAll(/<pre[^>]*>([\s\S]*?)<\/pre>/gi)].map((m) => m[1]).find((p) => /<a\b/i.test(p));
  const huella = adelanto ? textoPlano(adelanto).slice(0, 80) : null;
  const versiones = [];
  for (let n = 1; n <= 10; n++) {
    const u = `${limpio}${n === 1 ? '' : '-' + n}.shtml`;
    await esperar(800);
    const r = await fetch(u, AGENTE);
    if (r.status === 404) break;
    if (!r.ok) continue;
    const html = await r.text();
    const pre = cuerpoDe(html);
    if (!pre) continue;
    const plano = textoPlano(pre);
    if (huella && plano.includes(huella)) return { html, url: u };      // es la que se ve primero en el link
    versiones.push({ html, url: u, largo: plano.length });
  }
  if (!versiones.length) throw new Error('No encontré ninguna versión completa de esa canción.');
  versiones.sort((a, b) => b.largo - a.largo);                          // si no coincide ninguna: la más completa
  return { html: versiones[0].html, url: versiones[0].url };
}

// ---------- Adivinar el tono ----------
// Mira todos los acordes de la canción: el tono es el que mejor "encaja" con ellos (acordes diatónicos),
// con un premio si la canción empieza o termina en el acorde de ese tono.
const NOTAS = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const NOMBRE_SOST = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOMBRE_BEM = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
function leerAcorde(a) {
  const m = a.match(/^([A-G][#b]?)(.*)$/);
  if (!m || NOTAS[m[1]] === undefined) return null;
  return { raiz: NOTAS[m[1]], menor: /^m(?!aj)/.test(m[2]), dim: /^(dim|°|º)/.test(m[2]), nombre: m[1] };
}
export function adivinarTono(acordes) {
  const lista = acordes.map(leerAcorde).filter(Boolean);
  if (!lista.length) return null;
  const MAYOR = [[0, 'M'], [2, 'm'], [4, 'm'], [5, 'M'], [7, 'M'], [9, 'm']];
  const MENOR = [[0, 'm'], [3, 'M'], [5, 'm'], [7, 'm'], [7, 'M'], [8, 'M'], [10, 'M']];
  const tipo = (c) => (c.dim ? 'd' : c.menor ? 'm' : 'M');
  const veces = {};
  for (const c of lista) if (!c.dim) { const k = c.raiz + (c.menor ? 'm' : ''); veces[k] = (veces[k] || 0) + 1; }
  const maximo = Math.max(0, ...Object.values(veces));
  const masRepetidos = new Set(Object.keys(veces).filter((k) => veces[k] === maximo));   // si empatan, cuentan todos
  let mejor = null;
  for (let r = 0; r < 12; r++) {
    for (const [menor, escala] of [[false, MAYOR], [true, MENOR]]) {
      const ok = new Set(escala.map(([i, t]) => ((r + i) % 12) + t));
      let puntos = lista.reduce((n, c) => n + (ok.has(c.raiz + tipo(c)) ? 1 : 0), 0);
      const esTonica = (c) => c && c.raiz === r && c.menor === menor && !c.dim;
      if (esTonica(lista[0])) puntos += 3;
      if (esTonica(lista[lista.length - 1])) puntos += 1.5;
      if (masRepetidos.has(r + (menor ? 'm' : ''))) puntos += 1.5;   // el acorde que más suena
      if (!menor) puntos += 0.5;   // empate entre un tono mayor y su relativo menor: gana el mayor (lo más común)
      if (!mejor || puntos > mejor.puntos) mejor = { r, menor, puntos };
    }
  }
  // Escribir el tono como aparece en la canción (D# o Eb), si algún acorde lo usa
  const visto = lista.find((c) => c.raiz === mejor.r);
  const nombre = visto ? visto.nombre : (mejor.menor ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).includes(mejor.r) ? NOMBRE_BEM[mejor.r] : NOMBRE_SOST[mejor.r];
  return nombre + (mejor.menor ? 'm' : '');
}

export function convertirLacuerda(html, opciones = {}) {
  const titulo = opciones.titulo || decodificar(sinEtiquetas((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '')).trim();
  const artista = opciones.artista ?? decodificar(sinEtiquetas((html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || '')).trim();
  let pre = (html.match(/<div id=["']?t_body["']?[^>]*>\s*<pre[^>]*>([\s\S]*?)<\/pre>/i) || [])[1];
  // (La página con todas las versiones solo muestra un adelanto recortado: para esa usar traerPaginaLacuerda)
  if (!pre) throw new Error('No encontré la canción completa en esa página. ¿Es un link de acordes de lacuerda.net?');
  if (!titulo) throw new Error('No encontré el nombre de la canción en la página. Pasalo con --titulo "Nombre".');

  const crudas = pre.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const lineas = crudas.map((l) => {
    const tieneAcordes = /<a\b/i.test(l);
    // los corchetes de la letra (ej: [X2]) se cambian por paréntesis para no confundirlos con acordes
    let texto = decodificar(sinEtiquetas(l)).normalize('NFC').replace(/\u00a0/g, ' ').replace(/[\u0080-\u009f\u200b\ufeff]/g, '').replace(/\s+$/, '');
    if (tieneAcordes) texto = texto.replace(/([A-G][#b]?[^\s/]*)\/(\s+)([A-G][#b]?)/g, '$1/$3$2');
    if (!tieneAcordes) texto = texto.replace(/\[([^\]]*)\]/g, '($1)');
    // Tablatura ("E) -0-  E) -2-"), o una línea con más palabras que acordes (letra o indicaciones):
    // va tal cual, como texto
    if (tieneAcordes) {
      const toks = tokensDeLinea(texto);
      const nAcordes = toks.filter((t) => t.acorde).length;
      if ((texto.match(/-\d{1,2}-/g) || []).length >= 2 || nAcordes === 0) return { texto, tieneAcordes: false };
      if (toks.length - nAcordes > nAcordes) return { texto, tieneAcordes: false, mixta: toks };   // texto con algún acorde en el medio
    }
    return { texto, tieneAcordes };
  });

  const cuerpo = [];
  const todosLosAcordes = [];
  let tonoEscrito = null;
  for (let i = 0; i < lineas.length; i++) {
    const { texto, tieneAcordes, mixta } = lineas[i];
    if (mixta) {   // los acordes quedan donde estaban (y se pueden transportar), las palabras como texto
      let solo = texto;
      for (const t of mixta.filter((x) => x.acorde)) solo = solo.slice(0, t.col) + ' '.repeat(t.largo) + solo.slice(t.col + t.largo);
      const acordesM = mixta.filter((x) => x.acorde);
      for (const a of acordesM) todosLosAcordes.push(...a.texto.replace(/[()]/g, '').split('-'));
      cuerpo.push(insertarAcordes(solo.replace(/\s+$/, ''), acordesM));
      continue;
    }
    const toks = tieneAcordes ? tokensDeLinea(texto) : [];
    const acordes = toks.filter((t) => t.acorde);
    const palabras = toks.filter((t) => !t.acorde);
    if (tieneAcordes) {
      const etiqueta = palabras.map((t) => t.texto.replace(/:$/, '')).join(' ').replace(/[[\]()_]/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^tono$/i.test(etiqueta) && acordes.length === 1) {   // "Tono: C" = el tono de la canción
        if (!tonoEscrito) tonoEscrito = acordes[0].texto;
        continue;
      }
      for (const a of acordes) todosLosAcordes.push(...a.texto.split('-'));
      const sig = lineas[i + 1];
      if (!etiqueta && sig && !sig.tieneAcordes && sig.texto.trim() !== '') {
        cuerpo.push(insertarAcordes(sig.texto, acordes));   // acordes + letra
        i++;
      } else {
        if (etiqueta && SECCIONES.test(etiqueta)) cuerpo.push(`{section: ${etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1).toLowerCase()}}`);
        else if (etiqueta && /[A-Za-zÁÉÍÓÚáéíóúÑñ0-9]/.test(etiqueta)) cuerpo.push(etiqueta);   // indicación suelta: como texto
        cuerpo.push(acordes.map((a) => `[${a.texto}]`).join(' '));  // línea solo de acordes
      }
    } else {
      const t = texto.trim();
      // "CORO (x2)", "Verso 1:", "[Puente]" -> sección. "Solo te quiero a ti" no: es letra
      const sec = t.replace(/[[\]()=*/]|^-+|-+$/g, ' ').replace(/\s+/g, ' ').trim().replace(/:$/, '');
      const esSeccion = SECCIONES.test(sec) && t.length < 40
        && (/:$/.test(t) || /^\S+(\s+(\d+°?|x\s?\d+|\d+\s?x|[ivx]+|final|musical|instrumental|bis|guitarra|\d+°? vez))*$/i.test(sec));
      if (t && esSeccion) cuerpo.push(`{section: ${sec.charAt(0).toUpperCase() + sec.slice(1).toLowerCase()}}`);
      else cuerpo.push(texto);
    }
  }
  // Quitar líneas en blanco repetidas y del principio/final
  // Si la letra empieza repitiendo el nombre de la canción, esa línea sobra
  const comparar = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const iTitulo = cuerpo.findIndex((l) => l.trim());
  if (iTitulo >= 0 && iTitulo < 8 && comparar(cuerpo[iTitulo]) === comparar(titulo)) cuerpo.splice(iTitulo, 1);
  const limpio = cuerpo
    .map((l) => l.replace(/\s{3,}(\([xX]\d+\))\s*$/, '  $1'))    // "cruz        (x2)" -> "cruz  (x2)"
    .join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');

  const tono = opciones.tono || (tonoEscrito && /^[A-G][#b]?m?$/.test(tonoEscrito) ? tonoEscrito : adivinarTono(todosLosAcordes));
  // BPM escrito en la versión ("BPM 150", "51 BPM", "Tempo: 70")
  const plano = textoPlano(pre);
  const bpmTexto = plano.match(/\bBPM\s*[:=]?\s*(\d{2,3})\b|\b(\d{2,3})\s*BPM\b|\btempo\s*[:=]?\s*(\d{2,3})\b/i);
  const bpmLeido = bpmTexto ? Number(bpmTexto[1] || bpmTexto[2] || bpmTexto[3]) : null;
  if (!opciones.bpm && bpmLeido >= 40 && bpmLeido <= 220) opciones = { ...opciones, bpm: bpmLeido };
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
  return { titulo, artista, tono, primerAcorde: todosLosAcordes[0] || null, acordes: todosLosAcordes.length, slug: crearSlug(titulo), texto: cab.join('\n') + '\n\n' + arreglarAcordes(limpio).texto + '\n' };   // acordes en cifrado latino o sin marcar
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith('--') && /^https?:\/\//.test(a));
  const valor = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
  if (!url || !/lacuerda\.net\//.test(url)) {
    console.error('Uso: node scripts/importar.mjs <link de lacuerda.net> [--ritmo rapida|lenta] [--bpm 72] [--tono D#m] [--mujer Gm] [--hombre D#m] [--titulo "Nombre"] [--artista "Grupo"] [--guardar]');
    process.exit(1);
  }
  const { html, url: version } = await traerPaginaLacuerda(url);
  const res = convertirLacuerda(html, { ritmo: valor('ritmo'), bpm: valor('bpm'), tono: valor('tono'), mujer: valor('mujer'), hombre: valor('hombre'), titulo: valor('titulo'), artista: valor('artista'), fuente: version });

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
