# Seguridad

## Cómo reportar una falla

Si encuentras una falla de seguridad (por ejemplo, un montaje JSON que logra correr código, un texto que se pinta como HTML o una forma de sacar datos del navegador), no la publiques en un issue abierto.

1. Usa **Report a vulnerability** en la pestaña Security del repositorio en GitHub (reporte privado).
2. Si esa opción no aparece, abre un issue que diga solo "tengo un reporte de seguridad" y sin detalles, y se acuerda por dónde mandarlo.

Incluye los pasos para reproducirla y, si aplica, el JSON que la dispara. Se responde apenas se pueda y se avisa cuando quede corregida.

## Qué protege hoy la app

- **Solo scripts propios.** La página no tiene scripts en línea, ni atributos `on...=`, ni `eval` o `new Function`. La política de contenido (CSP) va en un `<meta>` del `index.html` y como encabezado en `vercel.json`: `script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, y `frame-ancestors 'none'` (este último solo funciona como encabezado).
- **Fuentes alojadas en el sitio.** Inter y JetBrains Mono están en `fonts/`; la página no carga nada de terceros.
- **Conexiones.** `connect-src` solo permite el mismo sitio, `https://api.groq.com` y `https://integrate.api.nvidia.com`, reservados para el asistente con IA. Hoy la app no hace ninguna petición a esos dominios.
- **Texto del usuario.** Nombres de pestañas, nombres de piezas y notas se pintan con `textContent` o se escapan. `tests/seguridad.test.js` y `tests/e2e.mjs` cargan un montaje con HTML y scripts en esos campos y comprueban que se ve como texto y que no corre nada.
- **Importar JSON.** Máximo 2 MB, 40 pestañas, 20 placas y 2000 piezas. Se validan tipos, rangos, huecos (por expresión regular y contra las placas que existen), colores, tipos de placa y de chip conocidos, y no se aceptan claves desconocidas. Lo que no cumple se descarta con un mensaje que dice qué y por qué.
- **Encabezados** (en `vercel.json`): `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` que apaga cámara, micrófono, ubicación, USB y pagos, `X-Frame-Options: DENY` y `Cross-Origin-Opener-Policy: same-origin`.
- **Datos.** Los montajes y las preferencias se guardan solo en el localStorage del navegador. No hay cuentas, ni servidor propio, ni analítica.

## Llaves de IA (asistente, todavía no está hecho)

El asistente con IA de la hoja de ruta va a usar la llave que ponga cada persona, de Groq o de NVIDIA. Reglas para cuando se construya:

1. **La llave nunca va en el repositorio ni en el sitio.** El sitio no trae llaves propias; cada persona pone la suya.
2. **La llave sale del navegador solo hacia el proveedor**, directo a `api.groq.com` o `integrate.api.nvidia.com` por HTTPS. Ningún servidor intermedio la ve. La CSP bloquea cualquier otro destino.
3. **Por defecto vive solo en la sesión** (`sessionStorage`, se borra al cerrar la pestaña). Guardarla en el navegador para la próxima vez es una opción que la persona marca, con un botón para borrarla.
4. **No se exporta.** La llave no entra en el JSON del montaje, ni en "Copiar todas las pestañas", ni en los registros de la consola.
5. **Lo que responde la IA es texto del usuario:** se pinta con `textContent` y, si propone un montaje, pasa por el mismo validador que un JSON importado antes de tocar la mesa.
6. Se recomienda crear una llave solo para esta app, con límite de gasto, y revocarla si se sospecha que se filtró.
