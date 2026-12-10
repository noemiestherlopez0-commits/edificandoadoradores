// aspectos.js — Sección «Aspectos de Dios»: menú en grilla y detalle de cada aspecto (aspectos.html?a=id).
// Los aspectos salen de data/aspectos.json. Las canciones solo se LEEN (las mismas que la lista:
// base de datos, o la copia guardada en el celular) y se unen por título normalizado.
(function () {
  const $ = (id) => document.getElementById(id);
  const idPedido = new URLSearchParams(location.search).get('a');
  let datos = null;            // contenido de data/aspectos.json
  let canciones = null;        // canciones del cancionero
  let definitivas = false;     // true cuando ya llegó la lista al día (recién ahí se avisa lo que falta)
  const avisadas = new Set();

  // En minúsculas, sin acentos, sin signos de puntuación ni paréntesis y con espacios simples
  const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  function indice(lista) {
    const m = new Map();
    lista.forEach((c) => { const k = normalizar(c.titulo); if (!m.has(k)) m.set(k, []); m.get(k).push(c); });
    return m;
  }
  // Canciones de un aspecto, en el orden del JSON. Las que no están en el cancionero no se muestran.
  function cancionesDe(aspecto, idx) {
    const out = [];
    (aspecto.canciones || []).forEach((s) => {
      const cands = idx.get(normalizar(s.titulo)) || [];
      const c = cands.length > 1 ? (cands.find((x) => normalizar(x.artista) === normalizar(s.artista)) || cands[0]) : cands[0];
      if (c) { if (!out.includes(c)) out.push(c); return; }
      if (definitivas && !avisadas.has(s.titulo)) {
        avisadas.add(s.titulo);
        console.warn(`Aspectos de Dios: no encontré «${s.titulo}» (${s.artista}) en el cancionero; no se muestra.`);
      }
    });
    return out;
  }
  const cuantas = (n) => `${n} ${n === 1 ? 'canción' : 'canciones'}`;

  // ---------- Arte de cada aspecto: colores y un dibujo (solo decoración; data/aspectos.json no se toca) ----------
  // Dibujos de 64x64: el trazo toma el color del texto (blanco) y lo que tiene class="acf"/"acs" el color de acento.
  const S = (d) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const DIBUJOS = {
    // Sol que sale sobre el mar: la luz y las aguas de la creación
    sol: S('<path d="M17 38a15 15 0 0 1 30 0z" class="acf"/><path d="M32 9.5v6M16.4 22.4l-4.2-4.2M47.6 22.4l4.2-4.2M10.7 32.3l-5.7-1.5M53.3 32.3l5.7-1.5"/><path d="M5 38h54"/><path d="M11 46.5c3.5-2.2 7-2.2 10.5 0s7 2.2 10.5 0 7-2.2 10.5 0 7-2.2 10.5 0"/><path d="M18 54.5c3.5-2.2 7-2.2 10.5 0s7 2.2 10.5 0 7-2.2 10.5 0" opacity=".7"/>'),
    // Corona
    corona: S('<path d="M11 24l10.5 9L32 17.5 42.5 33 53 24l-3.5 22h-35z" class="acf"/><path d="M16 39.5h32" opacity=".85"/><path d="M15 54h34"/><circle cx="11" cy="21" r="3" fill="currentColor"/><circle cx="32" cy="13.5" r="3" fill="currentColor"/><circle cx="53" cy="21" r="3" fill="currentColor"/>'),
    // Llama (santidad) con destellos
    llama: S('<path d="M32 10c2 8 13 14 13 26.5a13 13 0 0 1-26 0c0-6.5 3-10.5 6.5-14 0 4.5 1.5 7.5 4.5 8.5-1.5-7.5 0-14.5 2-21z" class="acf"/><path d="M32 49.5a5.5 5.5 0 0 1-5.5-5.5c0-3.4 2.3-5.6 5.5-9.3 3.2 3.7 5.5 5.9 5.5 9.3a5.5 5.5 0 0 1-5.5 5.5z" fill="currentColor"/><path d="M13 17l-3.5-3.5M51 17l3.5-3.5M8.5 32H4M55.5 32H60" opacity=".85"/>'),
    // Montes bajo un cielo de estrellas (el Altísimo)
    montes: S('<path d="M3 55l17.5-23.5 9 12L38 32l23 23z" class="acf" fill-opacity=".45"/><path d="M15.9 37.7l2.3 1.6 2.3-2 2.3 2 2.4-1.5M34.2 36.8l1.9 1.4 1.9-1.8 2 1.8 2.1-1.3" stroke-width="2"/><path d="M46.0 9.0L48.0 14.2L53.6 14.5L49.2 18.1L50.7 23.5L46.0 20.4L41.3 23.5L42.8 18.1L38.4 14.5L44.0 14.2z" class="acf" stroke-width="2"/><circle cx="14" cy="14" r="1.6" fill="currentColor" stroke="none"/><circle cx="26" cy="8.5" r="1.3" fill="currentColor" stroke="none"/><circle cx="58" cy="29" r="1.3" fill="currentColor" stroke="none"/><circle cx="28" cy="21" r="1" fill="currentColor" stroke="none"/>'),
    // Nube y rayo
    rayo: S('<path d="M19.5 35a9.5 9.5 0 0 1-1-18.9A12.5 12.5 0 0 1 42.4 13 10 10 0 0 1 45.5 35z"/><path d="M35 27l-9.5 14.5h8.5l-4.5 15 14-19h-8.5L39.5 27z" class="acf" stroke-width="2.2"/><path d="M17 42.5l-2.5 5M52 41l-2.5 5M21.5 50l-1.5 3" opacity=".7"/>'),
    // Arco iris: el pacto que no se rompe
    arco: S('<path d="M9 46a23 23 0 0 1 46 0"/><path d="M16 46a16 16 0 0 1 32 0" class="acs" stroke-width="4.2"/><path d="M23 46a9 9 0 0 1 18 0" opacity=".8"/><path d="M5 51.5a5 5 0 0 1 5-5 6.5 6.5 0 0 1 12 2.5 3.8 3.8 0 0 1-.5 7.5H9a4 4 0 0 1-4-5z" fill="currentColor" stroke="none"/><path d="M59 51.5a5 5 0 0 0-5-5 6.5 6.5 0 0 0-12 2.5 3.8 3.8 0 0 0 .5 7.5H55a4 4 0 0 0 4-5z" fill="currentColor" stroke="none"/>'),
    // Corazón sostenido por dos manos (Padre que recoge)
    manos: S('<path d="M32 34.5c-1.4-.9-12-7.5-12-15.5a6.3 6.3 0 0 1 12-2.7A6.3 6.3 0 0 1 44 19c0 8-10.6 14.6-12 15.5z" class="acf"/><path d="M6 31c3.5 0 6 2.5 8 6l3 5c2.5 3.8 7 5.5 15 5.5S44.5 45.8 47 42l3-5c2-3.5 4.5-6 8-6"/><path d="M6 31v8.5c0 4.5 3.5 7.5 8 10.5l3 5.5M58 31v8.5c0 4.5-3.5 7.5-8 10.5l-3 5.5"/>'),
    // Paloma en vuelo
    paloma: S('<path d="M27 31.5C25.5 22 28.5 14 36 8.5c1 9 4 17.5 10.5 24.5" fill="currentColor" fill-opacity=".22"/><path d="M9 30.5l4.5-1.8C14.8 25 18.6 23.8 22 26c3 2 5.6 5 9.6 6.2 5 1.4 10.6 1.4 14.4.6L58 29l-5 10.5c-5.8 4.6-13.6 6.6-21.6 5-7.4-1.5-14-6.4-18.2-12.2z" class="acf"/><circle cx="17.5" cy="29.3" r="1.5" fill="currentColor" stroke="none"/><path d="M33 44.6c-1.3 2.9-.8 5.8 1.6 7.9M41.5 42.9c.3 3 1.9 5.4 4.8 6.9" opacity=".85"/><path d="M9.5 34.5c-2.4 2-3.6 4.4-3.8 7.2" opacity=".9"/><path d="M7.2 38.2c-2.4-.2-3.9.6-4.6 2.3 2 .7 3.6.2 4.6-2.3zM6.3 41.8c-1.8 1.1-2.4 2.6-1.9 4.3 1.8-.4 2.6-1.8 1.9-4.3z" fill="currentColor" stroke-width="1.4"/>'),
    // Cruz con luz sobre el monte (para «Salvador»)
    cruz: S('<path d="M5 56c8-6 17-8.5 27-8.5S51 50 59 56"/><path d="M28.5 48V25.5h-7v-7h7v-8h7v8h7v7h-7V48z" class="acf"/><path d="M15 14l-4-4M49 14l4-4M11 29H6M53 29h5" opacity=".85"/>'),
    // Destello de luz (aspectos que todavía no tienen dibujo propio)
    luz: S('<path d="M32 8c2.2 12.5 6.8 17.6 22 22-15.2 4.4-19.8 9.5-22 22-2.2-12.5-6.8-17.6-22-22 15.2-4.4 19.8-9.5 22-22z" class="acf"/><path d="M51 45c.7 3.8 2 5.4 6 6.5-4 1.1-5.3 2.7-6 6.5-.7-3.8-2-5.4-6-6.5 4-1.1 5.3-2.7 6-6.5zM13 7c.5 2.8 1.5 4 4.5 4.8-3 .8-4 2-4.5 4.8-.5-2.8-1.5-4-4.5-4.8 3-.8 4-2 4.5-4.8z" fill="currentColor" stroke="none"/>'),
  };
  // c1 → c2: degradado de la tarjeta (los dos con buen contraste para letra blanca). ac: color de acento del dibujo.
  const TEMAS = {
    'creador':        { c1: '#0B5D3B', c2: '#15803D', ac: '#FDE68A', dib: 'sol' },
    'rey-eterno':     { c1: '#3B0F8C', c2: '#6D28D9', ac: '#FCD34D', dib: 'corona' },
    'santo':          { c1: '#881337', c2: '#BE123C', ac: '#FDBA74', dib: 'llama' },
    'grande-y-digno': { c1: '#172554', c2: '#1D4ED8', ac: '#FDE68A', dib: 'montes' },
    'poderoso':       { c1: '#0F172A', c2: '#334155', ac: '#FBBF24', dib: 'rayo' },
    'bueno-y-fiel':   { c1: '#134E4A', c2: '#0F766E', ac: '#FDE68A', dib: 'arco' },
    'padre':          { c1: '#7C2D12', c2: '#C2410C', ac: '#FECACA', dib: 'manos' },
    'perdonador':     { c1: '#701A75', c2: '#A21CAF', ac: '#F5D0FE', dib: 'paloma' },
    'salvador':       { c1: '#7F1D1D', c2: '#B91C1C', ac: '#FDE68A', dib: 'cruz' },
  };
  // Para aspectos que se agreguen más adelante sin tema propio: van rotando estos colores con el destello de luz
  const RESERVA = [
    { c1: '#1E3A8A', c2: '#4338CA', ac: '#C7D2FE' }, { c1: '#064E3B', c2: '#047857', ac: '#A7F3D0' },
    { c1: '#831843', c2: '#BE185D', ac: '#FBCFE8' }, { c1: '#78350F', c2: '#B45309', ac: '#FDE68A' },
    { c1: '#164E63', c2: '#0E7490', ac: '#A5F3FC' },
  ];
  const temaDe = (a) => TEMAS[a.id] || { ...RESERVA[Math.max(0, datos.aspectos.indexOf(a)) % RESERVA.length], dib: 'luz' };
  const varsTema = (t) => `--c1:${t.c1};--c2:${t.c2};--ac:${t.ac}`;
  const dibujo = (t) => DIBUJOS[t.dib] || DIBUJOS.luz;

  // ---------- Menú ----------
  function pintarMenu() {
    const idx = canciones ? indice(canciones) : null;
    $('grilla').innerHTML = datos.aspectos.map((a) => {
      const sub = a.nombresDeDios && a.nombresDeDios.length ? `<span class="a-card-sub">${esc(a.nombresDeDios[0].nombre)}</span>` : '';
      const n = idx ? `<span class="a-card-n">${cuantas(cancionesDe(a, idx).length)}</span>` : '';
      const t = temaDe(a);
      return `<a class="a-card" href="aspectos.html?a=${encodeURIComponent(a.id)}" style="${varsTema(t)}">
        <span class="a-card-wm">${dibujo(t)}</span><span class="a-card-ic">${dibujo(t)}</span>
        <b class="a-card-tit">${esc(a.nombre)}</b>${sub}${n}</a>`;
    }).join('');
    $('menu').hidden = false;
  }

  // ---------- Detalle ----------
  function pintarDetalle(a) {
    document.title = `${a.nombre} · Aspectos de Dios`;
    $('topTitulo').textContent = a.nombre;
    $('topSub').textContent = 'Aspectos de Dios';
    $('volver').href = 'aspectos.html';
    $('volver').setAttribute('aria-label', 'Volver a los aspectos');

    const t = temaDe(a);
    $('detalle').setAttribute('style', varsTema(t));
    $('dEmb').innerHTML = dibujo(t);
    $('dWm').innerHTML = dibujo(t);
    $('dNombre').textContent = a.nombre;
    const nombres = a.nombresDeDios || [];
    $('dNombres').innerHTML = nombres.map((n) => `<li><b>${esc(n.nombre)}</b> · «${esc(n.significado)}» · ${esc(n.cita)}</li>`).join('');
    $('dNombres').hidden = !nombres.length;
    $('dTexto').textContent = a.versiculo ? a.versiculo.texto : '';
    $('dCita').textContent = a.versiculo ? a.versiculo.cita : '';
    $('dFrase').textContent = a.frase || '';
    $('dFrase').hidden = !a.frase;
    const mas = a.masSalmos || [];
    $('dMas').innerHTML = mas.map((s) => `<div class="a-salmo"><p>${esc(s.texto)}</p><small>${esc(s.cita)} · RV1909</small></div>`).join('');
    $('dMasCaja').hidden = !mas.length;

    if (!canciones) { $('dCuenta').textContent = ''; $('dCanciones').innerHTML = `<p class="a-vacio">${definitivas ? 'No se pudieron cargar las canciones. Revisá tu conexión.' : 'Cargando canciones…'}</p>`; }
    else {
      const lista = cancionesDe(a, indice(canciones));
      $('dCuenta').textContent = lista.length ? `· ${lista.length}` : '';
      $('dCanciones').innerHTML = lista.length
        ? lista.map((c) => `<a class="a-it" href="cancion.html?c=${encodeURIComponent(c.slug)}">
            <span class="a-it-tx"><b>${esc(c.titulo)}</b><small>${esc(c.artista || '')}</small></span>
            <span class="a-it-fl" data-icon="chev"></span></a>`).join('')
        : '<p class="a-vacio">Todavía no hay canciones del cancionero en este aspecto.</p>';
    }
    $('detalle').hidden = false;
  }

  function mostrar() {
    if (!datos) return;
    $('estado').hidden = true;
    const a = idPedido ? datos.aspectos.find((x) => x.id === idPedido) : null;
    if (idPedido && !a) console.warn(`Aspectos de Dios: no existe el aspecto «${idPedido}»; muestro el menú.`);
    if (a) pintarDetalle(a); else pintarMenu();
    ponerIconos();
  }

  // Volver: si se llegó desde el menú de aspectos, "atrás" lo deja como estaba (mismo lugar de la grilla)
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#volver, #volverMenu');
    if (!b || !idPedido || e.metaKey || e.ctrlKey || e.shiftKey) return;
    try {
      const r = new URL(document.referrer);
      if (r.origin === location.origin && /\/aspectos\.html$/.test(r.pathname) && !r.searchParams.get('a') && history.length > 1) { e.preventDefault(); history.back(); }
    } catch (_) { /* sin referrer: va al menú con el link */ }
  });

  // ---------- Arranque ----------
  ponerIconos();
  const g = leerDelCelular();                 // primero la copia del celular: se ve al instante (y sin internet)
  if (g) canciones = g.canciones;
  fetch('data/aspectos.json')
    .then((r) => { if (!r.ok) throw new Error('data/aspectos.json respondió ' + r.status); return r.json(); })
    .then((d) => { datos = d; mostrar(); })
    .catch((e) => {
      console.error(e);
      $('estado').innerHTML = '<b>No se pudieron cargar los aspectos</b>Revisá tu conexión a internet y volvé a intentar.';
    });
  cargarCanciones()                           // después, la lista al día
    .then(({ lista }) => { canciones = lista; definitivas = true; mostrar(); })
    .catch((e) => { console.error(e); definitivas = true; mostrar(); });
})();
