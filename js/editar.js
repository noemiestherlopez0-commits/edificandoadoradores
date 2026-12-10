// editar.js — Cambiar el tono original, los tonos de mujer y hombre, el BPM y si es rápida o lenta.
// Hace falta la clave del equipo: la revisa Supabase (acá no se guarda ni se compara nada).
// Si la clave es correcta, queda recordada en ESTE dispositivo hasta que se toque "Olvidar la clave".
(function () {
  const $ = (id) => document.getElementById(id);
  const CLAVE = 'clave-edicion';
  const leerClave = () => { try { return localStorage.getItem(CLAVE) || ''; } catch { return ''; } };
  const guardarClave = (v) => { try { v ? localStorage.setItem(CLAVE, v) : localStorage.removeItem(CLAVE); } catch { /* modo privado */ } };

  const NOTAS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
  const nombre = (k) => {   // "F#m" -> "F#m · Fa# menor"
    const m = k.match(/^([A-G])([#b]?)(m?)$/);
    return `${k} · ${LATIN[m[1]]}${m[2]} ${m[3] ? 'menor' : 'mayor'}`;
  };
  const opciones = (menor, elegido, conVacio) =>
    (conVacio ? `<option value="">— sin definir —</option>` : '') +
    NOTAS.map((n) => n + (menor ? 'm' : '')).map((k) => `<option value="${k}"${k === elegido ? ' selected' : ''}>${nombre(k)}</option>`).join('');

  let ritmo = '';
  let ultimoFoco = null;

  // ---------- Llamar a Supabase ----------
  async function rpc(funcion, datos) {
    const { supabaseUrl, supabaseKey } = window.CONFIG;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch(`${supabaseUrl}/rest/v1/rpc/${funcion}`, {
        method: 'POST', signal: ctrl.signal,
        headers: { apikey: supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error((j && j.message) || 'La base de datos no respondió bien.');
      return j;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Tardó demasiado. Revisá la conexión y probá de nuevo.');
      if (e instanceof TypeError) throw new Error('Sin conexión a internet.');
      throw e;
    } finally { clearTimeout(t); }
  }

  // ---------- Abrir / cerrar ----------
  function abrir(si) {
    const ed = $('editor');
    if (si) {
      if (!window.CANCION) return;
      ultimoFoco = document.activeElement;
      $('eSub').textContent = window.CANCION.titulo;
      mostrarPaso(leerClave() ? 'editar' : 'clave');
      pedirConfirmacion(false);
    }
    ed.classList.toggle('abierto', si);
    $('eScrim').classList.toggle('abierto', si);
    ed.setAttribute('aria-hidden', String(!si));
    document.body.style.overflow = si ? 'hidden' : '';
    if (si) setTimeout(() => (leerClave() ? $('eTono') : $('clave')).focus({ preventScroll: true }), 260);
    else if (ultimoFoco) ultimoFoco.focus({ preventScroll: true });
  }

  // Ojito: muestra u oculta la clave mientras se escribe (sin perder el lugar del cursor)
  function verClave(si) {
    $('clave').type = si ? 'text' : 'password';
    $('verClave').setAttribute('aria-pressed', String(si));
    $('verClave').setAttribute('aria-label', si ? 'Ocultar la clave' : 'Mostrar la clave');
    $('verClave').innerHTML = ICON[si ? 'ojoNo' : 'ojo'];
  }
  $('verClave').addEventListener('pointerdown', (e) => e.preventDefault());   // que no se cierre el teclado
  $('verClave').addEventListener('click', (e) => { e.preventDefault(); verClave($('clave').type === 'password'); $('clave').focus({ preventScroll: true }); });

  function mostrarPaso(paso) {
    verClave(false);
    $('formClave').hidden = paso !== 'clave';
    $('formEditar').hidden = paso !== 'editar';
    $('msgClave').textContent = ''; $('msgEditar').textContent = '';
    $('msgClave').className = 'e-msg'; $('msgEditar').className = 'e-msg';
    if (paso === 'editar') cargarFormulario();
  }

  function cargarFormulario() {
    const c = window.CANCION;
    const menor = /m$/.test(c.tono);
    $('eTono').innerHTML = opciones(false, c.tono, false) +
      '<option disabled>──────────</option>' + opciones(true, c.tono, false);
    // Si el tono guardado no está en la lista (por ejemplo "Cb"), lo agregamos para no perderlo
    if (![...$('eTono').options].some((o) => o.value === c.tono)) $('eTono').insertAdjacentHTML('afterbegin', `<option value="${esc(c.tono)}" selected>${esc(c.tono)}</option>`);
    $('eMujer').innerHTML = opciones(menor, c.tono_mujer || '', true);
    $('eHombre').innerHTML = opciones(menor, c.tono_hombre || '', true);
    $('eNombre').value = c.titulo || '';
    $('eArtista').value = c.artista || '';
    $('eBpm').value = c.bpm || '';
    ponerRitmo(c.ritmo || '');
    $('eTranspSi').checked = true;
    avisoTransponer();
  }

  // Si cambia el tono original, se ofrece pasar los acordes al tono nuevo (marcado de entrada)
  function avisoTransponer() {
    const de = window.CANCION.tono, a = $('eTono').value;
    const semis = de && a !== de ? semisHacia(de, a) : null;
    $('eTransp').hidden = semis === null;
    $('eTranspNo').hidden = !(de && a !== de && semis === null);
    $('eTranspDe').textContent = de; $('eTranspA').textContent = a;
    return semis;
  }

  function ponerRitmo(r) {
    ritmo = r;
    $('eRitmo').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === r)));
  }

  // Si cambia el tono original de mayor a menor (o al revés), los de mujer/hombre tienen que acompañar
  $('eTono').addEventListener('change', () => {
    avisoTransponer();
    const menor = /m$/.test($('eTono').value);
    for (const id of ['eMujer', 'eHombre']) {
      const actual = $(id).value;
      const sigue = actual && /m$/.test(actual) === menor ? actual : '';
      $(id).innerHTML = opciones(menor, sigue, true);
    }
  });

  // ---------- Paso 1: la clave ----------
  $('formClave').addEventListener('submit', async (e) => {
    e.preventDefault();
    const clave = $('clave').value.trim();
    const msg = $('msgClave');
    if (!clave) { msg.textContent = 'Escribí la clave.'; msg.className = 'e-msg error'; return; }
    $('entrar').disabled = true; msg.textContent = 'Revisando…'; msg.className = 'e-msg';
    try {
      const r = await rpc('comprobar_clave_edicion', { p_clave: clave });
      if (!r.ok) { msg.textContent = r.error; msg.className = 'e-msg error'; return; }
      guardarClave(clave);
      $('clave').value = '';
      mostrarPaso('editar');
      $('eTono').focus({ preventScroll: true });
    } catch (err) {
      msg.textContent = err.message; msg.className = 'e-msg error';
    } finally { $('entrar').disabled = false; }
  });

  // ---------- Paso 2: guardar ----------
  $('formEditar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('msgEditar');
    const bpmTxt = $('eBpm').value.trim();
    const bpm = bpmTxt ? Math.round(Number(bpmTxt)) : null;
    if (bpm !== null && !(bpm >= 30 && bpm <= 250)) { msg.textContent = 'El BPM tiene que estar entre 30 y 250 (o vacío).'; msg.className = 'e-msg error'; return; }
    const nombre = $('eNombre').value.replace(/\s+/g, ' ').trim();
    const artista = $('eArtista').value.replace(/\s+/g, ' ').trim();
    if (!nombre) { msg.textContent = 'Falta el nombre de la canción.'; msg.className = 'e-msg error'; $('eNombre').focus(); return; }
    if (!artista) { msg.textContent = 'Falta el nombre del artista.'; msg.className = 'e-msg error'; $('eArtista').focus(); return; }
    const c = window.CANCION;
    const datos = {
      p_clave: leerClave(), p_slug: c.slug, p_titulo: nombre, p_artista: artista, p_tono: $('eTono').value,
      p_tono_mujer: $('eMujer').value || null, p_tono_hombre: $('eHombre').value || null,
      p_bpm: bpm, p_ritmo: ritmo || null,
    };
    $('guardar').disabled = true; msg.textContent = 'Guardando…'; msg.className = 'e-msg';
    try {
      const semis = avisoTransponer();
      const conAcordes = semis !== null && semis !== 0 && $('eTranspSi').checked;
      if (conAcordes) {   // la letra con los acordes ya pasados al tono nuevo; se guarda todo junto
        datos.p_letra = transponerTexto(separar(c.contenido || '').letra, semis, useFlats(datos.p_tono, 0));
      }
      // Una sola llamada guarda todo (nombre, artista, tonos, BPM y acordes): si algo falla, no se guarda nada a medias
      const r = await rpc('editar_cancion_completa', datos);
      if (!r.ok) {
        if (/clave/i.test(r.error) && !/intentos/i.test(r.error)) {   // la clave cambió o es incorrecta
          guardarClave('');
          mostrarPaso('clave');
          $('msgClave').textContent = 'La clave cambió: escribila de nuevo.'; $('msgClave').className = 'e-msg error';
        } else { msg.textContent = r.error; msg.className = 'e-msg error'; }
        return;
      }
      const { cancion: nueva } = await cargarCancion(c.slug);
      window.cancionActualizada(nueva || { ...c, titulo: nombre, artista, tono: datos.p_tono, tono_mujer: datos.p_tono_mujer, tono_hombre: datos.p_tono_hombre, bpm, ritmo: datos.p_ritmo });
      msg.textContent = '¡Guardado! Ya lo ve todo el equipo.'; msg.className = 'e-msg ok';
      setTimeout(() => { if ($('editor').classList.contains('abierto')) abrir(false); }, 1100);
    } catch (err) {
      msg.textContent = err.message; msg.className = 'e-msg error';
    } finally { $('guardar').disabled = false; }
  });

  // ---------- BPM: botones y "Marcar" (tocar al ritmo) ----------
  let toques = [];
  $('eTap').addEventListener('click', () => {
    const ahora = performance.now();
    if (toques.length && ahora - toques[toques.length - 1] > 2000) toques = [];   // pausa larga: empieza de nuevo
    toques.push(ahora);
    toques = toques.slice(-8);
    if (toques.length < 2) { $('eTapTx').textContent = 'Seguí…'; return; }
    const promedio = (toques[toques.length - 1] - toques[0]) / (toques.length - 1);
    const bpm = Math.round(60000 / promedio);
    if (bpm >= 30 && bpm <= 250) $('eBpm').value = bpm;
    $('eTapTx').textContent = toques.length < 4 ? 'Seguí…' : 'Marcar';
  });

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-abrir-editor')) abrir(true);
    else if (b.id === 'cerrarEditor') abrir(false);
    else if (b.dataset.bpm) {
      const v = Number($('eBpm').value) || (window.CANCION.bpm || 90);
      $('eBpm').value = Math.min(250, Math.max(30, v + Number(b.dataset.bpm)));
    }
    else if (b.dataset.r !== undefined && b.closest('#eRitmo')) ponerRitmo(b.dataset.r);
    else if (b.id === 'salirEdicion') { guardarClave(''); mostrarPaso('clave'); }
    else if (b.id === 'borrarCancion') pedirConfirmacion(true);
    else if (b.id === 'cancelarBorrar') pedirConfirmacion(false);
    else if (b.id === 'siBorrar') borrar();
  });

  // ---------- Borrar (va a la papelera, se puede deshacer) ----------
  function pedirConfirmacion(si) {
    $('borrarTitulo').textContent = window.CANCION ? window.CANCION.titulo : '';
    $('borrarCancion').hidden = si;
    $('confirmarBorrar').hidden = !si;
    $('msgBorrar').textContent = '';
    if (si) $('cancelarBorrar').focus({ preventScroll: true });
  }
  async function borrar() {
    const c = window.CANCION, msg = $('msgBorrar');
    $('siBorrar').disabled = true; msg.textContent = 'Borrando…'; msg.className = 'e-msg';
    try {
      const r = await rpc('borrar_cancion', { p_clave: leerClave(), p_slug: c.slug });
      if (!r.ok) {
        if (/clave/i.test(r.error) && !/intentos/i.test(r.error)) {
          guardarClave(''); pedirConfirmacion(false); mostrarPaso('clave');
          $('msgClave').textContent = 'La clave cambió: escribila de nuevo.'; $('msgClave').className = 'e-msg error';
        } else { msg.textContent = r.error; msg.className = 'e-msg error'; }
        return;
      }
      try { sessionStorage.setItem('recien-borrada', JSON.stringify({ slug: c.slug, titulo: c.titulo })); } catch { /* sin aviso */ }
      location.replace('./');   // a la lista (y "atrás" no vuelve a la canción borrada)
    } catch (err) {
      msg.textContent = err.message; msg.className = 'e-msg error';
    } finally { $('siBorrar').disabled = false; }
  }
  // ---------- Editar letra y acordes (pantalla completa) ----------
  // Los datos de arriba ({title}, {key}, etc.) no se muestran: se guardan solos tal como están.
  const DATO = /^\s*\{(title|artist|key|tempo|ritmo|tono_mujer|tono_hombre|source|added):[^}]*\}\s*$/i;
  let leOriginal = '', leCabecera = '', lePintar = 0;

  function separar(contenido) {
    const lineas = contenido.replace(/\r/g, '').split('\n');
    return {
      cabecera: lineas.filter((l) => DATO.test(l)).join('\n'),
      letra: lineas.filter((l) => !DATO.test(l)).join('\n').trim(),
    };
  }
  const leCambio = () => $('leTexto').value.trim() !== leOriginal;

  function pintarPrevia() {
    const r = renderSong(leCabecera + '\n\n' + $('leTexto').value, { semis: 0, latin: false });
    $('lePrevia').innerHTML = r.html;
  }

  function ponerChips() {
    const vistos = [];
    for (const m of $('leTexto').value.matchAll(/\[([^\]\s]{1,12})\]/g)) if (!vistos.includes(m[1])) vistos.push(m[1]);
    $('leAcordes').innerHTML = vistos.map((c) => `<button type="button" data-acorde="${esc(c)}">${esc(c)}</button>`).join('') +
      '<button type="button" class="otro" data-acorde="">+ Otro</button>';
  }

  function abrirLetra() {
    const c = window.CANCION;
    if (!c) return;
    const { cabecera, letra } = separar(c.contenido || '');
    leCabecera = cabecera; leOriginal = letra;
    $('leSub').textContent = c.titulo;
    $('leTexto').value = letra;
    $('msgLetra').textContent = ''; $('msgLetra').className = 'e-msg';
    leTab('escribir');
    ponerChips(); pintarPrevia();
    abrir(false);
    $('letraEd').hidden = false;
    document.body.style.overflow = 'hidden';
    $('leTexto').scrollTop = 0;
    setTimeout(() => $('leCerrar').focus({ preventScroll: true }), 50);
  }

  function cerrarLetra(forzar) {
    if (!forzar && leCambio() && !confirm('Tenés cambios sin guardar. ¿Salir igual y perderlos?')) return;
    $('letraEd').hidden = true;
    document.body.style.overflow = '';
  }

  function leTab(t) {
    document.querySelector('.le-cuerpo').dataset.ver = t;
    document.querySelectorAll('[data-le-tab]').forEach((b) => b.classList.toggle('on', b.dataset.leTab === t));
    if (t === 'ver') pintarPrevia();
  }

  function insertarAcorde(acorde) {
    const ta = $('leTexto');
    const ini = ta.selectionStart, fin = ta.selectionEnd;
    ta.focus({ preventScroll: true });
    ta.setRangeText(`[${acorde}]`, ini, fin, 'end');
    if (!acorde) ta.setSelectionRange(ini + 1, ini + 1);   // "+ Otro": deja el cursor entre los corchetes
    pintarPrevia();
  }

  async function guardarLetra() {
    const c = window.CANCION, msg = $('msgLetra');
    const letra = $('leTexto').value.trim();
    if (!letra) { msg.textContent = 'La letra no puede quedar vacía.'; msg.className = 'e-msg error'; return; }
    if (!leCambio()) { cerrarLetra(true); return; }
    if (!leerClave()) { cerrarLetra(true); abrir(true); return; }
    $('leGuardar').disabled = true; msg.textContent = 'Guardando…'; msg.className = 'e-msg';
    try {
      const r = await rpc('editar_letra', { p_clave: leerClave(), p_slug: c.slug, p_letra: letra });
      if (!r.ok) {
        if (/clave/i.test(r.error) && !/intentos/i.test(r.error)) {
          guardarClave('');
          msg.textContent = 'La clave cambió. Copiá tu texto por las dudas, cerrá y volvé a entrar con la clave.'; msg.className = 'e-msg error';
        } else { msg.textContent = r.error; msg.className = 'e-msg error'; }
        return;
      }
      const { cancion: nueva } = await cargarCancion(c.slug);
      window.cancionActualizada(nueva || { ...c, contenido: leCabecera + '\n\n' + letra + '\n' });
      leOriginal = letra;
      msg.textContent = '¡Guardado! Ya lo ve todo el equipo.'; msg.className = 'e-msg ok';
      setTimeout(() => cerrarLetra(true), 900);
    } catch (err) {
      msg.textContent = err.message; msg.className = 'e-msg error';
    } finally { $('leGuardar').disabled = false; }
  }

  $('leTexto').addEventListener('input', () => { clearTimeout(lePintar); lePintar = setTimeout(pintarPrevia, 200); });
  $('letraEd').addEventListener('mousedown', (e) => { if (e.target.closest('[data-acorde]')) e.preventDefault(); });   // no perder el cursor del texto
  $('letraEd').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'leCerrar') cerrarLetra(false);
    else if (b.id === 'leGuardar') guardarLetra();
    else if (b.dataset.leTab) leTab(b.dataset.leTab);
    else if (b.dataset.acorde !== undefined) insertarAcorde(b.dataset.acorde);
  });
  $('abrirLetra').addEventListener('click', abrirLetra);
  window.addEventListener('beforeunload', (e) => { if (!$('letraEd').hidden && leCambio()) { e.preventDefault(); e.returnValue = ''; } });

  $('eScrim').addEventListener('click', () => abrir(false));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('letraEd').hidden) cerrarLetra(false);
    else if ($('editor').classList.contains('abierto')) abrir(false);
  });

  ponerIconos($('editor'));
  ponerIconos($('letraEd'));
})();
