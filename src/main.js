// Arranque: lee el catálogo, prepara cada parte de la interfaz y abre las pestañas guardadas.
import { loadCatalog } from './core/index.js';
import { A, $, afterRender, render, prompt, setStatus, el } from './ui/app.js';
import { initPanels, openPractice6 } from './ui/panels.js';
import { initMesa, syncTools, fitView, applyView } from './ui/mesa.js';
import { initInfo, afterRenderInfo } from './ui/info.js';
import { initInstruments, afterRenderInst } from './ui/instruments.js';
import { initScope, afterRenderScope, scopeCtl, resetAcq } from './ui/scope.js';
import { initTabs, loadTabs, syncIn, renderTabs, save, onSyncIn } from './ui/tabs.js';
import { setTool } from './ui/mesa.js';

async function start() {
  try { await loadCatalog('.') }
  catch (e) { const s = $('#status'); s.textContent = 'No se pudo leer el catálogo de piezas (catalog/). Abre la página desde un servidor, por ejemplo: python3 -m http.server'; s.className = 'bad'; return }
  initPanels(); initMesa(); initInfo(setTool); initInstruments(); initScope(); initTabs();
  afterRender(afterRenderInfo); afterRender(afterRenderInst); afterRender(afterRenderScope); afterRender(save);
  onSyncIn(() => { resetAcq(); scopeCtl(); if (A.fit) requestAnimationFrame(fitView) });
  const from = loadTabs(); syncIn(); renderTabs(); syncTools(); render(); prompt();
  // primera visita (nada guardado): se abre la Práctica 6 completa en vez de una mesa vacía
  if (from === null && A.tabs.length === 1 && !A.st.comps.length) openPractice6(true);
  document.documentElement.classList.remove('boot-focus');
  requestAnimationFrame(() => fitView());
  if (from === 'proto-tabs-v1' || from === 'proto-p6') setStatus('Se abrieron tus montajes guardados de la versión anterior: quedaron en la placa B1, con los mismos nodos. El guardado viejo sigue intacto.', 'go');
  document.documentElement.dataset.ready = '1'
}
start();
