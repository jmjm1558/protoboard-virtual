// Carga el núcleo con el catálogo leído del disco, como lo hace la página con fetch.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = await import(path.join(root, 'src/core/index.js'));
const rd = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
core.setCatalog(rd('catalog/boards.json'), rd('catalog/components.json'));
export const L = core;
export const EXS = await import(path.join(root, 'src/core/examples.js'));
export { root };
