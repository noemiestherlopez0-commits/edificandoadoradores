// bienvenida.js — Pantalla de bienvenida (aparece al entrar) con "Empezar" y "Descargar web en el celular".
// No aparece si ya se abrió como app instalada, ni más de una vez por visita.
(function () {
  const $ = (id) => document.getElementById(id);
  const VISTO = 'bienvenida-vista';
  let foco = null;

  function mostrar(conPasos) {
    foco = document.activeElement;
    $('bienvenida').hidden = false;
    document.body.style.overflow = 'hidden';
    $('bvPasos').hidden = true; $('bvMsg').textContent = '';
    $('bvDescargar').hidden = APP.instalada();
    if (conPasos) descargar();
    // En compu el foco va a "Empezar" (para el teclado); en celular no hace falta y deja un borde feo
    if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => $('bvEmpezar').focus({ preventScroll: true }), 50);
  }
  function cerrar() {
    $('bienvenida').classList.add('saliendo');
    try { sessionStorage.setItem(VISTO, '1'); } catch { /* modo privado */ }
    setTimeout(() => { $('bienvenida').hidden = true; $('bienvenida').classList.remove('saliendo'); document.body.style.overflow = ''; if (foco && foco !== document.body) foco.focus({ preventScroll: true }); }, 320);
  }
  async function descargar() {
    const r = await APP.instalar();
    if (r === 'accepted') { $('bvMsg').textContent = '¡Listo! Ya la tenés en tu celular.'; $('bvDescargar').hidden = true; return; }
    if (r === 'dismissed') return;
    // Este navegador no instala con un toque: mostramos los pasos (en iPhone es siempre así)
    $('bvPasosIos').hidden = !APP.esIOS();
    $('bvPasosOtro').hidden = APP.esIOS();
    $('bvPasos').hidden = false;
    $('bvPasos').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  $('bvEmpezar').addEventListener('click', cerrar);
  $('bvDescargar').addEventListener('click', descargar);
  document.querySelectorAll('[data-instalar]').forEach((b) => b.addEventListener('click', () => mostrar(true)));
  document.querySelectorAll('[data-inicio]').forEach((b) => b.addEventListener('click', () => mostrar(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('bienvenida').hidden) cerrar(); });
  addEventListener('app-instalada', () => { $('bvDescargar').hidden = true; document.querySelectorAll('[data-instalar]').forEach((b) => { b.hidden = true; }); });

  if (APP.instalada()) document.querySelectorAll('[data-instalar]').forEach((b) => { b.hidden = true; });
  let visto = false;
  try { visto = !!sessionStorage.getItem(VISTO); } catch { /* modo privado */ }
  if (!APP.instalada() && !visto) mostrar(false);
  ponerIconos($('bienvenida'));
})();
