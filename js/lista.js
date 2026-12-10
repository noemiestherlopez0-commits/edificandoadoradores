// lista.js — Página principal: lista de canciones con buscador, filtros y orden.
(function () {
  const $ = (id) => document.getElementById(id);
  const clamp = (v) => Math.min(BPM_MAX, Math.max(BPM_MIN, v));
  let canciones = [];
  const estado = leerDeUrl();

  // ---------- El estado de los filtros vive en la dirección (se puede compartir el link) ----------
  function leerDeUrl() {
    const p = new URLSearchParams(location.search);
    const min = clamp(Number(p.get('min')) || BPM_MIN), max = clamp(Number(p.get('max')) || BPM_MAX);
    return {
      q: p.get('q') || '',
      ritmo: ['rapida', 'lenta'].includes(p.get('ritmo')) ? p.get('ritmo') : 'todas',
      tonos: p.get('tonos') ? p.get('tonos').split(',').filter(Boolean) : [],
      min: Math.min(min, max), max: Math.max(min, max),
      orden: ORDENES[p.get('orden')] ? p.get('orden') : 'az',
    };
  }
  function guardarEnUrl() {
    const p = new URLSearchParams();
    if (estado.q) p.set('q', estado.q);
    if (estado.ritmo !== 'todas') p.set('ritmo', estado.ritmo);
    if (estado.tonos.length) p.set('tonos', estado.tonos.join(','));
    if (estado.min > BPM_MIN) p.set('min', estado.min);
    if (estado.max < BPM_MAX) p.set('max', estado.max);
    if (estado.orden !== 'az') p.set('orden', estado.orden);
    const qs = p.toString();
    history.replaceState(null, '', (qs ? '?' + qs : location.pathname) + location.hash);
  }
  const filtrosActivos = () => (estado.ritmo !== 'todas') + estado.tonos.length + (estado.min > BPM_MIN || estado.max < BPM_MAX);

  // ---------- Dibujar ----------
  function pintar() {
    guardarEnUrl();
    const cR = conteos(filtrar(canciones, { ...estado, ritmo: 'todas' }));
    const cT = conteos(filtrar(canciones, { ...estado, tonos: [] }));
    let lista = ordenar(filtrar(canciones, estado), estado.orden);
    // Buscando: primero las que coinciden por título o artista, después las que lo tienen en la letra
    if (estado.q.trim() && estado.orden !== 'tono') lista = [...lista.filter((c) => enTitulo(c, estado.q)), ...lista.filter((c) => !enTitulo(c, estado.q))];

    // Ritmo (hay dos grupos: el del panel y el de arriba en el celular)
    const opt = (id, label, n, icon) => `<button class="${estado.ritmo === id ? 'on ' : ''}${id}" data-ritmo="${id}" aria-pressed="${estado.ritmo === id}"><span class="l">${icon || ''}${label}</span><i>${n}</i></button>`;
    const seg = opt('todas', 'Todas', cR.todas) + opt('rapida', 'Rápidas', cR.rapida, ICON.fast) + opt('lenta', 'Lentas', cR.lenta, ICON.slow);
    document.querySelectorAll('[data-grupo-ritmo]').forEach((g) => { g.innerHTML = seg; });

    // Tonos
    const todos = tonosOrdenados(canciones);
    $('tonos').innerHTML = todos.length ? todos.map((k) => {
      const n = cT.tonos[k] || 0, on = estado.tonos.includes(k);
      return `<button class="kc ${on ? 'on' : ''} ${!n && !on ? 'off' : ''}" data-tono="${esc(k)}" aria-pressed="${on}" ${!n && !on ? 'disabled' : ''}>${esc(k)}<i>${n}</i></button>`;
    }).join('') : '<span class="vacio-tonos">Todavía no hay tonos.</span>';
    $('pillTonoValor').textContent = estado.tonos.length ? estado.tonos.join(', ') : 'Todos';

    // BPM
    $('bpmMin').value = estado.min; $('bpmMax').value = estado.max;
    $('bpmValor').textContent = `${estado.min} – ${estado.max}`;
    const pct = (v) => ((v - BPM_MIN) / (BPM_MAX - BPM_MIN)) * 100;
    $('bpmFill').style.left = pct(estado.min) + '%';
    $('bpmFill').style.right = (100 - pct(estado.max)) + '%';

    // Orden
    $('orden').value = estado.orden; $('ordenMovil').value = estado.orden;
    document.querySelectorAll('[data-orden-texto]').forEach((e) => { e.textContent = ORDENES[estado.orden].corto || ORDENES[estado.orden].label; });
    $('ordenRadios').innerHTML = Object.entries(ORDENES).map(([id, o]) =>
      `<button class="opt" data-orden="${id}" aria-pressed="${id === estado.orden}">${o.label}<span class="radio ${id === estado.orden ? 'on' : ''}"></span></button>`).join('');

    // Filtros activos
    const n = filtrosActivos();
    $('limpiar').classList.toggle('act', n > 0 || !!estado.q);
    $('badge').hidden = !n; $('badge').textContent = n;
    $('badgeTop').hidden = !n; $('badgeTop').textContent = n;
    let chips = '';
    if (estado.q) chips += `<button class="achip" data-quitar="q">“${esc(estado.q)}”${ICON.x}</button>`;
    if (estado.ritmo !== 'todas') chips += `<button class="achip ${estado.ritmo}" data-quitar="ritmo">${estado.ritmo === 'rapida' ? 'Rápidas' : 'Lentas'}${ICON.x}</button>`;
    for (const k of estado.tonos) chips += `<button class="achip" data-quitar="tono" data-tono="${esc(k)}">Tono ${esc(k)}${ICON.x}</button>`;
    if (estado.min > BPM_MIN || estado.max < BPM_MAX) chips += `<button class="achip" data-quitar="bpm">${estado.min}–${estado.max} BPM${ICON.x}</button>`;
    $('chips').innerHTML = chips ? `<span class="lbl">${ICON.sliders}</span>${chips}` : '';
    $('chips').classList.toggle('solo-busqueda', !!estado.q && n === 0);

    $('contador').innerHTML = `Mostrando <b>${lista.length}</b> de ${canciones.length}`;
    $('verResultados').textContent = `Ver ${lista.length} ${lista.length === 1 ? 'canción' : 'canciones'}`;
    pintarTabla(lista);
  }

  function pintarTabla(lista) {
    if (!canciones.length) {
      $('tabla').innerHTML = '<div class="estado"><b>Todavía no hay canciones</b>Pronto vamos a cargar las primeras.</div>';
      return;
    }
    if (!lista.length) {
      $('tabla').innerHTML = '<div class="estado"><b>No hay canciones con esos filtros</b>Probá quitar alguno.<br><button class="boton" data-quitar="todo">Limpiar filtros</button></div>';
      return;
    }
    const o = estado.orden;
    const flecha = (activo, abajo) => (activo ? (abajo ? ICON.down : ICON.up) : '');
    let html = `<div class="thead">
      <button class="${o === 'az' ? 'act' : ''}" data-col="az">Canción${flecha(o === 'az')}</button>
      <button class="${o === 'tono' ? 'act' : ''}" data-col="tono">Tono${flecha(o === 'tono')}</button>
      <button class="${o.startsWith('bpm') ? 'act' : ''}" data-col="bpm">BPM${flecha(o.startsWith('bpm'), o === 'bpmDesc')}</button>
      <span>Ritmo</span><span></span></div>`;
    for (const g of agrupar(lista, o)) {
      if (g.key && o === 'tono') html += `<div class="grp"><b>${esc(g.key)}</b><span>${keyLabel(g.key)}</span><i>${g.items.length} ${g.items.length === 1 ? 'canción' : 'canciones'}</i></div>`;
      for (const c of g.items) {
        const f = estado.q.trim() && !enTitulo(c, estado.q) ? buscarFrase(c, estado.q) : null;
        const frase = f ? `<div class="frase">${esc(f.antes)}<mark>${esc(f.frase)}</mark>${esc(f.despues)}</div>` : '';
        const ancho = c.bpm ? Math.max(6, Math.min(100, ((c.bpm - 50) / 100) * 100)) : 0;
        const sub = c.bpm
          ? `<span class="rt ${c.ritmo || ''}">${c.ritmo === 'rapida' ? ICON.fast : c.ritmo === 'lenta' ? ICON.slow : ''}${c.bpm} BPM</span>`
          : (c.ritmo ? `<span class="rt ${c.ritmo}">${c.ritmo === 'rapida' ? ICON.fast + 'Rápida' : ICON.slow + 'Lenta'}</span>` : '');
        html += `<a class="trw ${esNueva(c) ? 'is-new' : ''}" href="cancion.html?c=${encodeURIComponent(c.slug)}">
          <div><div class="t">${esc(c.titulo)}${esNueva(c) ? '<span class="newtag">Nueva</span>' : ''}</div>
            <div class="a">${esc(c.artista || '—')}${sub ? '<span class="m-sub">·</span><span class="m-sub">' + sub + '</span>' : ''}</div>${frase}</div>
          <span class="m-rit ${c.ritmo || ''}" title="${c.ritmo === 'rapida' ? 'Rápida' : c.ritmo === 'lenta' ? 'Lenta' : ''}">${c.ritmo === 'rapida' ? ICON.fast : c.ritmo === 'lenta' ? ICON.slow : ''}</span>
          <div><span class="kpill">${esc(c.tono)}</span></div>
          <div class="c-bpm">${c.bpm ? `<b>${c.bpm}</b><span class="bar"><i class="${c.ritmo || ''}" style="width:${ancho}%"></i></span>` : '<span class="nobpm">Falta BPM</span>'}</div>
          <div class="c-rit">${ritmoBadge(c.ritmo)}</div>
          <span class="chev">${ICON.chev}</span></a>`;
      }
    }
    $('tabla').innerHTML = html;
  }

  // ---------- Panel en el celular ----------
  function abrirPanel(abrir) {
    $('panel').classList.toggle('abierto', abrir);
    $('scrim').classList.toggle('abierto', abrir);
    document.body.style.overflow = abrir ? 'hidden' : '';
  }

  // ---------- Eventos ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ritmo) { estado.ritmo = b.dataset.ritmo; }
    else if (b.dataset.quitar) {
      const q = b.dataset.quitar;
      if (q === 'q') { estado.q = ''; $('buscar').value = ''; }
      if (q === 'ritmo') estado.ritmo = 'todas';
      if (q === 'tono') estado.tonos = estado.tonos.filter((k) => k !== b.dataset.tono);
      if (q === 'bpm') { estado.min = BPM_MIN; estado.max = BPM_MAX; }
      if (q === 'todo') limpiar();
    }
    else if (b.dataset.tono) {
      const k = b.dataset.tono;
      estado.tonos = estado.tonos.includes(k) ? estado.tonos.filter((x) => x !== k) : [...estado.tonos, k];
    }
    else if (b.dataset.orden) { estado.orden = b.dataset.orden; }
    else if (b.dataset.col) {
      const c = b.dataset.col;
      estado.orden = c === 'bpm' ? (estado.orden === 'bpmAsc' ? 'bpmDesc' : 'bpmAsc') : c;
    }
    else if (b.id === 'limpiar') limpiar();
    else if (b.id === 'abrirFiltros' || b.id === 'abrirFiltrosTop' || b.id === 'pillTono') { abrirPanel(true); return; }
    else if (b.id === 'abrirBuscar') { buscando(true); return; }
    else if (b.id === 'cerrarBuscar') { buscando(false); estado.q = ''; $('buscar').value = ''; }
    else if (b.id === 'verResultados') { abrirPanel(false); return; }
    else return;
    pintar();
  });
  function limpiar() {
    Object.assign(estado, { q: '', ritmo: 'todas', tonos: [], min: BPM_MIN, max: BPM_MAX });
    $('buscar').value = '';
  }
  $('scrim').addEventListener('click', () => abrirPanel(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') abrirPanel(false); });

  // En el celular el buscador es una lupa flotante abajo: al tocarla se abre la barra arriba
  function buscando(si) {
    document.querySelector('.topbar').classList.toggle('buscando', si);
    document.body.classList.toggle('buscando', si);
    if (si) $('buscar').focus();
  }
  if (matchMedia('(max-width: 899px)').matches) $('buscar').placeholder = 'Canción, artista o frase';
  $('buscar').value = estado.q;
  if (estado.q) buscando(true);
  $('buscar').addEventListener('input', (e) => { estado.q = e.target.value; pintar(); });

  for (const id of ['orden', 'ordenMovil']) {
    $(id).innerHTML = Object.entries(ORDENES).map(([k, o]) => `<option value="${k}">${o.label}</option>`).join('');
    $(id).addEventListener('change', (e) => { estado.orden = e.target.value; pintar(); });
  }
  $('bpmMin').addEventListener('input', (e) => { estado.min = Math.min(Number(e.target.value), estado.max - 5); pintar(); });
  $('bpmMax').addEventListener('input', (e) => { estado.max = Math.max(Number(e.target.value), estado.min + 5); pintar(); });

  // ---------- Aviso "Se borró … · Deshacer" (después de borrar desde el editor) ----------
  let borrada = null;
  try { borrada = JSON.parse(sessionStorage.getItem('recien-borrada') || 'null'); sessionStorage.removeItem('recien-borrada'); } catch { /* nada */ }
  function avisoBorrada(b) {
    const t = document.createElement('div');
    t.className = 'deshacer'; t.setAttribute('role', 'status');
    t.innerHTML = '<span class="deshacer-tx">Se borró <b></b></span><button type="button" class="deshacer-btn">Deshacer</button>';
    t.querySelector('b').textContent = '“' + b.titulo + '”';
    document.body.append(t);
    let reloj = setTimeout(() => t.remove(), 10000);
    t.querySelector('button').addEventListener('click', async (e) => {
      e.stopPropagation(); clearTimeout(reloj);
      const btn = e.currentTarget, tx = t.querySelector('.deshacer-tx');
      btn.disabled = true; tx.textContent = 'Recuperando…';
      try {
        let clave = ''; try { clave = localStorage.getItem('clave-edicion') || ''; } catch { /* modo privado */ }
        const { supabaseUrl, supabaseKey } = window.CONFIG;
        const r = await fetch(`${supabaseUrl}/rest/v1/rpc/restaurar_cancion`, {
          method: 'POST', headers: { apikey: supabaseKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_clave: clave, p_slug: b.slug }),
        }).then((x) => x.json());
        if (!r.ok) throw new Error(r.error || 'No se pudo recuperar.');
        tx.textContent = 'Listo, la canción volvió.'; btn.remove();
        setTimeout(() => location.reload(), 900);
      } catch (err) {
        tx.textContent = err.message || 'No se pudo recuperar.'; btn.disabled = false;
        reloj = setTimeout(() => t.remove(), 10000);
      }
    });
  }
  if (borrada) avisoBorrada(borrada);

  // ---------- Al volver de una canción: la marcamos titilando, por si saliste sin querer ----------
  function marcarUltima() {
    let slug = null;
    try { slug = sessionStorage.getItem('ultima-cancion'); sessionStorage.removeItem('ultima-cancion'); } catch { /* modo privado */ }
    if (!slug) return;
    const fila = document.querySelector(`.trw[href="cancion.html?c=${CSS.escape(encodeURIComponent(slug))}"]`);
    if (!fila) return;
    fila.scrollIntoView({ block: 'center' });
    fila.classList.remove('titila'); void fila.offsetWidth;   // reinicia la animación
    fila.classList.add('titila');
    setTimeout(() => fila.classList.remove('titila'), 2700);
  }
  // Si el navegador muestra la lista guardada (al tocar "atrás"), el código no vuelve a arrancar: lo hacemos acá
  addEventListener('pageshow', (e) => { if (e.persisted && canciones.length) marcarUltima(); });

  // ---------- Arranque ----------
  ponerIconos();
  cargarCanciones()
    .then(({ lista, origen, fecha }) => {
      canciones = borrada ? lista.filter((c) => c.slug !== borrada.slug) : lista;
      window.CANCIONES = lista;   // el sector de pedidos lo usa para avisar si una canción ya está
      if (origen === 'celular') $('origen').textContent = 'Sin internet: mostrando las canciones guardadas en este celular (' + new Date(fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' }) + ').';
      else if (origen === 'respaldo' && window.CONFIG.supabaseUrl) $('origen').textContent = 'Mostrando la copia de respaldo (la base de datos no respondió).';
      pintar();
      marcarUltima();
    })
    .catch((e) => {
      console.error(e);
      $('tabla').innerHTML = '<div class="estado"><b>No se pudieron cargar las canciones</b>Revisá tu conexión a internet y volvé a intentar.</div>';
    });
})();
