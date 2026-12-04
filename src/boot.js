// Antes de pintar: el tema y el modo enfoque guardados, para que la página no parpadee al cargar.
// Script clásico y propio (la CSP no deja scripts en línea).
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('proto-ui-v1') || 'null') || {}, d = document.documentElement;
    d.dataset.theme = p.theme === 'light' || p.theme === 'dark' ? p.theme : 'system';
    if (p.focus) d.classList.add('boot-focus');
  } catch (e) { document.documentElement.dataset.theme = 'system' }
})();
