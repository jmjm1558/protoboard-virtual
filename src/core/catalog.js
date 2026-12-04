// Catálogo como datos: placas (catalog/boards.json) y componentes (catalog/components.json).
// El núcleo lee de aquí la geometría de cada placa y los pines y modelos de cada chip.
// El navegador lo llena con fetch (loadCatalog); las pruebas de Node con setCatalog y fs.
export const BOARD_TYPES = {};   // id → definición de la placa
export const CHIPS = {};         // LM324, LM358 → {n, vcc, vee, units, fn}
export const OAM = {};           // modelo dinámico del op-amp: {gbw, sr}
export const CATALOG = { boards: [], components: [], categories: [] };

export function setCatalog(boards, comps) {
  for (const k of Object.keys(BOARD_TYPES)) delete BOARD_TYPES[k];
  for (const k of Object.keys(CHIPS)) delete CHIPS[k];
  for (const k of Object.keys(OAM)) delete OAM[k];
  CATALOG.boards = boards.boards || [];
  CATALOG.components = comps.components || [];
  CATALOG.categories = comps.categories || [];
  for (const b of CATALOG.boards) BOARD_TYPES[b.id] = b;
  for (const c of CATALOG.components) {
    if (c.type !== 'chip' || c.status !== 'aprobado') continue;
    const fn = {};
    for (const [p, t] of Object.entries(c.pins)) fn[+p] = t;
    CHIPS[c.kind] = { n: Object.keys(fn).length, vcc: c.vcc, vee: c.vee, units: c.units, fn };
    if (c.model) OAM[c.kind] = { gbw: c.model.gbw, sr: c.model.sr };
  }
}

export async function loadCatalog(base = '.') {
  const get = p => fetch(`${base}/${p}`).then(r => { if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); });
  const [b, c] = await Promise.all([get('catalog/boards.json'), get('catalog/components.json')]);
  setCatalog(b, c);
  return CATALOG;
}

// placas que se pueden poner en la mesa (las "en revisión" se listan pero no se ponen)
export const placeable = id => BOARD_TYPES[id]?.status === 'aprobado' && ['breadboard', 'perfboard'].includes(BOARD_TYPES[id].kind);
