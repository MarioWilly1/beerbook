// A6 — tocar de nuevo la pestaña ya activa de la barra inferior. El reset
// de sub-pestaña que ya existía (LaBarra.js/MiCuaderno.js, por
// location.key) solo cubre cruzar DESDE otra pestaña principal — tocar la
// MISMA pestaña que ya está activa no genera una navegación nueva
// (mismo path), así que ese efecto nunca se dispara. Este pub/sub minúsculo
// es el único punto de verdad: NativeShell.js lo emite con el path tocado
// cuando detecta que ya era el activo; cada pantalla principal (LaBarra,
// MiCuaderno, Social) se suscribe y, si el path es el suyo, vuelve a su
// sub-pestaña inicial — independiente de cómo react-router trate location.key
// en una navegación "a sí misma".
const listeners = new Set();

export function emitActiveTabTapped(path) {
  listeners.forEach((fn) => fn(path));
}

export function onActiveTabTapped(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
