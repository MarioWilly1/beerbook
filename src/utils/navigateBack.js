// L3 — "atrás" desde la flecha de una cabecera: `navigate(-1)` normal
// cuando esta pantalla tiene de verdad una entrada anterior en el
// historial de ESTE WebView, pero un enlace profundo (notificación, deep
// link, URL pública compartida) puede aterrizar directo en una pantalla
// secundaria sin haber pasado por ninguna pestaña antes — ahí
// `navigate(-1)` no tiene a dónde ir. react-router v6 guarda `idx` en
// `history.state`, empezando en 0 para la primera entrada de la sesión: si
// ya estamos en la 0, no hay "atrás" real, así que se va directo a la
// ruta de respaldo en vez de intentarlo.
export function resolveBack(navigate, rootFallback) {
  if (window.history.state?.idx > 0) navigate(-1);
  else navigate(rootFallback, { replace: true });
}
