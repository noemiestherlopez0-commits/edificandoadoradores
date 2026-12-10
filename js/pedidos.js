// pedidos.js — Sector "Agregar canción": cualquiera puede pedir una canción y ver las que ya se pidieron.
// Los pedidos se guardan en Supabase (tabla "pedidos"). Desde la web solo se puede pedir y mirar:
// cuando la canción se agrega al cancionero, el pedido se marca como "agregada" y desaparece de la lista.
(function () {
  const $ = (id) => document.getElementById(id);
  const form = $('formPedido');
  const panel = $('pedidos');
  let pedidos = [];          // pendientes, en orden de llegada
  let estadoLista = 'cargando';
  let recienPedida = null;   // para resaltar el pedido que acaba de hacer esta persona

  const normal = (s) => sinAcentos(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const guardado = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } };

  // ---------- Conexión con Supabase ----------
  async function api(metodo, consulta, cuerpo) {
    const { supabaseUrl, supabaseKey } = window.CONFIG;
    if (!supabaseUrl || !supabaseKey) throw new Error('Supabase sin configurar');
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
      const headers = { apikey: supabaseKey };
      if (cuerpo) Object.assign(headers, { 'Content-Type': 'application/json', Prefer: 'return=minimal' });
      const r = await fetch(`${supabaseUrl}/rest/v1/pedidos${consulta}`, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: ctrl.signal });
      if (!r.ok) {
        let mensaje = '';
        try { mensaje = (await r.json()).message || ''; } catch { /* sin detalle */ }
        const e = new Error(mensaje || 'Supabase respondió ' + r.status);
        e.servidor = mensaje;
        throw e;
      }
      return cuerpo ? null : r.json();
    } finally { clearTimeout(t); }
  }

  async function cargar() {
    try {
      pedidos = await api('GET', '?select=id,cancion,artista,link,nombre,comentario,creado&order=creado.asc,id.asc&limit=100');
      estadoLista = 'ok';
    } catch (e) {
      console.warn('No se pudieron cargar los pedidos:', e.message);
      estadoLista = 'error';
    }
    pintarLista();
  }

  // ---------- Dibujar ----------
  function hace(fecha) {
    const s = (Date.now() - new Date(fecha).getTime()) / 1000;
    if (s < 90) return 'recién';
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
    const d = Math.floor(s / 86400);
    if (d === 1) return 'ayer';
    if (d < 7) return `hace ${d} días`;
    return new Date(fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  }
  function sitio(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; } }

  function pintarLista() {
    const n = pedidos.length;
    const sub = $('fabSub');
    sub.textContent = n ? `${n} ${n === 1 ? 'canción pedida' : 'canciones pedidas'}` : 'Pedí la que falta';
    sub.classList.toggle('hay', n > 0);
    $('nPedidos').textContent = n ? String(n) : '';

    const ul = $('listaPedidos');
    if (estadoLista === 'cargando') { ul.innerHTML = '<li class="p-vacio">Cargando pedidos…</li>'; return; }
    if (estadoLista === 'error') { ul.innerHTML = '<li class="p-vacio"><b>No se pudo cargar la lista</b>Revisá tu conexión a internet y volvé a abrir este panel.</li>'; return; }
    if (!n) { ul.innerHTML = '<li class="p-vacio"><b>No hay canciones pedidas</b>Cuando alguien pida una, va a aparecer acá.</li>'; return; }

    let resaltar = -1;
    if (recienPedida) pedidos.forEach((p, i) => { if (normal(p.cancion) === recienPedida) resaltar = i; });
    ul.innerHTML = pedidos.map((p, i) => {
      const link = /^https?:\/\//i.test(p.link || '') ? p.link : null;
      return `<li class="pi${i === resaltar ? ' nuevo' : ''}">
        <div class="pi-t"><b>${esc(p.cancion)}</b>${p.artista ? `<span>${esc(p.artista)}</span>` : ''}</div>
        <div class="pi-m"><span>${p.nombre ? 'Pidió ' + esc(p.nombre) : 'Sin nombre'}</span><span aria-hidden="true">·</span><time datetime="${esc(p.creado)}">${hace(p.creado)}</time>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer nofollow">${ICON.link}${esc(sitio(link))}</a>` : ''}</div>
        ${p.comentario ? `<p class="pi-c">${esc(p.comentario)}</p>` : ''}
      </li>`;
    }).join('');
    if (resaltar >= 0) ul.children[resaltar].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- ¿Ya está en el cancionero o ya la pidieron? ----------
  function revisarRepetida() {
    const aviso = $('avisoCancion');
    const v = normal(form.cancion.value);
    aviso.hidden = true;
    if (v.length < 2) return null;
    const existe = (window.CANCIONES || []).find((c) => normal(c.titulo) === v);
    if (existe) {
      aviso.innerHTML = `Esta canción ya está en el cancionero: <a href="cancion.html?c=${encodeURIComponent(existe.slug)}">${esc(existe.titulo)}</a>`;
      aviso.hidden = false;
      return 'existe';
    }
    const pedida = pedidos.find((p) => normal(p.cancion) === v);
    if (pedida) {
      aviso.textContent = `Ya la pidió ${pedida.nombre || 'alguien'} (${hace(pedida.creado)}). No hace falta pedirla de nuevo.`;
      aviso.hidden = false;
      return 'pedida';
    }
    return null;
  }

  function marcarError(nombre, texto) {
    const campo = form[nombre].closest('.campo');
    campo.classList.add('error');
    let err = campo.querySelector('.err');
    if (!err) { err = document.createElement('span'); err.className = 'err'; campo.appendChild(err); }
    err.textContent = texto;
    form[nombre].focus();
  }
  function limpiarErrores() {
    form.querySelectorAll('.campo.error').forEach((c) => { c.classList.remove('error'); c.querySelector('.err')?.remove(); });
  }
  function mensaje(tipo, texto) { const m = $('msgPedido'); m.className = 'p-msg ' + tipo; m.textContent = texto; }

  // ---------- Mensaje de WhatsApp para Rodri ----------
  const WHATSAPP_PEDIDOS = '5491139561326';   // 11 3956-1326 (Argentina: 54 9 + número sin el 15)
  function mensajeWhatsapp(d) {
    const quien = d.artista ? `«${d.cancion}» de ${d.artista}` : `«${d.cancion}»`;
    return [
      `¡Hola Rodri! ¿Cómo estás? Soy ${d.nombre}.`,
      `Quería pedirte que sumes la canción ${quien} al cancionero de Edificando Adoradores.`,
      d.link ? `Te dejo el enlace: ${d.link}` : '',
      d.comentario ? `Un comentario: ${d.comentario}` : '',
      'Me comprometo a hablar con mi líder de alabanza para proponer esta canción.',
      '¡Muchas gracias! Bendiciones 🙌',
    ].filter(Boolean).join('\n\n');
  }

  // ---------- Enviar ----------
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    limpiarErrores();
    mensaje('', '');
    const datos = {
      cancion: form.cancion.value.trim().replace(/\s+/g, ' '),
      artista: form.artista.value.trim(),
      link: form.link.value.trim(),
      nombre: form.nombre.value.trim(),
      comentario: form.comentario.value.trim(),
    };
    if (datos.cancion.length < 2) return marcarError('cancion', 'Escribí el nombre de la canción.');
    if (datos.nombre.length < 2) return marcarError('nombre', 'Escribí tu nombre, así Rodri sabe quién la pide.');
    if (revisarRepetida()) { form.cancion.focus(); return; }
    if (datos.link) {
      if (!/^https?:\/\//i.test(datos.link) && /^[^\s]+\.[^\s]+$/.test(datos.link)) datos.link = 'https://' + datos.link;
      if (!/^https?:\/\/[^\s]+$/i.test(datos.link)) return marcarError('link', 'El link tiene que empezar con https:// (o dejalo vacío).');
    }
    for (const k of Object.keys(datos)) if (!datos[k]) delete datos[k];

    // WhatsApp se abre YA (en el mismo toque), si no el celular lo bloquea. El pedido también queda en la lista.
    const wa = 'https://wa.me/' + WHATSAPP_PEDIDOS + '?text=' + encodeURIComponent(mensajeWhatsapp(datos));
    if (!form.web.value) {
      const ventana = window.open(wa, '_blank');
      if (ventana) { try { ventana.opener = null; } catch { /* nada */ } }
      else setTimeout(() => { location.href = wa; }, 400);   // bloqueado: vamos directo
    }

    const boton = $('enviarPedido');
    boton.disabled = true; $('enviarTx').textContent = 'Abriendo WhatsApp…';
    try {
      if (!form.web.value) await api('POST', '', datos);   // si el campo trampa tiene algo, es un robot: no se envía
      if (datos.nombre) guardar('pedido:nombre', datos.nombre);
      recienPedida = normal(datos.cancion);
      form.cancion.value = ''; form.artista.value = ''; form.link.value = ''; form.comentario.value = '';
      await cargar();
      const m = $('msgLista'); m.className = 'p-msg ok';
      m.textContent = `¡Gracias${datos.nombre ? ', ' + datos.nombre : ''}! «${datos.cancion}» quedó en la lista. Cuando la agreguemos al cancionero, desaparece de acá.`;
      pestana('pedidas');
      pintarLista();
    } catch (err) {
      console.error(err);
      const delServidor = err.servidor && /pedid|hora|encargado/i.test(err.servidor) ? err.servidor : '';
      mensaje('error', delServidor || 'No se pudo enviar el pedido. Revisá tu conexión y probá de nuevo.');
    } finally {
      setTimeout(() => { boton.disabled = false; $('enviarTx').textContent = 'Enviar pedido por WhatsApp'; }, 1200);
    }
  });
  form.cancion.addEventListener('input', () => { limpiarErrores(); revisarRepetida(); });
  form.link.addEventListener('input', limpiarErrores);

  // ---------- Pestañas ----------
  function pestana(cual) {
    const pedir = cual !== 'pedidas';
    $('tabPedir').setAttribute('aria-selected', String(pedir));
    $('tabPedidas').setAttribute('aria-selected', String(!pedir));
    form.hidden = !pedir;
    $('seccionPedidas').hidden = pedir;
    if (panel.classList.contains('abierto')) history.replaceState(null, '', location.pathname + location.search + (pedir ? '#pedir' : '#pedidas'));
    panel.querySelector('.p-cuerpo').scrollTop = 0;
  }
  $('tabPedir').addEventListener('click', () => { pestana('pedir'); $('msgLista').textContent = ''; });
  $('tabPedidas').addEventListener('click', () => pestana('pedidas'));

  // ---------- Abrir y cerrar ----------
  const resto = () => [document.querySelector('.topbar'), document.querySelector('.lib'), $('abrirPedidos'), $('abrirBuscar')];
  let origen = 'abrirPedidos';   // a qué botón vuelve el foco al cerrar
  function abrir(si, cual = 'pedir') {
    panel.classList.toggle('abierto', si);
    $('pScrim').classList.toggle('abierto', si);
    document.body.classList.toggle('pedidos-abierto', si);
    document.body.style.overflow = si ? 'hidden' : '';
    panel.setAttribute('aria-hidden', String(!si));
    panel.inert = !si;
    resto().forEach((el) => { if (el) el.inert = si; });   // mientras está abierto, el resto no se puede tocar
    const base = location.pathname + location.search;
    if (si) {
      pestana(cual);
      if (!form.nombre.value) form.nombre.value = guardado('pedido:nombre');
      cargar();
      revisarRepetida();
      if (cual === 'pedir' && matchMedia('(min-width: 900px)').matches) setTimeout(() => form.cancion.focus({ preventScroll: true }), 280);
    } else {
      if (/^#pedi(r|das)$/.test(location.hash)) history.replaceState(null, '', base);
      $('msgLista').textContent = '';
      $(origen).focus({ preventScroll: true });
    }
  }
  $('abrirPedidos').addEventListener('click', () => { origen = 'abrirPedidos'; abrir(true); });
  $('abrirPedidosTop').addEventListener('click', () => { origen = 'abrirPedidosTop'; abrir(true); });
  $('cerrarPedidos').addEventListener('click', () => abrir(false));
  $('pScrim').addEventListener('click', () => abrir(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('abierto')) abrir(false); });

  // ---------- Arranque ----------
  ponerIconos(panel);
  ponerIconos($('abrirPedidos'));
  panel.inert = true;
  if (location.hash === '#pedir' || location.hash === '#pedidas') abrir(true, location.hash.slice(1));   // links directos
  else cargar();                                 // para mostrar cuántas hay pedidas en la tarjeta
})();
