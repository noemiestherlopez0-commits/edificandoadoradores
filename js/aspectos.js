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
  // Los dibujos (DIBUJOS) están en js/iconos.js, porque también los usa la pantalla principal.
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
