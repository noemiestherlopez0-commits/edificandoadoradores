// cancion.js — Muestra una canción: subir/bajar tono, tonos guardados (mujer/hombre), cifrado C/Do y tamaño de letra.
// Lo que elige cada músico se recuerda en SU celular (no cambia la canción para los demás).
(function () {
  const $ = (id) => document.getElementById(id);
  const slug = new URLSearchParams(location.search).get('c');
  const guardado = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } };

  const prefs = {
    semis: Number(guardado('tono:' + slug, 0)) || 0,
    latino: guardado('cifrado', 'ingles') === 'latino',
    escala: Number(guardado('escala', 1)) || 1,
    acordes: guardado('acordes', 'si') !== 'no',   // ocultar acordes: para cantar solo con la letra
  };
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
    document.querySelectorAll('[data-escala]').forEach((e) => { e.textContent = Math.round(prefs.escala * 100) + '%'; });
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
    $('linea').innerHTML = `Tono: <span class="k">${esc(tono)}</span>${delta}<span class="kdiv"></span>${bpm}${ritmoBadge(cancion.ritmo, true)}`;

    pintarVoces();
    $('letra').style.setProperty('--escala', prefs.escala);
    $('letra').innerHTML = r.html;
  }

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
    else if (a === 'achicar') prefs.escala = Math.max(0.8, +(prefs.escala - 0.1).toFixed(2));
    else if (a === 'agrandar') prefs.escala = Math.min(1.6, +(prefs.escala + 0.1).toFixed(2));
    else if (b.dataset.cifrado) prefs.latino = b.dataset.cifrado === 'latino';
    else if (b.dataset.voz) prefs.semis = Number(b.dataset.semis) || 0;
    else return;
    guardar('tono:' + slug, prefs.semis);
    guardar('cifrado', prefs.latino ? 'latino' : 'ingles');
    guardar('escala', prefs.escala);
    guardar('acordes', prefs.acordes ? 'si' : 'no');
    pintar();
  });

  // ---------- Tutoriales en YouTube ----------
  // De prueba solo en estas canciones; para ponerlo en todas, dejar la lista vacía: []
  const YT_SOLO_EN = ['oceanos'];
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
  window.cancionActualizada = (c) => { cancion = c; window.CANCION = c; pintar(); };

  ponerIconos();
  if (!slug) { mostrarError('Falta elegir una canción', 'Volvé a la lista y tocá una.'); return; }
  cargarCancion(slug)
    .then(({ cancion: c }) => {
      if (!c) { mostrarError('No encontré esa canción', 'Puede que el link esté mal escrito.'); return; }
      cancion = c;
      window.CANCION = c;
      document.title = `${c.titulo} · Edificando Adoradores JEV`;
      $('titulo').textContent = c.titulo; $('miga').textContent = c.titulo; $('mTitulo').textContent = c.titulo;
      $('artista').textContent = c.artista; $('mArtista').textContent = c.artista;
      pintar();
      $('yt').hidden = !ytActivo();
      $('mYt').hidden = !ytActivo();
      pantallaEncendida();
    })
    .catch((e) => { console.error(e); mostrarError('No se pudo cargar la canción', 'Revisá tu conexión a internet.'); });

  // Volver a la lista: si venimos de la lista, "atrás" la deja como estaba (búsqueda, filtros y lugar en la lista)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-volver]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    let deLaLista = false;
    try {
      const r = new URL(document.referrer);
      deLaLista = r.origin === location.origin && /\/(index\.html)?$/.test(r.pathname);
    } catch (_) { /* sin referrer */ }
    if (deLaLista && history.length > 1) { e.preventDefault(); history.back(); }
  });
})();
