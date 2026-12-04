# Cómo contribuir

## La regla

**Nada entra al catálogo sin revisar el datasheet y los pines.** Un componente o una placa con un pin mal puesto hace que alguien monte mal en el laboratorio confiando en la app. Por eso cada aporte trae su fuente y se revisa pin por pin antes de aprobarse.

## Proponer un componente o una placa

1. Abre un issue o un pull request que agregue la entrada a `catalog/components.json` o `catalog/boards.json` con `"status": "en revisión"`. Mientras esté así aparece en la biblioteca pero no se puede poner.
2. Incluye el enlace al datasheet oficial del fabricante (campo `datasheet`), no a una tienda ni a un blog.
3. Escribe la tabla de pines tal como sale en el datasheet: número, nombre y función. Para chips, cuáles pines son alimentación y cuáles son entradas y salidas de cada unidad.
4. Si el comportamiento eléctrico cambia (no solo el dibujo), agrega una prueba en `tests/` que compare contra ngspice u otra referencia, como las de la Práctica 6.
5. Quien revisa compara pin por pin contra el datasheet. Solo entonces el estado pasa a `"aprobado"`.

## Cambios de código

- Sin paso de compilación: módulos ES en `src/`, servidos tal cual. Prueba con `python3 -m http.server`.
- `npm test` tiene que pasar sin instalar nada. Si tocas la interfaz, corre también `tests/e2e.mjs` (ver el README).
- Sin scripts en línea, sin atributos `on...=`, sin `eval` ni `new Function`, sin `innerHTML` con texto que venga del usuario: la CSP y las pruebas de seguridad lo exigen (ver `SECURITY.md`).
- Texto de la interfaz en español, sin rayas largas (em dash) y sin emoji.
- Un guardado viejo tiene que seguir abriendo igual: si cambias el formato del montaje, sube `FORMAT` en `src/core/state.js` y agrega la migración con su prueba.

## Licencia

Al contribuir aceptas que tu aporte se publique bajo [AGPL-3.0](LICENSE).
