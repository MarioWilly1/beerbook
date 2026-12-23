import { useRef, useState, useCallback, useEffect, useId } from "react";
import ReactDOM from "react-dom";
import { gsap } from "gsap";
import { Capacitor } from "@capacitor/core";

// Fase C de "sensación de app nativa" — pull-to-refresh temático (jarra
// llenándose) en vez del spinner genérico. Exclusivo de la app nativa: en
// web no engancha ningún listener de touch, `children` se renderiza tal
// cual, sin wrapper ni comportamiento nuevo.
//
// Busca el ancestro con scroll (el <main> de NativeShell.js) recorriendo el
// DOM en vez de recibir un ref por prop — así el mismo componente sirve
// para Dashboard.js y Feed.js sin que cada uno tenga que conocer el shell
// que lo contiene.
const PULL_THRESHOLD = 70;
const MAX_PULL = 100;
// Umbral de decisión de eje (ver handleTouchMove) — mismo espíritu que el
// AXIS_LOCK_PX de NativeSwipeTabs.jsx, pero no puede ser el MISMO valor
// compartido: este componente no tiene acceso a Embla, decide con su
// propio dx/dy.
const AXIS_DECIDE_PX = 8;

// FALLO: el indicador vivía DENTRO del árbol de cada pantalla, con
// `top: -42` relativo a SU PROPIO wrapper — cuya posición en pantalla
// dependía de cuánto contenido (título, buscador...) hubiera ANTES de él
// en esa pantalla concreta. Resultado: la jarra aparecía en un sitio
// distinto en cada pestaña (bien en La Barra, que no tiene nada antes;
// muy abajo en Bitácora; recortada en Perfil; invisible en Taberna).
// Arreglo: portal a <body> con position:fixed, anclado al borde superior
// REAL de <main> (medido con getBoundingClientRect, no al flujo del
// documento) — el mismo punto en pantalla sea cual sea la pestaña.
const INDICATOR_INSET = 10; // separación fija bajo el borde superior de <main>

function findScrollParent(el) {
  let node = el?.parentElement;
  while (node && node !== document.body) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
    node = node.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

// Rubber-band real (misma fórmula que UIScrollView de iOS) en vez de un
// multiplicador lineal plano: se vuelve progresivamente más resistente
// cuanto más se tira, en vez de ceder siempre la misma proporción — así se
// siente elástico/orgánico en vez de "mecánico". Se acerca asintóticamente
// a MAX_PULL sin necesitar un Math.min aparte.
function rubberBand(delta) {
  return MAX_PULL * (1 - 1 / (delta / MAX_PULL + 1));
}

const NativePullToRefresh = ({ onRefresh, children }) => {
  const isNative = Capacitor.isNativePlatform();
  // G2 — FALLO: NativeSwipeTabs.jsx mantiene montadas las 4 pestañas
  // principales a la vez (nunca se desmontan, ver su comentario sobre
  // `mounted`) — así que hay hasta 4 instancias de este componente vivas
  // al mismo tiempo, cada una con su PROPIO indicador portado a
  // document.body, las 4 ancladas al MISMO punto de pantalla (el borde de
  // <main>) con el MISMO z-index. Dos problemas reales, no uno: (1) un
  // único <clipPath id="ptr-mug-clip"> repetido 4 veces es HTML inválido;
  // (2) con z-index igual, la que quede ARRIBA en el DOM (según el orden
  // de montaje de NativeSwipeTabs, no según cuál estés arrastrando) tapa
  // visualmente a las demás — confirmado en el dispositivo: Barra (la
  // primera montada) se veía siempre llena, Bitácora/Taberna/Perfil
  // (montadas después) nunca mostraban relleno aunque el contenido sí se
  // desplazaba (su propio gsap.set sí corría, solo quedaba tapado).
  // Arreglo: id único por instancia + z-index que solo sube por encima
  // del resto MIENTRAS esta instancia concreta está arrastrándose.
  const clipId = useId();
  const [dragging, setDragging] = useState(false);
  const contentRef    = useRef(null);
  const indicatorRef  = useRef(null);
  const fillRef       = useRef(null);
  const scrollParentRef = useRef(null);
  const indicatorRectRef = useRef(null); // {top,left,width} de <main>, medido una vez por gesto
  const startYRef     = useRef(0);
  const startXRef     = useRef(0);
  // null = todavía sin decidir (menos de AXIS_DECIDE_PX de movimiento
  // acumulado); "y"/"x" = eje ya decidido para el resto de este gesto.
  const axisRef        = useRef(null);
  const pullDistRef    = useRef(0);
  const pullingRef     = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  // El overlay vive en <body> (portal) — necesita re-render para montarse,
  // da igual que sea nativo o no (si no es nativo, el componente ya
  // retorna antes de usar esto).
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (refreshing) {
      gsap.to(fillRef.current, {
        y: -2, duration: 0.4, ease: "sine.inOut", yoyo: true, repeat: -1,
      });
    } else {
      gsap.killTweensOf(fillRef.current);
    }
  }, [refreshing]);

  const settle = useCallback((toZero) => {
    gsap.to(contentRef.current, { y: 0, duration: 0.4, ease: "elastic.out(1, 0.65)" });
    gsap.to(indicatorRef.current, { opacity: toZero ? 0 : 1, duration: 0.2 });
    if (toZero) gsap.to(fillRef.current, { scaleY: 0, duration: 0.25, delay: 0.05 });
  }, []);

  const handleTouchStart = useCallback((e) => {
    if (!isNative || refreshing) return;
    scrollParentRef.current = findScrollParent(contentRef.current);
    if (scrollParentRef.current.scrollTop > 0) { pullingRef.current = false; return; }
    // Medido una vez al bajar el dedo — <main> no se mueve durante el
    // gesto, no hace falta remedir en cada touchmove.
    const rect = scrollParentRef.current.getBoundingClientRect();
    indicatorRectRef.current = { top: rect.top + INDICATOR_INSET, left: rect.left, width: rect.width };
    if (indicatorRef.current) {
      indicatorRef.current.style.top = `${indicatorRectRef.current.top}px`;
      indicatorRef.current.style.left = `${indicatorRectRef.current.left}px`;
      indicatorRef.current.style.width = `${indicatorRectRef.current.width}px`;
    }
    startYRef.current = e.touches[0].clientY;
    startXRef.current = e.touches[0].clientX;
    axisRef.current = null;
    pullingRef.current = true;
  }, [isNative, refreshing]);

  // FALLO (A2, "bloqueo de eje como Instagram"): este listener es
  // independiente del carrusel de pestañas (NativeSwipeTabs/Embla) — antes
  // reaccionaba a cualquier componente vertical del gesto, así que un
  // arrastre diagonal para cambiar de pestaña también empezaba a tirar de
  // la jarra al mismo tiempo. Embla ya decide SU propio eje mirando qué
  // delta acumulado es mayor, horizontal o vertical (diffScroll>diffCross
  // en su DragHandler) — acá se espeja el mismo criterio: hasta que el
  // movimiento acumulado no supera AXIS_DECIDE_PX no se decide nada (ni se
  // tira, ni se deja pasar el preventDefault), y una vez decidido horizontal
  // este gesto queda inhabilitado del todo para el resto del toque — nunca
  // las dos cosas moviéndose a la vez.
  const handleTouchMove = useCallback((e) => {
    if (!pullingRef.current) return;
    const dy = e.touches[0].clientY - startYRef.current;
    const dx = e.touches[0].clientX - startXRef.current;

    if (axisRef.current === null) {
      if (Math.abs(dx) < AXIS_DECIDE_PX && Math.abs(dy) < AXIS_DECIDE_PX) return;
      axisRef.current = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
      if (axisRef.current === "x") { pullingRef.current = false; return; }
    }

    const delta = dy;
    if (delta <= 0 || scrollParentRef.current.scrollTop > 0) {
      pullingRef.current = false;
      setDragging(false);
      return;
    }

    e.preventDefault();
    // Esta instancia (y solo esta) pasa por encima de las otras 3
    // mientras dure el arrastre — ver comentario grande arriba de
    // `clipId`/`dragging`.
    setDragging(true);
    const pull = rubberBand(delta);
    pullDistRef.current = pull;
    const progress = Math.min(pull / PULL_THRESHOLD, 1);

    gsap.set(contentRef.current, { y: pull });
    gsap.set(indicatorRef.current, { opacity: progress });
    gsap.set(fillRef.current, { scaleY: progress, transformOrigin: "bottom" });
  }, []);

  const handleTouchEnd = useCallback(async () => {
    if (!pullingRef.current) { setDragging(false); return; }
    pullingRef.current = false;

    if (pullDistRef.current >= PULL_THRESHOLD) {
      gsap.to(contentRef.current, { y: 40, duration: 0.2, ease: "power2.out" });
      setRefreshing(true);
      try {
        await onRefresh?.();
      } finally {
        setRefreshing(false);
        settle(true);
      }
    } else {
      settle(true);
    }
    pullDistRef.current = 0;
    setDragging(false);
  }, [onRefresh, settle]);

  if (!isNative) return children;

  const indicator = (
    <div ref={indicatorRef} style={{ ...indicatorStyle, zIndex: dragging ? 999999 : 500 }}>
      <svg width="26" height="26" viewBox="0 0 24 24">
        <defs>
          <clipPath id={clipId}>
            <path d="M5 4h11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4z" />
          </clipPath>
        </defs>
        <path d="M5 4h11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4z" fill="none" stroke="#d4af37" strokeWidth="1.5" />
        <path d="M16 7.5h1.5A2.5 2.5 0 0 1 20 10v2a2.5 2.5 0 0 1-2.5 2.5H16" fill="none" stroke="#d4af37" strokeWidth="1.5" />
        <g ref={fillRef} style={{ transform: "scaleY(0)", transformOrigin: "bottom" }} clipPath={`url(#${clipId})`}>
          <rect x="5" y="4" width="11" height="16" fill="#e8a33d" />
        </g>
      </svg>
    </div>
  );

  return (
    <div style={{ position: "relative" }}>
      {mounted && ReactDOM.createPortal(indicator, document.body)}

      <div
        ref={contentRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
};

const indicatorStyle = {
  position: "fixed",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  opacity: 0,
  pointerEvents: "none",
  zIndex: 500,
};

export default NativePullToRefresh;
