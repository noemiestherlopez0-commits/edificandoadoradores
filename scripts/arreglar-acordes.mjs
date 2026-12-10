#!/usr/bin/env node
// arreglar-acordes.mjs — Arregla líneas de acordes que quedaron como texto (por ejemplo escritas en
// cifrado latino: "RE/FA#  MI/SOL#  LA"). Si debajo hay letra, cada acorde pasa a [corchetes] sobre su
// sílaba; si no (una Intro), la línea queda con los acordes en cifrado americano.
//
// Uso:  node scripts/arreglar-acordes.mjs            -> solo muestra qué cambiaría (no toca nada)
//       node scripts/arreglar-acordes.mjs --guardar  -> guarda los cambios en canciones/*.cho

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SUF = '(?:maj|min|dim|aug|sus|add|omit|m|M|\\+|°|º|\\d|\\(|\\)|[#b](?=\\d))*';
const AMERICANO = new RegExp(`^[A-G][#b]?${SUF}(?:\\/[A-G][#b]?)?$`);
const LATINO = new RegExp(`^(DO|RE|MI|FA|SOL|LA|SI|Do|Re|Mi|Fa|Sol|La|Si)([#b]?)(${SUF})(?:\\/(DO|RE|MI|FA|SOL|LA|SI|Do|Re|Mi|Fa|Sol|La|Si|[A-G])([#b]?))?$`);
const A_INGLES = { DO: 'C', RE: 'D', MI: 'E', FA: 'F', SOL: 'G', LA: 'A', SI: 'B' };
const ingles = (n) => A_INGLES[n.toUpperCase()] || n;

// Un acorde (o grupo "A-E/G#") -> en americano, o null si no es acorde. "seguro": no se confunde con letra.
function leerAcorde(tok, flojos) {
  const partes = tok.split('-').filter(Boolean);
  if (!partes.length) return null;
  let seguro = false;
  const conv = [];
  for (const p of partes) {
    if (AMERICANO.test(p)) { conv.push(p); seguro = true; continue; }
    const m = p.match(LATINO);
    if (!m) return null;
    // "LA", "Mi", "Si" solos pueden ser letra ("la la la"): solo son seguros con algo más (#, b, m, 7, /bajo)
    if (m[2] || m[3] || m[4] || (flojos && m[1] === m[1].toUpperCase())) seguro = true;
    conv.push(ingles(m[1]) + m[2] + m[3] + (m[4] ? '/' + ingles(m[4]) + m[5] : ''));
  }
  return { texto: conv.join('-'), seguro };
}

const SEPARADOR = /^[-–—|.:/\\%]+$|^\(?[xX]?\d+[xX]?\)?$/;
// Devuelve la lista de acordes con su columna si la línea es SOLO acordes; si no, null
function lineaDeAcordes(l, flojos) {
  if (l.includes('[') || /^\s*\{/.test(l) || /-\d{1,2}-/.test(l) || /^\s*[A-Ga-g][#b]?\s*\|.*-{4,}/.test(l)) return null;
  const acordes = [];
  let seguro = false, latino = false;
  for (const m of l.matchAll(/\S+/g)) {
    if (SEPARADOR.test(m[0])) continue;
    const delante = m[0].match(/^[-/(]*/)[0].length;
    const limpio = m[0].slice(delante).replace(/[-/),.;]+$/, '');
    const a = limpio && leerAcorde(limpio, flojos);
    if (!a) return null;
    if (a.texto !== limpio) latino = true;
    seguro = seguro || a.seguro;
    acordes.push({ texto: a.texto, original: limpio, col: m.index + delante });
  }
  return acordes.length && seguro ? { acordes, latino } : null;
}

function insertarAcordes(letra, acordes) {
  let s = letra;
  for (const a of [...acordes].sort((x, y) => y.col - x.col)) {
    let col = a.col;
    if (s[col] === ' ' && s[col + 1] && s[col + 1] !== ' ') col++;
    if (col > s.length) s = s.padEnd(col, ' ');
    s = s.slice(0, col) + `[${a.texto}]` + s.slice(col);
  }
  return s.replace(/\s+$/, '');
}

export function arreglarAcordes(contenido) {
  const lineas = contenido.replace(/\r/g, '').split('\n');
  const out = [];
  let cambios = 0;
  // Si la canción ya tiene acordes latinos seguros (FA#m, RE/FA#), un "MI   RE" en mayúsculas también es acorde
  const flojos = lineas.some((x) => { const r = lineaDeAcordes(x); return r && r.latino; });
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const la = lineaDeAcordes(l, flojos);
    if (!la) { out.push(l); continue; }
    const sig = lineas[i + 1];
    const sigEsLetra = sig !== undefined && sig.trim() !== '' && !/^\s*\{/.test(sig) && !sig.includes('[') && !lineaDeAcordes(sig, flojos)
      && !/^\s*[A-Ga-g][#b]?\s*\|.*-{4,}/.test(sig) && !/^-{3,}\s*$/.test(sig.trim());
    if (sigEsLetra) { out.push(insertarAcordes(sig.replace(/\s+$/, ''), la.acordes)); i++; cambios++; continue; }
    if (la.latino) {   // queda como línea de acordes, pasada a americano (respetando los espacios y guiones)
      let s = l;
      for (const a of [...la.acordes].sort((x, y) => y.col - x.col)) s = s.slice(0, a.col) + a.texto + s.slice(a.col + a.original.length);
      out.push(s); cambios++; continue;
    }
    out.push(l);
  }
  return { texto: out.join('\n'), cambios };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const guardar = process.argv.includes('--guardar');
  const dir = path.join(RAIZ, 'canciones');
  let total = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.cho')).sort()) {
    const antes = fs.readFileSync(path.join(dir, f), 'utf8');
    const { texto, cambios } = arreglarAcordes(antes);
    if (!cambios) continue;
    total++;
    console.log(`${f}: ${cambios} línea(s)`);
    if (guardar) fs.writeFileSync(path.join(dir, f), texto);
  }
  console.log(`\n${total} canciones ${guardar ? 'arregladas' : 'para arreglar (no se escribió nada; agregá --guardar)'}`);
}
