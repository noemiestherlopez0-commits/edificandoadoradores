// cancion.js — Muestra una canción: subir/bajar tono, tonos guardados (mujer/hombre), cifrado C/Do y tamaño de letra.
// Lo que elige cada músico se recuerda en SU celular (no cambia la canción para los demás).
(function () {
  const $ = (id) => document.getElementById(id);
  const slug = new URLSearchParams(location.search).get('c');
  const guardado = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } };

  const prefs = {
    // ?t=N: viene de una recomendada y se abre ya en ese tono (si no, el que eligió el músico la última vez)
    semis: new URLSearchParams(location.search).has('t') ? Math.max(-11, Math.min(11, Number(new URLSearchParams(location.search).get('t')) || 0)) : (Number(guardado('tono:' + slug, 0)) || 0),
    latino: guardado('cifrado', 'ingles') === 'latino',
    // Tamaño de letra: se ajusta SOLO al ancho del celular (auto). A−/A+ suman un ajuste encima de eso.
    ajuste: Number(guardado('escala-ajuste', 1)) || 1,
    // Acordes: ocultos por defecto. Si el músico toca "Mostrar", quedan prendidos en SU celular hasta que los vuelva a ocultar.
    acordes: guardado('acordes-v2', 'no') === 'si',
  };
  let auto = 1;   // tamaño que entra justo en el ancho de la pantalla (lo calcula ajustarTamano)
  let cancion = null;

  // Botones de tonos guardados: Original + los que tenga la canción (mujer / hombre)
  function voces() {
    const lista = [{ id: 'original', nombre: 'Original', semis: 0 }];
    if (cancion.tono_mujer) lista.push({ id: 'mujer', nombre: 'Mujer', semis: semisHacia(cancion.tono, cancion.tono_mujer) });
    if (cancion.tono_hombre) lista.push({ id: 'hombre', nombre: 'Hombre', semis: semisHacia(cancion.tono, cancion.tono_hombre) });
    return lista.filter((v) => v.semis !== null);
  }
  function pintarVoces() {
    const vs = voces();
    const hay = vs.length > 1;
    $('vocesFila').hidden = !hay;
    $('vocesMovil').hidden = !hay;
    $('filaOriginal').hidden = hay;          // el botón "Original" ya cumple esa función
    if (!hay) return;
    const html = vs.map((v) => {
      const k = chordFormatter(v.semis, useFlats(cancion.tono, v.semis), prefs.latino)(cancion.tono);
      const on = v.semis === prefs.semis;
      return `<button class="voz ${on ? 'on' : ''}" data-voz="${v.id}" data-semis="${v.semis}" aria-pressed="${on}"><span>${v.nombre}</span><b>${esc(k)}</b></button>`;
    }).join('');
    document.querySelectorAll('[data-voces]').forEach((e) => { e.innerHTML = html; e.style.setProperty('--n', vs.length); });
  }

  function pintar() {
    const r = renderSong(cancion.contenido, { semis: prefs.semis, latin: prefs.latino, sinAcordes: !prefs.acordes });
    const original = prefs.latino ? chordFormatter(0, false, true)(cancion.tono) : cancion.tono;
    const tono = r.key || original;

    document.querySelectorAll('[data-tono-actual]').forEach((e) => { e.textContent = tono; });
    document.querySelectorAll('[data-tono-original]').forEach((e) => { e.textContent = original; });
    document.querySelectorAll('[data-accion="bajar"]').forEach((b) => { b.disabled = prefs.semis <= -11; });
    document.querySelectorAll('[data-accion="subir"]').forEach((b) => { b.disabled = prefs.semis >= 11; });
    document.querySelectorAll('[data-cifrado]').forEach((b) => { b.classList.toggle('on', (b.dataset.cifrado === 'latino') === prefs.latino); });

    document.querySelectorAll('[data-acordes]').forEach((b) => { b.classList.toggle('on', (b.dataset.acordes === 'si') === prefs.acordes); });
    $('mAcordes').setAttribute('aria-pressed', String(!prefs.acordes));
    $('mAcordes').classList.toggle('on', !prefs.acordes);
    $('mAcordes').querySelector('.m-acordes-ic').innerHTML = prefs.acordes ? ICON.note : ICON.noteOff;
    $('mAcordesTx').textContent = prefs.acordes ? 'Ocultar' : 'Mostrar';
    $('mAcordes').setAttribute('aria-label', prefs.acordes ? 'Ocultar acordes' : 'Mostrar acordes');
    $('letra').classList.toggle('sin-acordes', !prefs.acordes);

    const delta = prefs.semis
      ? `<span class="chip">${semisLabel(prefs.semis)}</span><span class="orig">original: <b>${esc(original)}</b></span>`
      : '<span class="chip grey">original</span>';
    const bpm = cancion.bpm
      ? `<span class="metro">${ICON.metro}<b>${cancion.bpm}</b> BPM</span>`
      : `<span class="metro">${ICON.metro}<span class="falta">Falta BPM</span></span>`;
    // Si la canción tiene tonos guardados (Original / Mujer / Hombre), esos botones ya dicen el tono:
    // no repetimos "Tono: X" arriba, dejamos solo BPM y ritmo.
    const conVoces = voces().length > 1;
    $('linea').innerHTML = conVoces
      ? `${bpm}${ritmoBadge(cancion.ritmo, true)}`
      : `Tono: <span class="k">${esc(tono)}</span>${delta}<span class="kdiv"></span>${bpm}${ritmoBadge(cancion.ritmo, true)}`;

    pintarVoces();
    $('letra').innerHTML = r.html;
    ajustarTamano();
    pintarRecom();
  }

  // ---------- Recomendadas: otras canciones en el mismo tono que se está tocando ----------
  // Primero las del mismo ritmo (lenta → lentas, rápida → rápidas). Usa la copia guardada en el celular,
  // así no gasta internet y anda también sin conexión.
  let todas = null;
  const tonoClave = (k, semis = 0) => {
    const m = (k || '').match(/^([A-G][#b]?)(m?)(?!aj)/);
    if (!m || IDX[m[1]] === undefined) return null;
    return ((IDX[m[1]] + semis) % 12 + 12) % 12 + (m[2] ? 'm' : '');
  };
  function pintarRecom() {
    const caja = $('recom');
    if (!todas || !cancion) { caja.hidden = true; return; }
    const actual = tonoClave(cancion.tono, prefs.semis);
    if (!actual) { caja.hidden = true; return; }
    const ritmo = cancion.ritmo === 'rapida' || cancion.ritmo === 'lenta' ? cancion.ritmo : null;
    const peso = (c) => (ritmo && c.ritmo === ritmo ? 0 : !c.ritmo ? 1 : 2);   // mismo ritmo, sin dato, el otro
    // Coincide si su tono original, o el de mujer / hombre, es el que se está tocando ahora
    const coincide = (c) => {
      if (tonoClave(c.tono) === actual) return { voz: null, semis: 0 };
      for (const [campo, voz] of [['tono_mujer', 'Mujer'], ['tono_hombre', 'Hombre']]) {
        if (c[campo] && tonoClave(c[campo]) === actual) { const n = semisHacia(c.tono, c[campo]); if (n !== null) return { voz, semis: n }; }
      }
      return null;
    };
    const lista = todas
      .filter((c) => c.slug !== cancion.slug)
      .map((c) => ({ c, m: coincide(c) }))
      .filter((x) => x.m)
      .sort((a, b) => peso(a.c) - peso(b.c) || (a.m.voz ? 1 : 0) - (b.m.voz ? 1 : 0) || porNombre(a.c, b.c))
      .slice(0, 5);
    if (!lista.length) { caja.hidden = true; return; }
    $('recomTono').textContent = document.querySelector('[data-tono-actual]').textContent;
    $('recomSub').textContent = ritmo ? `Primero las ${ritmo === 'lenta' ? 'lentas' : 'rápidas'}, como esta.` : 'Para seguir sin cambiar de tono.';
    $('recomLista').innerHTML = lista.map(({ c, m }) => `<a class="recom-it" href="cancion.html?c=${encodeURIComponent(c.slug)}${m.semis ? '&t=' + m.semis : ''}">
        <span class="recom-tx"><b>${esc(c.titulo)}</b><small>${esc(c.artista || '')}${m.voz ? ` · <span class="recom-voz">tono de ${m.voz.toLowerCase()}</span>` : ''}</small></span>
        ${c.ritmo ? ritmoBadge(c.ritmo, true) : ""}<span class="recom-flecha">›</span></a>`).join('');
    caja.hidden = false;
  }
  function traerTodas() {
    const g = leerDelCelular();
    if (g) { todas = g.canciones; pintarRecom(); return; }
    cargarCanciones().then(({ lista }) => { todas = lista; pintarRecom(); }).catch(() => {});
  }

  // Busca el tamaño de letra más grande con el que ningún renglón se parte en dos.
  function ajustarTamano() {
    const el = $('letra');
    el.style.setProperty('--escala', 1);
    el.classList.add('midiendo');                       // renglones sin cortar, para medir su largo real
    const fits = [];
    el.querySelectorAll('.line, .sec').forEach((l) => {
      if (l.offsetParent === null || !l.scrollWidth) return;   // ocultos
      fits.push(l.clientWidth / l.scrollWidth);
    });
    el.classList.remove('midiendo');
    // Se ajusta a la mayoría de los renglones (no al más largo): los pocos muy largos
    // (notas, tablaturas) pasan a la línea de abajo en vez de achicar toda la canción.
    fits.sort((a, b) => a - b);
    const fit = fits.length ? fits[Math.min(fits.length - 1, Math.floor(fits.length * 0.1))] : 1;
    auto = Math.max(0.88, Math.min(1, Math.floor(fit * 0.98 * 100) / 100));
    const escala = +(auto * prefs.ajuste).toFixed(3);
    el.style.setProperty('--escala', escala);
    const txt = Math.round(escala * 100) + '%' + (prefs.ajuste === 1 ? ' · auto' : '');
    document.querySelectorAll('[data-escala]').forEach((e) => { e.textContent = txt; });
  }
  let tAjuste;
  window.addEventListener('resize', () => { clearTimeout(tAjuste); tAjuste = setTimeout(() => cancion && ajustarTamano(), 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => cancion && ajustarTamano());
  // Si la tipografía de la letra llega después de mostrar la canción, se vuelve a medir con la letra real.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => cancion && ajustarTamano());

  function mostrarError(titulo, detalle) {
    $('letra').innerHTML = `<div class="estado"><b>${titulo}</b>${detalle}<br><a class="boton" href="./">Volver a la lista</a></div>`;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !cancion) return;
    const a = b.dataset.accion;
    if (a === 'subir') prefs.semis = Math.min(11, prefs.semis + 1);
    else if (a === 'bajar') prefs.semis = Math.max(-11, prefs.semis - 1);
    else if (a === 'original') prefs.semis = 0;
    else if (a === 'cifrado') prefs.latino = !prefs.latino;
    else if (a === 'acordes') prefs.acordes = !prefs.acordes;
    else if (b.dataset.acordes) prefs.acordes = b.dataset.acordes === 'si';
    else if (a === 'achicar') prefs.ajuste = Math.max(0.7, +(prefs.ajuste - 0.1).toFixed(2));
    else if (a === 'agrandar') prefs.ajuste = Math.min(1.6, +(prefs.ajuste + 0.1).toFixed(2));
    else if (a === 'auto') prefs.ajuste = 1;
    else if (b.dataset.cifrado) prefs.latino = b.dataset.cifrado === 'latino';
    else if (b.dataset.voz) prefs.semis = Number(b.dataset.semis) || 0;
    else return;
    guardar('tono:' + slug, prefs.semis);
    guardar('cifrado', prefs.latino ? 'latino' : 'ingles');
    guardar('escala-ajuste', prefs.ajuste);
    guardar('acordes-v2', prefs.acordes ? 'si' : 'no');
    pintar();
  });

  // ---------- Tutoriales en YouTube ----------
  // De prueba solo en estas canciones; para ponerlo en todas, dejar la lista vacía: []
  const YT_SOLO_EN = [];   // vacío = YouTube en todas las canciones
  const ytActivo = () => !YT_SOLO_EN.length || YT_SOLO_EN.includes(slug);
  function abrirYt(si) {
    $('yt').classList.toggle('abierto', si);
    document.body.classList.toggle('yt-abierto', si);
    document.querySelectorAll('[data-yt-toggle]').forEach((b) => {
      b.setAttribute('aria-expanded', String(si));
      b.setAttribute('aria-label', si ? 'Cerrar tutoriales' : 'Tutoriales en YouTube');
    });
    // En el celular, la columna de opciones sube justo encima del botón de la barra
    const bm = $('mYt').getBoundingClientRect();
    $('ytMenu').style.right = si && bm.width ? Math.max(8, innerWidth - (bm.left + bm.width / 2) - 29) + 'px' : '';
    if (si) {   // la búsqueda: nombre + artista + tutorial + lo que tocó ("Artista": solo artista y canción)
      document.querySelectorAll('[data-yt]').forEach((a) => {
        const q = (a.dataset.yt ? `${cancion.titulo} ${cancion.artista || ''} tutorial ${a.dataset.yt}` : `${cancion.artista || ''} ${cancion.titulo}`).replace(/\s+/g, ' ').trim();
        a.href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
        a.setAttribute('aria-label', `Buscar en YouTube: ${q}`);
      });
    }
  }
  document.querySelectorAll('[data-yt-toggle]').forEach((b) => b.addEventListener('click', () => abrirYt(!$('yt').classList.contains('abierto'))));
  $('ytScrim').addEventListener('click', () => abrirYt(false));
  $('ytMenu').addEventListener('click', (e) => { if (e.target.closest('[data-yt]')) setTimeout(() => abrirYt(false), 150); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('yt').classList.contains('abierto')) abrirYt(false); });

  // "Aa" (celular): abre y cierra el tamaño de letra
  const mostrarTexto = (si) => { $('mTexto').hidden = !si; $('mAa').setAttribute('aria-expanded', String(si)); $('mAa').classList.toggle('on', si); };
  $('mAa').addEventListener('click', () => mostrarTexto($('mTexto').hidden));
  document.addEventListener('click', (e) => { if (!$('mTexto').hidden && !e.target.closest('#mTexto, #mAa')) mostrarTexto(false); });

  // Mantener la pantalla encendida mientras se mira la canción (en los celulares que lo permiten)
  let wakeLock = null;
  async function pantallaEncendida() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch { /* no disponible */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cancion) pantallaEncendida(); });

  // El editor (editar.js) avisa cuando se guardaron cambios
  window.cancionActualizada = (c) => { cancion = c; window.CANCION = c; ponerNombres(c); pintar(); };
  function ponerNombres(c) {
    document.title = `${c.titulo} · Edificando Adoradores JEV`;
    $('titulo').textContent = c.titulo; $('miga').textContent = c.titulo; $('mTitulo').textContent = c.titulo;
    $('artista').textContent = c.artista; $('mArtista').textContent = c.artista;
  }

  ponerIconos();
  if (!slug) { mostrarError('Falta elegir una canción', 'Volvé a la lista y tocá una.'); return; }
  cargarCancion(slug)
    .then(({ cancion: c }) => {
      if (!c) { mostrarError('No encontré esa canción', 'Puede que el link esté mal escrito.'); return; }
      cancion = c;
      window.CANCION = c;
      ponerNombres(c);
      pintar();
      try { sessionStorage.setItem('ultima-cancion', c.slug); } catch { /* modo privado */ }   // la lista la marca al volver
      $('yt').hidden = !ytActivo();
      $('mYt').hidden = !ytActivo();
      pantallaEncendida();
      traerTodas();
    })
    .catch((e) => { console.error(e); mostrarError('No se pudo cargar la canción', 'Revisá tu conexión a internet.'); });

  // Volver a la lista: si venimos de la lista, "atrás" la deja como estaba (búsqueda, filtros y lugar en la lista)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-volver]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    let deLaLista = false;
    try {
      const r = new URL(document.referrer);
      deLaLista = r.origin === location.origin && /\/(index\.html|aspectos\.html)?$/.test(r.pathname);   // también desde «Aspectos de Dios»
    } catch (_) { /* sin referrer */ }
    if (deLaLista && history.length > 1) { e.preventDefault(); history.back(); }
  });
})();
