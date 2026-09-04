import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { Capacitor } from "@capacitor/core";
import { shouldIgnoreSwipeTarget } from "../utils/touchGestureGuards";

// Swipe REALMENTE interactivo — sigue el dedo en tiempo real durante el
// arrastre, como un pager nativo (TikTok, un ViewPager de Android). Al
// soltar: si se cruzó el umbral (distancia O velocidad), termina de
// deslizar sola hacia el lado correspondiente; si no, vuelve a su lugar
// con un rebote elástico. Usado tanto entre las 4 secciones principales
// (NativeShell.js) como en las pestañas internas de cada una
// (Catálogo/Comunidad en LaBarra.js, Feed/Amigos/Chat/Noticias en
// Social.js).
//
// Exclusivo de nativo: en web `renderTab(tabKey)` se muestra directo, sin
// wrapper ni comportamiento nuevo — igual criterio que el resto de la
// "sensación nativa".
//
// PISTA DE 3 SLOTS FIJOS (anterior/actual/siguiente) que NUNCA cambian de
// orden en el DOM, sin importar hacia qué lado se arrastra — el reposo es
// siempre translateX(-width) (el slot del medio). Esto es lo que hace que
// el gesto sea simétrico de verdad: la fórmula de arrastre es la misma
// para los dos lados (solo el signo del clamp cambia), en vez de reordenar
// paneles según la dirección (esa versión anterior dejaba el ancla de
// reposo en un valor distinto para cada lado, causando un salto seco y
// estados desincronizados al soltar a mitad de camino).
//
// Solo se monta la pantalla VECINA hacia donde se está arrastrando (nunca
// las dos a la vez) — importante porque ninguno de los hooks de datos de
// esta app tiene cache: cada mount dispara sus propios fetches. Se guarda
// en `preview` (no se recalcula desde tabOrder/tabKey en cada render) para
// que, en el instante en que el padre confirma el cambio de pestaña
// (onSwipe) y tabKey pasa a ser la vecina, el slot del medio y el slot
// vecino muestren momentáneamente el mismo contenido en vez de que el
// vecino salte a recalcular como si fuera OTRA pestaña distinta.
const COMMIT_DISTANCE_RATIO = 0.35; // % del ancho para confirmar el cambio
const COMMIT_VELOCITY = 0.5; // px/ms — un flick rápido confirma aunque sea corto
const EDGE_DEADZONE = 10; // px antes de decidir si el gesto es horizontal
const EDGE_RUBBER_MAX = 70; // resistencia al arrastrar en el extremo (sin vecino)

function rubberBand(delta, max) {
  const sign = delta < 0 ? -1 : 1;
  return sign * max * (1 - 1 / (Math.abs(delta) / max + 1));
}

const NativeSwipeTabs = ({ tabKey, tabOrder, onSwipe, renderTab }) => {
  const isNative = Capacitor.isNativePlatform();
  const wrapRef = useRef(null);
  const trackRef = useRef(null);
  const setX = useRef(null);
  const gestureRef = useRef(null);
  const [preview, setPreview] = useState(null); // null | { dir: "prev"|"next", key: string }

  // "Última versión" de los props que necesitan los listeners nativos de
  // abajo — esos listeners se agregan UNA sola vez (ver el useEffect con
  // dep [isNative]), así que no pueden cerrar sobre tabKey/tabOrder/onSwipe
  // directos sin quedar desactualizados en el próximo render.
  const propsRef = useRef({ tabKey, tabOrder, onSwipe });
  propsRef.current = { tabKey, tabOrder, onSwipe };

  // Layout effects (no useEffect): corren ANTES del paint, así el reacomodo
  // del ancla (ver más abajo) nunca se llega a ver como un salto.
  useLayoutEffect(() => {
    if (trackRef.current) setX.current = gsap.quickSetter(trackRef.current, "x", "px");
  }, []);

  // Ancla constante del reposo: translateX(-width) muestra siempre el slot
  // del medio (tabKey). Se re-aplica cada vez que tabKey cambia — tanto si
  // cambió por un swipe confirmado (ver handleTouchEnd: el commit anima
  // hasta el slot vecino y recién ahí, con onSwipe, cambia tabKey; este
  // efecto es el que "recentra" la pista al slot del medio ya con el
  // contenido nuevo montado ahí, y limpia el preview) como si cambió por
  // cualquier otra vía (ej. tocar la barra de navegación) — en ese caso
  // preview ya es null y esto solo asegura que la pista está bien
  // centrada bajo la pestaña correcta.
  useLayoutEffect(() => {
    const width = wrapRef.current?.clientWidth || 0;
    setX.current?.(-width);
    setPreview(null);
  }, [tabKey]);

  useEffect(() => {
    if (!isNative) return;
    const onResize = () => {
      if (gestureRef.current) return; // no reacomodar en medio de un gesto activo
      const width = wrapRef.current?.clientWidth || 0;
      setX.current?.(-width);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [isNative]);

  // Listeners nativos, NO las props onTouchStart/Move/End de React — React
  // registra `touchmove` como passive por default (ver
  // node_modules/react-dom: passiveBrowserEventsSupported), así que el
  // e.preventDefault() de más abajo no hacía nada (confirmado con el
  // warning "Unable to preventDefault inside passive event listener
  // invocation" en consola): el WebView seguía procesando el gesto como un
  // scroll nativo en paralelo a nuestro drag, compitiendo por el hilo
  // principal — esa es una de las causas de la falta de fluidez reportada.
  // Con { passive: false } en touchmove el preventDefault se aplica de
  // verdad. De paso evita el overhead de reconciliación de eventos
  // sintéticos de React en el evento de mayor frecuencia del gesto.
  useEffect(() => {
    if (!isNative) return;
    const wrap = wrapRef.current;
    if (!wrap) return;

    const handleTouchStart = (e) => {
      if (shouldIgnoreSwipeTarget(e.target)) return;
      const touch = e.touches[0];
      gestureRef.current = {
        startX: touch.clientX, startY: touch.clientY,
        lastX: touch.clientX, lastMoveTime: Date.now(), velocity: 0,
        locked: false, direction: null, neighborKey: null,
        width: wrap.clientWidth, dx: 0,
      };
    };

    const handleTouchMove = (e) => {
      const g = gestureRef.current;
      if (!g) return;
      const { tabKey, tabOrder } = propsRef.current;
      const touch = e.touches[0];
      const dx = touch.clientX - g.startX;
      const dy = touch.clientY - g.startY;

      if (!g.locked) {
        if (Math.abs(dx) < EDGE_DEADZONE && Math.abs(dy) < EDGE_DEADZONE) return;
        if (Math.abs(dx) < Math.abs(dy)) { gestureRef.current = null; return; } // era scroll vertical
        g.locked = true;
        const index = tabOrder.indexOf(tabKey);
        g.direction = dx < 0 ? "next" : "prev";
        g.neighborKey = g.direction === "next" ? (tabOrder[index + 1] ?? null) : (tabOrder[index - 1] ?? null);
        // Arranca a medir velocidad recién desde acá (el tramo real de
        // arrastre), no desde el touchstart — si no, una pausa con el dedo
        // quieto justo antes de soltar seguía leyéndose como "flick rápido"
        // usando el desplazamiento de MÁS TEMPRANO en el gesto.
        g.lastX = touch.clientX;
        g.lastMoveTime = Date.now();
        setPreview(g.neighborKey != null ? { dir: g.direction, key: g.neighborKey } : null);
        // sigue de largo (no return): con el ancla constante ya no hace
        // falta "esperar un evento más" para tener una fórmula válida —
        // este mismo movimiento ya puede mover la pista con el dx real.
      }

      e.preventDefault();
      const now = Date.now();
      const dt = Math.max(now - g.lastMoveTime, 1);
      g.velocity = (touch.clientX - g.lastX) / dt; // px/ms, instantánea del último tramo
      g.lastX = touch.clientX;
      g.lastMoveTime = now;
      g.dx = dx;

      // Misma fórmula para los dos lados (espejada): el reposo es siempre
      // -width, y cada dirección clampea el propio rango de [-width, 0] de
      // desplazamiento relativo a ese reposo — sin esto, revertir el dedo a
      // mitad de gesto (sin soltar) se metería en el slot vacío del otro
      // lado en vez de frenar en el reposo.
      let x;
      if (g.neighborKey == null) {
        x = -g.width + rubberBand(dx, EDGE_RUBBER_MAX);
      } else if (g.direction === "next") {
        x = -g.width + Math.max(-g.width, Math.min(0, dx));
      } else {
        x = -g.width + Math.max(0, Math.min(g.width, dx));
      }
      setX.current?.(x);
    };

    const handleTouchEnd = () => {
      const g = gestureRef.current;
      gestureRef.current = null;
      if (!g || !g.locked) { setPreview(null); return; }

      const width = g.width;

      if (g.neighborKey == null) {
        gsap.to(trackRef.current, {
          x: -width, duration: 0.4, ease: "elastic.out(1, 0.6)",
          onComplete: () => setPreview(null),
        });
        return;
      }

      const progress = Math.min(Math.abs(g.dx) / width, 1);
      const fastFlick = g.direction === "next" ? g.velocity < -COMMIT_VELOCITY : g.velocity > COMMIT_VELOCITY;
      const commit = progress > COMMIT_DISTANCE_RATIO || fastFlick;

      if (commit) {
        const target = g.direction === "next" ? -2 * width : 0;
        const neighborKey = g.neighborKey;
        gsap.to(trackRef.current, {
          x: target, duration: 0.28, ease: "power2.out",
          // No limpia `preview` ni recentra la pista acá: eso lo hace el
          // useLayoutEffect de arriba en cuanto tabKey (el prop del padre)
          // realmente pase a ser neighborKey — recién ahí el slot del medio
          // ya tiene montado el contenido nuevo, así que el recentrado no se
          // ve (pasa antes del paint). Si se limpiara `preview` ACÁ, el slot
          // que se estaba mostrando quedaría vacío un instante ANTES de que
          // el slot del medio tenga el contenido nuevo listo.
          onComplete: () => propsRef.current.onSwipe(neighborKey),
        });
      } else {
        gsap.to(trackRef.current, {
          x: -width, duration: 0.4, ease: "elastic.out(1, 0.6)",
          onComplete: () => setPreview(null),
        });
      }
    };

    wrap.addEventListener("touchstart", handleTouchStart, { passive: true });
    wrap.addEventListener("touchmove", handleTouchMove, { passive: false });
    wrap.addEventListener("touchend", handleTouchEnd, { passive: true });
    wrap.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    return () => {
      wrap.removeEventListener("touchstart", handleTouchStart);
      wrap.removeEventListener("touchmove", handleTouchMove);
      wrap.removeEventListener("touchend", handleTouchEnd);
      wrap.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [isNative]);

  if (!isNative) {
    return <>{renderTab(tabKey)}</>;
  }

  const prevSlotKey = preview?.dir === "prev" ? preview.key : null;
  const nextSlotKey = preview?.dir === "next" ? preview.key : null;

  return (
    // minHeight:100% — sin esto, en una pantalla con poco contenido (ej. Mi
    // Cuaderno vacío) este div solo ocupa la altura de su contenido, y el
    // espacio vacío debajo (dentro de <main>, pero fuera de este wrapper)
    // no dispara ningún touch handler de acá: el gesto se pierde en
    // silencio. Con esto el área de arrastre cubre toda la pantalla, como
    // en un pager nativo real.
    <div ref={wrapRef} style={{ overflow: "hidden", minHeight: "100%" }}>
      {/* willChange: promueve la pista a su propia capa de composición
          desde el arranque — sin esto, cada cambio de transform durante el
          drag podía forzar un repintado del hilo principal de un
          contenedor de 3 pantallas de ancho con contenido pesado adentro
          (ej. el Catálogo), en vez de mover una capa ya rasterizada por la
          GPU. */}
      <div ref={trackRef} style={{ display: "flex", alignItems: "flex-start", willChange: "transform" }}>
        <div style={{ flex: "0 0 100%", minWidth: 0 }}>{prevSlotKey != null && renderTab(prevSlotKey)}</div>
        <div style={{ flex: "0 0 100%", minWidth: 0 }}>{renderTab(tabKey)}</div>
        <div style={{ flex: "0 0 100%", minWidth: 0 }}>{nextSlotKey != null && renderTab(nextSlotKey)}</div>
      </div>
    </div>
  );
};

export default NativeSwipeTabs;
