# RiBeer's (carpeta beer_catalog) — guía para Claude Code

App de cerveza gamificada. React (CRA) + Supabase (proyecto lgxtslabmyewqfnbhnly) + Capacitor Android + Vercel.
Web = `Layout.js` (sidebar). Nativo = `NativeShell.js` (barra inferior, solo con Capacitor.isNativePlatform()).
Toda funcionalidad vive en AMBAS plataformas; solo cambia la interfaz.

## Reglas
- Español de España, tuteo, en la interfaz y en las respuestas. Nada de voseo ("tenés", "elegí", "acá").
- Sin commit ni push sin OK explícito de Mario. Commits separados por tema.
- No cambiar el bundle ID `com.mariowilly.beerbook` ni los redirects de auth.
- La marca de la app es "RiBeers" (sin apóstrofo). La cuenta de redes sociales sigue siendo Chapa y Espuma, @chapa_y_espuma — no renombrarla.
- El nombre real (`profiles.nombre`) es privado: en pantalla se usa `username`.
- Al añadir una columna a `profiles`, añadir también su `GRANT SELECT` (ya rompió la app 3 veces).
- Tras cualquier cambio de permisos o columnas de `profiles` (GRANT/REVOKE), probar el registro de un usuario nuevo y la carga del perfil. Un `upsert` con una columna sin SELECT da 403 y bloquea el alta de usuarios (pasó con `nombre`).
- Migraciones SQL: se aplican a mano en el SQL Editor de Supabase si no hay conexión directa.
- Textos nuevos: siempre con `t()` y claves en es/en/de a la vez.

## Cómo gastar poco límite
- Antes de leer ficheros, consulta `graphify-out/GRAPH_REPORT.md` y usa grep. No releas el repo entero.
- Un tema por sesión. Respuestas finales de máximo 10 líneas, con tabla si hay varios datos.
- Máximo 3 intentos por problema. Si no se cumple el criterio de éxito, para e informa con los números.
- Tareas mecánicas (traducciones, renombrados, lint) con el modelo más barato; el difícil, con el potente.

## Verificar (no pedir a Mario que pruebe a ciegas)
- ESLint salta solo tras cada edición (hook). Antes de entregar: `npm run build`.
- En móvil real, por adb: `C:\AndroidSDK\platform-tools\adb.exe` (puede no estar en el PATH).
  `adb shell input swipe` para gestos, `adb exec-out screencap -p` para ver la pantalla,
  `adb shell dumpsys gfxinfo <paquete> framestats` para fluidez, `adb logcat` para consola del WebView.
- Criterio de fluidez a cumplir: menos de 5 % de frames lentos y ningún fotograma en negro al deslizar.

## Desarrollo
- Debug: `REACT_APP_DEBUG=true` en `.env` activa `logDebug` y su panel (apagado por defecto).
- Live Reload: `CAP_LIVE_RELOAD_URL=http://IP:3000` + `npx cap sync android` + Run. Quitar antes de producción.
- Al cambiar la URL de Live Reload: sync + Run, nunca solo sync.
