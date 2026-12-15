// Aviso global de "se acaba de registrar una cerveza por primera vez".
// NativeSwipeTabs (NativeShell.js) mantiene algunas pestañas principales
// montadas en segundo plano para precargar al vecino hacia donde se
// desliza — así que una pantalla que solo hace fetch() una vez al montar
// (La Barra, Bitácora) nunca se entera de un registro hecho en OTRA
// pestaña sin reiniciar la app. Mismo patrón simple que
// backHandlerStack.js: lista de listeners, sin dependencias externas.
let listeners = [];

export function onBeerRegistered(fn) {
  listeners.push(fn);
  return () => { listeners = listeners.filter((l) => l !== fn); };
}

export function emitBeerRegistered(beerId) {
  listeners.forEach((fn) => fn(beerId));
}
