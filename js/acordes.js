// acordes.js — Dibuja la letra con los acordes encima, transpone (sube/baja tono)
// y cambia entre cifrado inglés (C D E) y latino (Do Re Mi).

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const IDX = { C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, F: 5, 'E#': 5,
              'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
const LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
// Tonalidades que se escriben con bemoles (b) en vez de sostenidos (#)
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]);     // F Bb Eb Ab Db
const FLAT_MINOR = new Set([2, 7, 0, 5, 10, 3]);  // Dm Gm Cm Fm Bbm Ebm

function keyInfo(key) {
  const m = (key || '').match(/^([A-G])([#b]?)(m?)/);
  return m ? { root: IDX[m[1] + m[2]], minor: !!m[3] } : null;
}
function useFlats(key, semis) {
  const k = keyInfo(key);
  if (!k) return false;
  const r = (k.root + semis + 120) % 12;
  return k.minor ? FLAT_MINOR.has(r) : FLAT_MAJOR.has(r);
}
function chordFormatter(semis, flats, latin) {
  return (c) => {
    let t = semis === 0 ? c
      : c.replace(/([A-G])([#b]?)/g, (m, n, a) => (flats ? FLAT : SHARP)[(IDX[n + a] + semis + 120) % 12]);
    if (latin) t = t.replace(/([A-G])/g, (n) => LATIN[n]);
    return t;
  };
}
// -1 -> "−½ tono", +2 -> "+1 tono", +3 -> "+1½ tono"
function semisLabel(semis) {
  if (semis === 0) return 'original';
  const a = Math.abs(semis), sign = semis > 0 ? '+' : '−';
  const tonos = Math.floor(a / 2), medio = a % 2 ? '½' : '';
  return `${sign}${tonos || ''}${medio} tono${tonos > 1 || (tonos === 1 && medio) ? 's' : ''}`;
}

// Cuántos semitonos hay que mover la canción para llegar de un tono a otro (D#m -> Gm = +4).
// Elige el camino más corto (entre −5 y +6). Devuelve null si el tono no sirve o cambia de modo.
function semisHacia(desde, hasta) {
  const a = keyInfo(desde), b = keyInfo(hasta);
  if (!a || !b || a.minor !== b.minor || !/^[A-G][#b]?m?$/.test(hasta)) return null;
  const d = (b.root - a.root + 12) % 12;
  return d > 6 ? d - 12 : d;
}

// Líneas de acordes escritas sin corchetes, por ejemplo "Gm | Eb | Bb | F |" o "ESCALA: Bb".
// También suben y bajan de tono. Las tablaturas de guitarra ("E|-----") NO se tocan: ahí la letra es la cuerda.
const ACORDE_SUELTO = /^\(?[A-G][#b]?(?:m(?!aj)|min|maj|M|dim|aug|sus|add|º|°|\+|-)?(?:\d+|maj\d*|sus\d*|add\d+|[b#]\d+|\([^)\s]*\))*(?:\/[A-G][#b]?)?\)?$/;
const SEPARADOR = /^(?:\|+:?|:\|+|\/|-+|–|%|:|\(|\)|\.+|\(?[xX]?\d+[xX]?\)?)$/;
function lineaDeAcordes(l) {
  if (/^\s*[A-Ga-g][#b]?\s*\|.*-{4,}/.test(l)) return null;               // tablatura
  const m = l.match(/^(\s*[A-Za-zÁÉÍÓÚÑáéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ ]*:\s*)?(.*)$/);
  const etiqueta = m[1] || '', resto = m[2];
  const toks = resto.replace(/\|/g, ' | ').trim().split(/\s+/).filter(Boolean);
  if (!toks.some((t) => ACORDE_SUELTO.test(t)) || !toks.every((t) => ACORDE_SUELTO.test(t) || SEPARADOR.test(t))) return null;
  return { etiqueta, resto };
}

// Pasa todos los acordes de un texto ChordPro a otro tono (los de [corchetes] y las líneas de acordes sueltas).
// Los datos de arriba ({key}, {title}…) y la letra no se tocan.
function transponerTexto(texto, semis, flats) {
  const fmt = chordFormatter(semis, flats, false);
  return texto.split('\n').map((l) => {
    if (/^\s*\{/.test(l)) return l;
    if (l.includes('[')) return l.replace(/\[([^\]]+)\]/g, (_, c) => `[${fmt(c)}]`);
    const la = lineaDeAcordes(l);
    return la ? la.etiqueta + la.resto.replace(/[^\s|]+/g, (t) => (ACORDE_SUELTO.test(t) ? fmt(t) : t)) : l;
  }).join('\n');
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Sin acordes: solo la letra, como texto corrido y prolijo (sin huecos donde iban los acordes,
// sin espacios dobles y sin las partes que eran solo acordes, como la Intro).
function soloLetra(lines) {
  const out = [];
  let seccion = null;
  const gap = () => { if (out.length && out[out.length - 1] !== '<div class="gap"></div>') out.push('<div class="gap"></div>'); };
  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '');
    const d = l.match(/^\s*\{(\w+):\s*(.*?)\s*\}$/);
    if (d) { if (d[1].toLowerCase() === 'section') seccion = d[2]; continue; }
    if (l.trim() === '') { gap(); continue; }
    if (l.indexOf('[') < 0 && lineaDeAcordes(l)) continue;                   // línea de acordes sueltos
    if (/^\s*[A-Ga-g][#b]?\s*\|.*-{4,}/.test(l)) continue;                    // tablatura
    const texto = l.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
    if (!texto) continue;
    if (seccion !== null) { gap(); out.push(`<div class="sec"><span>[${esc(seccion)}]</span></div>`); seccion = null; }
    out.push(`<div class="line plain">${esc(texto)}</div>`);
  }
  while (out[0] === '<div class="gap"></div>') out.shift();
  while (out.length && out[out.length - 1] === '<div class="gap"></div>') out.pop();
  return out.join('');
}

function renderSong(src, opts = {}) {
  const semis = opts.semis || 0;
  const lines = src.replace(/\r/g, '').split('\n');
  const meta = {};
  for (const l of lines) {
    const m = l.match(/^\{(\w+):\s*(.*?)\s*\}\s*$/);
    if (m) meta[m[1].toLowerCase()] = m[2];
  }
  const flats = meta.key ? useFlats(meta.key, semis) : false;
  const fmt = chordFormatter(semis, flats, !!opts.latin);
  if (opts.sinAcordes) return { meta, html: soloLetra(lines), key: meta.key ? fmt(meta.key) : '', originalKey: meta.key || '' };
  const out = [];
  let lastSection = -1;

  for (const raw of lines) {
    const l = raw.replace(/\s+$/, '');
    const d = l.match(/^\{(\w+):\s*(.*?)\s*\}$/);
    if (d) {
      if (d[1].toLowerCase() === 'section') { out.push(`<div class="sec"><span>[${esc(d[2])}]</span></div>`); lastSection = out.length - 1; }
      continue;
    }
    if (l === '') { if (out.length && !out[out.length - 1].startsWith('<div class="gap"')) out.push('<div class="gap"></div>'); lastSection = -1; continue; }

    const parts = l.split(/\[([^\]]+)\]/);          // pares = letra, impares = acorde
    const hasChord = parts.length > 1;
    const lyric = parts.filter((_, i) => i % 2 === 0).join('');

    if (hasChord && lyric.trim() === '') {            // línea solo de acordes (ej: Intro)
      const chords = parts.filter((_, i) => i % 2 === 1).map((c) => `<b class="ch">${esc(fmt(c))}</b>`).join('');
      const html = `<span class="chords-only">${chords}</span>`;
      if (lastSection >= 0) { out[lastSection] = out[lastSection].replace(/<\/div>$/, html + '</div>'); lastSection = -1; }
      else out.push(`<div class="line">${html}</div>`);
      continue;
    }
    lastSection = -1;
    if (!hasChord) {
      const la = lineaDeAcordes(l);
      if (la) {   // acordes sin corchetes: se respetan los espacios y las barras, y los acordes se transponen
        const html = la.resto.replace(/[^\s|]+/g, (t) => (ACORDE_SUELTO.test(t) ? `\u0000${t}\u0001` : t));
        const pintado = esc(html).replace(/\u0000([^\u0001]*)\u0001/g, (_, t) => `<b class="ch">${esc(fmt(t))}</b>`);
        out.push(`<div class="line plain barras">${esc(la.etiqueta)}${pintado}</div>`);
      } else out.push(`<div class="line plain">${esc(l)}</div>`);
      continue;
    }

    const segs = [];
    if (parts[0]) segs.push({ chord: null, text: parts[0] });
    for (let i = 1; i < parts.length; i += 2) segs.push({ chord: parts[i], text: parts[i + 1] || '' });
    const atoms = [];
    for (const s of segs) {
      const toks = (s.text.match(/\S*\s*/g) || []).filter((t) => t !== '');
      if (!toks.length) toks.push('');
      toks.forEach((t, j) => atoms.push({ chord: j === 0 ? s.chord : null, text: t }));
    }
    let html = '', open = false;
    atoms.forEach((a, k) => {
      if (!open) { html += '<span class="wg">'; open = true; }
      html += `<span class="seg"><b class="ch">${a.chord ? esc(fmt(a.chord)) : ''}</b><span class="ly">${a.text ? esc(a.text) : '&#8203;'}</span></span>`;
      if (/\s$/.test(a.text) || k === atoms.length - 1) { html += '</span>'; open = false; }
    });
    out.push(`<div class="line">${html}</div>`);
  }
  while (out.length && out[out.length - 1].startsWith('<div class="gap"')) out.pop();
  return { meta, html: out.join(''), key: meta.key ? fmt(meta.key) : '', originalKey: meta.key || '' };
}
