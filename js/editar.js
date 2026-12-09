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

  function mostrarPaso(paso) {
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
    $('eBpm').value = c.bpm || '';
    ponerRitmo(c.ritmo || '');
  }

  function ponerRitmo(r) {
    ritmo = r;
    $('eRitmo').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.r === r)));
  }

  // Si cambia el tono original de mayor a menor (o al revés), los de mujer/hombre tienen que acompañar
  $('eTono').addEventListener('change', () => {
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
    const c = window.CANCION;
    const datos = {
      p_clave: leerClave(), p_slug: c.slug, p_tono: $('eTono').value,
      p_tono_mujer: $('eMujer').value || null, p_tono_hombre: $('eHombre').value || null,
      p_bpm: bpm, p_ritmo: ritmo || null,
    };
    $('guardar').disabled = true; msg.textContent = 'Guardando…'; msg.className = 'e-msg';
    try {
      const r = await rpc('editar_cancion', datos);
      if (!r.ok) {
        if (/clave/i.test(r.error) && !/intentos/i.test(r.error)) {   // la clave cambió o es incorrecta
          guardarClave('');
          mostrarPaso('clave');
          $('msgClave').textContent = 'La clave cambió: escribila de nuevo.'; $('msgClave').className = 'e-msg error';
        } else { msg.textContent = r.error; msg.className = 'e-msg error'; }
        return;
      }
      const { cancion: nueva } = await cargarCancion(c.slug);
      window.cancionActualizada(nueva || { ...c, tono: datos.p_tono, tono_mujer: datos.p_tono_mujer, tono_hombre: datos.p_tono_hombre, bpm, ritmo: datos.p_ritmo });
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
  $('eScrim').addEventListener('click', () => abrir(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('editor').classList.contains('abierto')) abrir(false); });

  ponerIconos($('editor'));
})();
