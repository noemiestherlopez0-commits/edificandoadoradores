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

  // ---------- Menú ----------
  function pintarMenu() {
    const idx = canciones ? indice(canciones) : null;
    $('grilla').innerHTML = datos.aspectos.map((a) => {
      const sub = a.nombresDeDios && a.nombresDeDios.length ? `<span class="a-card-sub">${esc(a.nombresDeDios[0].nombre)}</span>` : '';
      const n = idx ? cuantas(cancionesDe(a, idx).length) : '&nbsp;';
      return `<a class="a-card" href="aspectos.html?a=${encodeURIComponent(a.id)}">
        <b class="a-card-tit">${esc(a.nombre)}</b>${sub}<span class="a-card-n">${n}</span></a>`;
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
