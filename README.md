# Protoboard virtual

Una protoboard en el navegador para montar circuitos de laboratorio hueco por hueco **y verificarlos antes de energizar**. Nació en el curso Taller IV (electrónica análoga): montar en físico toma tiempo y a veces queda algo mal conectado sin saber qué.

**Úsala:** https://protoboard-virtual.vercel.app

## Qué hace

- Protoboard como la real: buses de 5 huecos, filas a–e y f–j que unen sus 5 huecos, buses partidos opcionales.
- Fuente doble con salida fija de 5 V, generador de funciones, multímetro (V, Ω, continuidad) y osciloscopio de 2 canales con disparo, Autoset y mediciones (Vpp, frecuencia, Δt, fase, Av en dB).
- Simulación en DC y en el tiempo: LED que prenden en vivo, amplificadores operacionales LM358 y LM324 con ancho de banda y slew rate, capacitores.
- **Qué está unido con qué**, fila por fila, y **chequeo contra el esquema de cada práctica**, regla por regla, con la causa cuando algo falla.
- Pestañas, deshacer, selección múltiple, editor de piezas, exportar conexiones, selector de resistencias por código de colores.

Los resultados están validados contra ngspice en la Práctica 6 (seguidor, comparadores, sumador e integrador): ver `tests/`.

## Hoja de ruta

1. Hoja de vida del montaje: versiones que funcionaron y que no, comparar y restaurar.
2. Asistente con IA que propone cambios concretos y los simula antes de mostrarlos.
3. Componentes de Taller III y IV: diodos, zener, puentes, reguladores, BJT, transformador.
4. Catálogo comunitario: cualquiera propone componentes o placas; entran solo después de revisar datasheet y pines.

## Correr y probar

No necesita instalación: abre `index.html` en el navegador.

```
node tests/punto2.test.js index.html
node tests/punto1.test.js index.html
node tests/transitorio.test.js index.html
```

## Cómo se hizo

Creada e ideada por **Juan Jiménez** ([@jmjm1558](https://github.com/jmjm1558)), estudiante de Ingeniería Física y ML engineer: idea, diseño, criterios de verificación y validación de laboratorio. El código se escribió con asistencia de IA (Claude, de Anthropic).

## Licencia

[AGPL-3.0](LICENSE): puedes usarla, estudiarla y modificarla. Si publicas una versión modificada como servicio web, debes publicar también su código.
