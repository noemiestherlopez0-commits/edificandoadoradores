// app.js — Instalar la web como app en el celular (y que abra aunque no haya internet).
(function () {
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

  let aviso = null;   // el permiso para instalar que da Chrome/Android
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); aviso = e; });
  addEventListener('appinstalled', () => { aviso = null; dispatchEvent(new Event('app-instalada')); });

  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.APP = {
    instalada, esIOS,
    puedeInstalar: () => !!aviso,
    async instalar() {   // devuelve 'accepted', 'dismissed' o null si este navegador no deja instalar con un toque
      if (!aviso) return null;
      aviso.prompt();
      const { outcome } = await aviso.userChoice;
      aviso = null;
      return outcome;
    },
  };
  if (instalada()) document.documentElement.classList.add('es-app');

  // Teclado del celular: en iPhone tapa la pantalla sin achicarla. Medimos cuánto ocupa (--teclado)
  // y el alto que queda libre (--vvh) para que las tarjetas de abajo suban por encima del teclado.
  const vv = window.visualViewport;
  if (vv) {
    const raiz = document.documentElement;
    const medir = () => {
      const tapa = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      raiz.style.setProperty('--teclado', tapa + 'px');
      raiz.style.setProperty('--vvh', Math.round(vv.height) + 'px');
      raiz.classList.toggle('con-teclado', tapa > 80);
    };
    vv.addEventListener('resize', medir);
    vv.addEventListener('scroll', medir);
    medir();
    // Al tocar un campo, lo llevamos a la vista cuando termina de abrir el teclado
    document.addEventListener('focusin', (e) => {
      const campo = e.target.closest('input, textarea, select');
      if (!campo) return;
      setTimeout(() => { medir(); campo.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350);
    });
  }
})();
