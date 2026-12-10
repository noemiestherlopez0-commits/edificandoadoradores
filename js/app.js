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
})();
