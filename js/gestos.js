// gestos.js — Gestos con el dedo en el celular:
//  1) Bajar una tarjeta (filtrar y ordenar, agregar canción, editar) para cerrarla.
//  2) Tirar la pantalla hacia abajo para recargar      (solo en la app instalada: el navegador ya lo trae).
//  3) Deslizar desde el borde izquierdo para volver     (solo en la app instalada del iPhone: Android ya lo trae).
(function () {
  const celular = () => matchMedia('(max-width: 860px)').matches;
  const app = () => window.APP && APP.instalada();

  // ¿El dedo está sobre algo que todavía puede subir (una lista con scroll)? Entonces no es gesto: es scroll.
  function puedeSubir(el, hasta) {
    for (; el && el !== hasta.parentElement; el = el.parentElement) {
      if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight) return true;
    }
    return false;
  }

  // ---------- 1) Bajar la tarjeta para cerrarla ----------
  // hoja: la tarjeta; cerrar: qué hacer al soltarla abajo (tocar su fondo oscuro ya la cierra)
  function bajarParaCerrar(hoja, cerrar) {
    if (!hoja) return;
    let y0 = 0, t0 = 0, dy = 0, activo = false;
    hoja.addEventListener('touchstart', (e) => {
      if (!celular() || !hoja.classList.contains('abierto') || e.touches.length > 1) return;
      if (e.target.closest('input, textarea, select')) return;
      if (puedeSubir(e.target, hoja)) return;
      y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0; activo = true;
    }, { passive: true });
    hoja.addEventListener('touchmove', (e) => {
      if (!activo) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { hoja.style.transform = ''; hoja.style.transition = ''; return; }   // hacia arriba: scroll normal
      if (e.cancelable) e.preventDefault();
      hoja.style.transition = 'none';
      hoja.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const soltar = () => {
      if (!activo) return;
      activo = false;
      const rapido = dy / Math.max(1, performance.now() - t0) > 0.6;   // un "tirón" rápido también cierra
      hoja.style.transition = ''; hoja.style.transform = '';
      if (dy > 90 || (dy > 30 && rapido)) cerrar();
    };
    hoja.addEventListener('touchend', soltar);
    hoja.addEventListener('touchcancel', soltar);
  }

  // ---------- 2) Tirar hacia abajo para recargar (app instalada) ----------
  function tirarParaRecargar() {
    const ind = document.createElement('div');
    ind.className = 'g-recarga';
    ind.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg>';
    document.body.appendChild(ind);
    let y0 = null, dy = 0;
    const LISTO = 80;
    const ocupado = () => document.body.style.overflow === 'hidden' || document.querySelector('.abierto, .bienv:not([hidden])');
    addEventListener('touchstart', (e) => {
      y0 = (app() && window.scrollY <= 0 && e.touches.length === 1 && !ocupado()) ? e.touches[0].clientY : null;
      dy = 0;
    }, { passive: true });
    addEventListener('touchmove', (e) => {
      if (y0 === null) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0 || window.scrollY > 0) { ind.style.opacity = 0; return; }
      const d = Math.min(dy * 0.5, 70);
      ind.style.opacity = Math.min(1, dy / LISTO);
      ind.style.transform = `translate(-50%, ${d}px) rotate(${dy * 2}deg)`;
      ind.classList.toggle('listo', dy > LISTO);
    }, { passive: true });
    addEventListener('touchend', () => {
      if (y0 === null) return;
      y0 = null;
      if (dy > LISTO && window.scrollY <= 0) {
        ind.classList.add('girando');
        setTimeout(() => location.reload(), 250);
      } else { ind.style.opacity = 0; ind.style.transform = ''; ind.classList.remove('listo'); }
    });
  }

  // ---------- 3) Deslizar desde el borde para volver (app instalada en iPhone) ----------
  function bordeParaVolver(destino) {
    const flecha = document.createElement('div');
    flecha.className = 'g-volver';
    flecha.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
    document.body.appendChild(flecha);
    let x0 = null, y0 = 0, dx = 0;
    const LISTO = 90;
    addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      x0 = (app() && APP.esIOS() && t.clientX < 24 && e.touches.length === 1 && document.body.style.overflow !== 'hidden') ? t.clientX : null;
      y0 = t.clientY; dx = 0;
    }, { passive: true });
    addEventListener('touchmove', (e) => {
      if (x0 === null) return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      if (Math.abs(t.clientY - y0) > 60 && dx < 40) { x0 = null; flecha.style.opacity = 0; return; }   // era scroll vertical
      flecha.style.opacity = Math.min(1, dx / LISTO);
      flecha.style.transform = `translate(${Math.min(dx * 0.6, 60)}px, -50%)`;
      flecha.classList.toggle('listo', dx > LISTO);
    }, { passive: true });
    addEventListener('touchend', () => {
      if (x0 === null) return;
      x0 = null;
      flecha.style.opacity = 0; flecha.style.transform = ''; flecha.classList.remove('listo');
      if (dx > LISTO) {
        if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back();
        else location.href = destino;
      }
    });
  }

  window.GESTOS = { bajarParaCerrar, tirarParaRecargar, bordeParaVolver };
})();

// Se activan solos según la página
(function () {
  const $ = (id) => document.getElementById(id);
  const conFondo = (hoja, fondo) => { if ($(hoja) && $(fondo)) GESTOS.bajarParaCerrar($(hoja), () => $(fondo).click()); };
  conFondo('panel', 'scrim');        // lista: Filtrar y ordenar
  conFondo('pedidos', 'pScrim');     // lista: Agregar canción
  conFondo('editor', 'eScrim');      // canción: Editar
  GESTOS.tirarParaRecargar();
  if ($('letra')) GESTOS.bordeParaVolver('./');   // en una canción, volver a la lista
})();
