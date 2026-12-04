# Protoboard virtual

Una mesa de laboratorio en el navegador para montar circuitos hueco por hueco **y verificarlos antes de energizar**. Nació en el curso Taller IV (electrónica análoga): montar en físico toma tiempo y a veces queda algo mal conectado sin saber qué.

**Úsala:** https://protoboard-virtual.vercel.app

## Qué hace

- **Mesa libre:** se mueve y se hace zoom (rueda, pellizco, barra espaciadora o botón del medio). En la mesa caben varias placas: Protoboard 830, Protoboard 400 y placa perforada verde (cada hueco es un pad aislado). Cada placa se agrega, se mueve arrastrando su etiqueta, se gira de a 90° y se borra. "Unir buses" pone un puente por bus entre dos protoboards. La ESP32 aparece en la biblioteca como "en revisión" y todavía no se puede poner.
- **Protoboard como la real:** buses de 5 huecos, filas a–e y f–j que unen sus 5 huecos, buses partidos opcionales en la 830.
- **Instrumentos:** fuente doble con salida fija de 5 V, generador de funciones, multímetro (V, Ω, continuidad), potenciómetros y osciloscopio de 2 canales con disparo, Autoset y mediciones (Vpp, frecuencia, Δt, fase, Av en dB). Si se quitan las sondas, el aviso ofrece "Volver a poner sondas" (CH1 y luego CH2, Esc cancela) y "Deshacer".
- **Cables:** de dos clics o a mano alzada con el lápiz. El trazo se simplifica y sus puntas caen en el hueco más cercano. Forma recta (tramos rectos con esquinas suaves) o curva, con puntos que se arrastran, se agregan con doble clic y se quitan. Colores fijos o "Color automático": rojo si el cable llega a un + de la fuente, negro si llega a GND.
- **Simulación en DC y en el tiempo:** LED que prenden en vivo, amplificadores operacionales LM358 y LM324 con ancho de banda y slew rate, capacitores.
- **Qué está unido con qué**, fila por fila, y **chequeo contra el esquema de cada práctica**, regla por regla, con la causa cuando algo falla.
- Pestañas, deshacer, selección múltiple, editor de piezas, notas del montaje, exportar e importar en JSON, selector de resistencias por código de colores.
- Paneles que se esconden (biblioteca, instrumentos, barra de herramientas, vista general, panel inferior, barra de estado), modo enfoque y tema Sistema, Claro u Oscuro. La app recuerda todo eso en el navegador. Las placas se ven siempre como objetos físicos, también en modo oscuro.

Los resultados están validados contra ngspice en la Práctica 6 (seguidor, comparadores, sumador e integrador): ver `tests/`.

## Atajos

| Tecla | Qué hace |
|---|---|
| Ctrl+K | Buscar en la biblioteca |
| V, C, L, H, S | Seleccionar, Cable, Lápiz, Mover mesa, Sondas |
| R | Girar la pieza elegida |
| F | Modo enfoque |
| + − 0 | Acercar, alejar, ver todo |
| Supr o Retroceso | Borrar lo elegido |
| Ctrl+Z, Ctrl+D | Deshacer, duplicar |
| Esc | Cancelar lo que esté a medias |

## Correr y probar

No hay paso de compilación ni dependencias. Desde una copia limpia del repositorio:

```
python3 -m http.server 8000
```

y abrir http://localhost:8000. Abrir `index.html` directo con doble clic no sirve: los módulos ES y el catálogo JSON necesitan un servidor.

Pruebas del núcleo (solo Node, sin instalar nada):

```
npm test
```

Corre la comparación contra ngspice de los cuatro puntos de la Práctica 6, la seguridad del importador, la migración de los guardados viejos comparada contra la versión en producción (commit `15d74b0`, necesita git) y la conectividad de las placas.

Pruebas de punta a punta en el navegador con Playwright. Playwright no es dependencia del repositorio: se instala aparte y se pasa su ruta.

```
PLAYWRIGHT=/ruta/a/node_modules/playwright node tests/e2e.mjs
SHOTS=/ruta/capturas PLAYWRIGHT=/ruta/a/node_modules/playwright node tests/e2e.mjs
```

La segunda forma además guarda capturas en claro, oscuro y 390 px.

## Archivos que se publican

`index.html`, `styles.css`, `favicon.svg`, `vercel.json`, `src/` (boot.js, main.js, core/ y ui/), `catalog/` y `fonts/`. Nada más: `tests/`, `package.json` y los .md no hacen falta en el sitio.

```
src/core/   el modelo: catálogo, geometría de las placas, nodos, solución DC, simulación en el tiempo, chequeos, formato
src/ui/     la pantalla: mesa, biblioteca, instrumentos, osciloscopio, paneles, pestañas
catalog/    placas y componentes en JSON
```

## Formato del montaje (para escribirlo a mano o con una IA)

Un montaje es un objeto JSON. Se pega en el panel inferior, pestaña **Exportar**, y se usa **Cargar en esta pestaña** o **Cargar en pestaña nueva**. Lo que no cumple el formato se descarta con un mensaje que dice qué pieza y por qué; el resto carga igual.

```json
{
  "v": 2,
  "boards": [
    { "id": "B1", "type": "bb830", "x": 150, "y": 20, "rot": 0 },
    { "id": "B2", "type": "perf", "x": 150, "y": 420, "rot": 0 }
  ],
  "comps": [
    { "type": "wire", "legs": ["5V+", "B1:tp2"], "color": "#d62828" },
    { "type": "wire", "legs": ["5V-", "B1:tn2"], "color": "#222" },
    { "type": "res", "name": "R1", "legs": ["B1:tp10", "B1:a10"], "r": 330 },
    { "type": "led", "name": "D1", "legs": ["B1:b10", "B1:b14"] },
    { "type": "wire", "legs": ["B1:c14", "B1:tn14"], "color": "#222", "shape": "recta" },
    { "type": "cap", "legs": ["B2:a1", "B2:a4"], "cv": 1e-7 }
  ],
  "v1": 12, "v2": 12, "lim1": 100, "lim2": 100, "split": false,
  "gen": { "shape": "seno", "vpp": 0.1, "f": 100, "off": 0 },
  "notes": "LED con 330 ohm desde la salida de 5 V."
}
```

### Campos de arriba

| Campo | Qué es |
|---|---|
| `v` | Versión del formato: 2. Un montaje sin `boards` se lee como formato 1 y todo va a la placa B1. |
| `boards` | Placas en la mesa, hasta 20. `id` es `B1`, `B2`, ...; `type` es `bb830`, `bb400` o `perf`; `x`, `y` es la esquina en la mesa; `rot` es 0, 90, 180 o 270. |
| `comps` | Piezas, hasta 2000. |
| `v1`, `v2` | Voltaje de los canales CH1 y CH2 de la fuente, de 0 a 30 V. |
| `lim1`, `lim2` | Límite de corriente de cada canal, en mA (0 a 3000). |
| `split` | `true` si los buses de la 830 están cortados en la mitad. |
| `gen` | Generador: `shape` (`seno`, `tri` o `cuad`), `vpp` (0 a 40), `f` en Hz, `off` (offset en V, de −20 a 20). |
| `notes` | Texto libre, hasta 4000 caracteres. Se ve en Exportar y en Conexiones. |
| `bench` | Posición de la fuente y el generador en la mesa (`x`, `y`). Opcional. |

Una clave que no está en esta tabla se ignora y se avisa.

### Huecos

- Protoboard: `B1:a12` es la fila a, columna 12 (filas a–j). Los buses son `tp` (+ de arriba), `tn` (− de arriba), `bn` (− de abajo) y `bp` (+ de abajo) con el número de la columna que tienen al lado: `B1:tp2`. Los buses van en grupos de 5 y saltan una columna cada 6 (no existen `tp7`, `tp13`, `tp19`, ...).
- Placa perforada: `B2:a1` a `B2:t30` (20 filas a–t, 30 columnas). Cada hueco es un nodo propio.
- Bornes de la mesa: `CH1+`, `CH1-`, `CH2+`, `CH2-`, `5V+`, `5V-`, `GEN+`, `GEN-`.
- Un hueco sin placa (`a12`) se entiende como de la primera placa.

### Piezas

| `type` | Campos |
|---|---|
| `wire` | `legs` (2 huecos), `color` (`#rgb` o `#rrggbb`), `shape` opcional (`recta` o `curva`), `pts` opcional (puntos de forma). |
| `res` | `legs` (2), `r` en ohm. |
| `pot` | `legs` (3: extremo, cursor, extremo), `r` en ohm, `pos` de 0 a 1. |
| `cap` | `legs` (2), `cv` en faradios (1e-12 a 1e-2). |
| `led` | `legs` (2: primero el ánodo, la pata larga). |
| `chip` | `kind` (`LM358` o `LM324`), `b` (placa), `c` (columna del pin 1), `flip` (false: muesca a la izquierda y pin 1 abajo en la fila f). En la perforada, `top` es la fila de arriba del chip y la de abajo queda tres filas más abajo. |

Todas aceptan `name` (hasta 12 letras, números o `_ . + - ( ) # /`). Sin nombre se numeran solas: R1, D1, C1, RV1, U1, W1.

### Varias pestañas

"Copiar todas las pestañas" da `{ "v": 2, "active": 0, "tabs": [ { "name": "Punto 1", "st": { ... }, "sc": { ... } } ] }`, donde `st` es un montaje como el de arriba y `sc` la configuración del osciloscopio. Ese mismo texto se puede cargar y abre cada pestaña. Hasta 40 pestañas.

### Dónde se guarda

Todo queda en el navegador (localStorage), nada sale a ningún servidor. `proto-tabs-v2` guarda las pestañas; `proto-ui-v1`, el tema y los paneles. Si existe un guardado de la versión anterior (`proto-tabs-v1`), se abre migrado a la placa B1 y no se borra.

## Hoja de ruta

1. Hoja de vida del montaje: versiones que funcionaron y que no, comparar y restaurar.
2. Asistente con IA que propone cambios concretos y los simula antes de mostrarlos (ver `SECURITY.md` para el manejo de las llaves).
3. Componentes de Taller III y IV: diodos, zener, puentes, reguladores, BJT, transformador.
4. Catálogo comunitario: cualquiera propone componentes o placas; entran solo después de revisar datasheet y pines (ver `CONTRIBUTING.md`).

## Cómo se hizo

Creada e ideada por **Juan Jiménez** ([@jmjm1558](https://github.com/jmjm1558)), estudiante de Ingeniería Física y ML engineer: idea, diseño, criterios de verificación y validación de laboratorio. El código se escribió con asistencia de IA (Claude, de Anthropic).

## Licencia

[AGPL-3.0](LICENSE): puedes usarla, estudiarla y modificarla. Si publicas una versión modificada como servicio web, debes publicar también su código. Las fuentes Inter y JetBrains Mono van con su licencia OFL en `fonts/`.
