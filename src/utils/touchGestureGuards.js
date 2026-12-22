// Guards usados por NativeSwipeTabs.jsx (swipe interactivo, sigue el dedo en
// vivo) — evitan robarle el gesto horizontal a un control con su propio
// arrastre (el slider de alcohol de BeerFilters, un <select>) o a algo con
// scroll horizontal propio (la fila de historias, StoryBar.jsx).
export function isFormControl(el) {
  return ["INPUT", "SELECT", "TEXTAREA"].includes(el?.tagName);
}

// Mismo criterio que findScrollParent en NativePullToRefresh.jsx, pero para
// scroll HORIZONTAL.
export function hasHorizontalScrollAncestor(el) {
  let node = el;
  while (node && node !== document.body) {
    if (node.scrollWidth > node.clientWidth + 1) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    node = node.parentElement;
  }
  return false;
}

// FALLO: al mover el dedo sobre el mapa embebido de La Barra
// (OriginMapPanel.js, react-leaflet — MapaMundial.js existe pero no está
// enrutado en ningún sitio todavía, no es alcanzable), Embla
// (NativeSwipeTabs) se quedaba con el gesto antes que Leaflet — en vez de
// mover/hacer zoom al mapa, cambiaba de pestaña. Mismo criterio que
// hasHorizontalScrollAncestor: subir por los ancestros buscando el
// contenedor de Leaflet (.leaflet-container, la clase que la librería le
// pone a su div raíz) o cualquier elemento marcado a mano con
// data-no-swipe (vía de escape genérica para otros widgets con gesto
// propio que puedan aparecer más adelante, sin tener que tocar este
// archivo cada vez).
export function hasNoSwipeAncestor(el) {
  let node = el;
  while (node && node !== document.body) {
    if (node.classList?.contains("leaflet-container") || node.dataset?.noSwipe !== undefined) return true;
    node = node.parentElement;
  }
  return false;
}

export function shouldIgnoreSwipeTarget(el) {
  return isFormControl(el) || hasHorizontalScrollAncestor(el) || hasNoSwipeAncestor(el);
}
