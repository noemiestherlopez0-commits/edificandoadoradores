#!/usr/bin/env node
// importar-lote.mjs — Importa muchas canciones de lacuerda.net de una vez, desde una planilla CSV.
//
// Uso:
//   node scripts/importar-lote.mjs canciones.csv              -> vista previa (no guarda nada) + informe
//   node scripts/importar-lote.mjs canciones.csv --guardar    -> guarda cada una en canciones/<nombre>.cho
//
// El CSV tiene que tener las columnas: Nombre, Artista, Enlace (en ese orden, con encabezado).
// El nombre y el artista se toman de la planilla (no de la página). Si una canción ya existe, se saltea.
// Las vistas previas quedan en la carpeta que indique --previas (por defecto, no se escriben).
// (En la máquina de Claude se corre con NODE_USE_ENV_PROXY=1 para salir a internet.)

import { crearSlug } from './chordpro.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertirLacuerda, traerPaginaLacuerda } from './importar.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ESPERA_MS = 1500;   // pausa entre canciones, para no cargar a lacuerda.net

// CSV simple con soporte de comillas ("a, b")
function leerCSV(texto) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x.trim())) filas.push(fila);
  return filas;
}

// Revisa el resultado y avisa lo que conviene mirar a mano
function revisar(res) {
  const avisos = [];
  const lineas = res.texto.split('\n');
  const conLetra = lineas.filter((l) => l.trim() && !l.startsWith('{') && l.replace(/\[[^\]]*\]/g, '').trim()).length;
  const secciones = lineas.filter((l) => l.startsWith('{section:'));
  if (res.acordes < 8) avisos.push(`pocos acordes (${res.acordes})`);
  if (conLetra < 6) avisos.push(`poca letra (${conLetra} líneas)`);
  const raras = secciones.filter((l) => l.length > 60 || /[[\]]/.test(l.slice(10, -1)));
  if (raras.length) avisos.push(`etiquetas raras: ${raras.map((l) => l.slice(10, -1)).join(' | ')}`);
  const inicio = (res.primerAcorde || '').match(/^([A-G][#b]?)(m(?!aj))?/);
  if (inicio && inicio[1] + (inicio[2] || '') !== res.tono) avisos.push(`empieza en ${res.primerAcorde}, tono calculado ${res.tono}`);
  return { conLetra, secciones: secciones.length, avisos };
}

async function main() {
  const args = process.argv.slice(2);
  const archivo = args.find((a) => !a.startsWith('--'));
  const valor = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
  if (!archivo) { console.error('Uso: node scripts/importar-lote.mjs canciones.csv [--guardar] [--previas carpeta]'); process.exit(1); }
  const guardarlas = args.includes('--guardar');
  const previas = valor('previas');
  if (previas) fs.mkdirSync(previas, { recursive: true });

  const filas = leerCSV(fs.readFileSync(archivo, 'utf8').replace(/^﻿/, ''));
  const [enc, ...datos] = filas;
  if (!/nombre/i.test(enc[0]) || !/enlace|link|url/i.test(enc[2] || '')) throw new Error('El CSV tiene que tener las columnas Nombre, Artista, Enlace.');

  const informe = [];
  for (const [i, [nombre, artista, enlace]] of datos.entries()) {
    const n = `${String(i + 1).padStart(2)}/${datos.length}`;
    try {
      const url = (enlace || '').trim();
      if (!/^https?:\/\/[^/]*lacuerda\.net\//.test(url)) throw new Error('el enlace no es de lacuerda.net');
      const { html, url: version } = await traerPaginaLacuerda(url);
      const res = convertirLacuerda(html, { titulo: nombre.trim(), artista: (artista || '').trim(), fuente: version });
      const rev = revisar(res);
      let destino = path.join(RAIZ, 'canciones', res.slug + '.cho');
      // Mismo nombre que otra canción pero de otro artista (ej. "Gracias"): el archivo lleva también el artista
      if (fs.existsSync(destino)) {
        const artistaExistente = (fs.readFileSync(destino, 'utf8').match(/\{artist:\s*([^}]*)\}/) || [])[1] || '';
        if (crearSlug(artistaExistente) !== crearSlug(res.artista || '')) {
          res.slug = res.slug + '-' + crearSlug(res.artista || 'otra');
          destino = path.join(RAIZ, 'canciones', res.slug + '.cho');
        }
      }
      let estado = 'vista previa';
      if (fs.existsSync(destino)) estado = 'ya existía (no se tocó)';
      else if (guardarlas) { fs.writeFileSync(destino, res.texto); estado = 'guardada'; }
      if (previas) fs.writeFileSync(path.join(previas, res.slug + '.cho'), res.texto);
      informe.push({ n, ok: true, version, slug: res.slug, titulo: res.titulo, tono: res.tono, acordes: res.acordes, letra: rev.conLetra, secciones: rev.secciones, avisos: rev.avisos, estado });
      console.error(`${n} OK  ${res.titulo} (${res.tono}) [${version.split('/').pop()}] — ${estado}${rev.avisos.length ? ' — REVISAR: ' + rev.avisos.join('; ') : ''}`);
    } catch (e) {
      informe.push({ n, ok: false, titulo: nombre, error: e.message });
      console.error(`${n} ERROR  ${nombre}: ${e.message}`);
    }
    if (i < datos.length - 1) await new Promise((ok) => setTimeout(ok, ESPERA_MS));
  }
  const bien = informe.filter((x) => x.ok).length;
  console.error(`\nListo: ${bien} de ${informe.length} canciones convertidas.`);
  console.log(JSON.stringify(informe, null, 1));
}

main().catch((e) => { console.error('Error:', e.message); process.exit(1); });
