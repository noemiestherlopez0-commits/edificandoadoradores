// canciones.js — Trae las canciones (de Supabase o, si falla, de la copia de respaldo)
// y tiene las funciones para filtrar y ordenar.

const BPM_MIN = 60, BPM_MAX = 140;
const DIAS_NUEVA = 14;   // durante cuántos días una canción muestra la etiqueta "Nueva"

// ---------- Carga de datos ----------
async function pedirSupabase(consulta) {
  const { supabaseUrl, supabaseKey } = window.CONFIG;
  if (!supabaseUrl || !supabaseKey) throw new Error('Supabase sin configurar');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/canciones?${consulta}`, { headers: { apikey: supabaseKey }, signal: ctrl.signal });
    if (!r.ok) throw new Error('Supabase respondió ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

let respaldoCache = null;
async function pedirRespaldo() {
  if (!respaldoCache) {
    const r = await fetch('respaldo/canciones.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('No se pudo leer la copia de respaldo');
    respaldoCache = await r.json();
  }
  return respaldoCache;
}

// Copia en el celular: cada vez que hay internet se guardan todas las canciones como están en la web,
// así sin conexión se ven igual (y sin las que están en la papelera).
const GUARDADAS = 'canciones-guardadas';
function guardarEnCelular(d) {
  try { localStorage.setItem(GUARDADAS, JSON.stringify({ fecha: Date.now(), canciones: d })); } catch (e) { /* sin lugar: no pasa nada */ }
}
function leerDelCelular() {
  try {
    const g = JSON.parse(localStorage.getItem(GUARDADAS) || 'null');
    return g && Array.isArray(g.canciones) && g.canciones.length ? g : null;
  } catch (e) { return null; }
}

function actualizarEnCelular(c) {   // si se abrió o editó una canción con internet, su copia queda al día
  const g = leerDelCelular(); if (!g) return;
  const i = g.canciones.findIndex((x) => x.slug === c.slug);
  if (i >= 0) g.canciones[i] = c; else g.canciones.push(c);
  guardarEnCelular(g.canciones);
}

async function cargarCanciones() {
  try {
    const d = await pedirSupabase('select=*');
    guardarEnCelular(d);
    return { lista: d.map(conLetra), origen: 'supabase' };
  } catch (e) {
    console.warn('Sin conexión con la base de datos:', e.message);
    const g = leerDelCelular();
    if (g) return { lista: g.canciones.map(conLetra), origen: 'celular', fecha: g.fecha };
    const d = await pedirRespaldo();
    return { lista: d.map(conLetra), origen: 'respaldo' };
  }
}

async function cargarCancion(slug) {
  try {
    const d = await pedirSupabase(`select=*&slug=eq.${encodeURIComponent(slug)}`);
    if (d[0]) actualizarEnCelular(d[0]);
    return { cancion: d[0] || null, origen: 'supabase' };   // si no está, no existe o está en la papelera
  } catch (e) {
    console.warn('Sin conexión con la base de datos:', e.message);
  }
  const g = leerDelCelular();
  const enCelular = g && g.canciones.find((c) => c.slug === slug);
  if (enCelular) return { cancion: enCelular, origen: 'celular' };
  const d = await pedirRespaldo();
  return { cancion: d.find((c) => c.slug === slug) || null, origen: 'respaldo' };
}

// ---------- Ayudas ----------
const sinAcentos = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function keyParts(k) {
  const m = (k || '').match(/^([A-G])([#b]?)(m?)/);
  return m ? { n: m[1], acc: m[2], minor: !!m[3] } : null;
}
function keyOrder(k) { const p = keyParts(k); return p ? IDX[p.n + p.acc] * 2 + (p.minor ? 1 : 0) : 999; }
function keyLabel(k) { const p = keyParts(k); return p ? `${LATIN[p.n]}${p.acc} ${p.minor ? 'menor' : 'mayor'}` : ''; }

function esNueva(c) {
  if (!c.creada) return false;
  return (Date.now() - new Date(c.creada).getTime()) / 86400000 <= DIAS_NUEVA;
}

// ---------- Buscar por frases de la letra ----------
// Cada letra se pasa a minúsculas sin tildes ni signos, letra por letra (así las posiciones coinciden
// con el texto original y se puede mostrar el pedacito donde aparece la frase).
const MIN_FRASE = 3;   // con menos letras solo se busca en el título y el artista
function normalizarIgual(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const n = s[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    out += /^[a-z0-9]$/.test(n) ? n : ' ';
  }
  return out;
}
function conLetra({ contenido, ...c }) {
  const lineas = (contenido || '').replace(/\r/g, '').split('\n')
    .filter((l) => !/^\s*\{/.test(l) && !(l.indexOf('[') < 0 && lineaDeAcordes(l)) && !/^\s*[A-Ga-g][#b]?\s*\|.*-{4,}/.test(l))
    .map((l) => l.replace(/\[[^\]]*\]/g, '').trim()).filter(Boolean);
  const letra = lineas.join(' ');
  return { ...c, letra, letraNorm: normalizarIgual(letra) };
}
// Devuelve el pedacito de letra donde está la frase, o null
function buscarFrase(c, q) {
  const palabras = normalizarIgual(q).trim().split(/\s+/).filter(Boolean);
  if (!c.letraNorm || palabras.join('').length < MIN_FRASE) return null;
  const m = new RegExp('(?:^|\\s)(' + palabras.join('\\s+') + ')').exec(c.letraNorm);
  if (!m) return null;
  const ini = m.index + m[0].length - m[1].length, fin = ini + m[1].length;
  let a = Math.max(0, ini - 28), z = Math.min(c.letra.length, fin + 40);
  if (a > 0) a = c.letra.indexOf(' ', a) + 1 || a;
  if (z < c.letra.length) z = c.letra.lastIndexOf(' ', z) > fin ? c.letra.lastIndexOf(' ', z) : z;
  return { antes: (a > 0 ? '…' : '') + c.letra.slice(a, ini), frase: c.letra.slice(ini, fin), despues: c.letra.slice(fin, z) + (z < c.letra.length ? '…' : '') };
}
const enTitulo = (c, q) => sinAcentos(c.titulo + ' ' + c.artista).includes(sinAcentos(q || '').trim());

// ---------- Filtrar y ordenar ----------
function filtrar(lista, f) {
  const q = sinAcentos(f.q || '').trim();
  const rangoActivo = f.min > BPM_MIN || f.max < BPM_MAX;
  return lista.filter((c) => {
    if (f.ritmo !== 'todas' && c.ritmo !== f.ritmo) return false;
    if (f.tonos.length && !f.tonos.includes(c.tono)) return false;
    if (rangoActivo && (!c.bpm || c.bpm < f.min || c.bpm > f.max)) return false;
    if (q && !enTitulo(c, q) && !buscarFrase(c, f.q)) return false;
    return true;
  });
}

const porNombre = (a, b) => a.titulo.localeCompare(b.titulo, 'es', { sensitivity: 'base', ignorePunctuation: true });
const ORDENES = {
  tono:      { label: 'Tono',                    fn: (a, b) => keyOrder(a.tono) - keyOrder(b.tono) || porNombre(a, b) },
  az:        { label: 'Nombre (A–Z)',            corto: 'A–Z', fn: porNombre },
  bpmAsc:    { label: 'BPM: de lenta a rápida',  corto: 'BPM ↑', fn: (a, b) => (a.bpm || 999) - (b.bpm || 999) || porNombre(a, b) },
  bpmDesc:   { label: 'BPM: de rápida a lenta',  corto: 'BPM ↓', fn: (a, b) => (b.bpm || -1) - (a.bpm || -1) || porNombre(a, b) },
  recientes: { label: 'Agregadas recientemente', corto: 'Recientes', fn: (a, b) => String(b.creada || '').localeCompare(String(a.creada || '')) || porNombre(a, b) },
};
function ordenar(lista, orden) { return [...lista].sort(ORDENES[orden].fn); }

// Grupos para los encabezados: por tono o por letra inicial
function agrupar(lista, orden) {
  if (orden !== 'tono' && orden !== 'az') return [{ key: null, items: lista }];
  const grupos = [];
  for (const c of lista) {
    const key = orden === 'tono' ? c.tono : sinAcentos(c.titulo)[0].toUpperCase();
    let g = grupos[grupos.length - 1];
    if (!g || g.key !== key) { g = { key, items: [] }; grupos.push(g); }
    g.items.push(c);
  }
  return grupos;
}

function conteos(lista) {
  const c = { todas: lista.length, rapida: 0, lenta: 0, tonos: {} };
  for (const s of lista) {
    if (s.ritmo === 'rapida' || s.ritmo === 'lenta') c[s.ritmo]++;
    c.tonos[s.tono] = (c.tonos[s.tono] || 0) + 1;
  }
  return c;
}
function tonosOrdenados(lista) { return [...new Set(lista.map((c) => c.tono))].sort((a, b) => keyOrder(a) - keyOrder(b)); }

function ritmoBadge(r, chico) {
  if (r === 'rapida') return `<span class="rit rapida${chico ? ' sm' : ''}">${ICON.fast}Rápida</span>`;
  if (r === 'lenta') return `<span class="rit lenta${chico ? ' sm' : ''}">${ICON.slow}Lenta</span>`;
  return `<span class="rit sin${chico ? ' sm' : ''}">Sin elegir</span>`;
}
