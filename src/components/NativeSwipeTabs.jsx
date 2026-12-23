import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { Capacitor } from "@capacitor/core";
import { shouldIgnoreSwipeTarget } from "../utils/touchGestureGuards";
import { logDebug } from "../utils/debugLog";

// INSTRUMENTACIÓN TEMPORAL (logDebug, overlay en pantalla) para medir en
// el dispositivo real los tiempos de la precarga de vecinos — sin Chrome
// remoto disponible. Sacar estos logDebug() una vez que tengamos los
// números; no cambian ninguna lógica, solo miden.

// Swipe REALMENTE interactivo entre pestañas — como un pager nativo
// (TikTok, un ViewPager de Android). Usado tanto entre las 4 secciones
// principales (NativeShell.js) como en las pestañas internas de cada una
// (Catálogo/Comunidad en LaBarra.js, Feed/Amigos/Chat/Noticias en
// Social.js).
//
// Exclusivo de nativo: en web `renderTab(tabKey)` se muestra directo, sin
// wrapper ni comportamiento nuevo — igual criterio que el resto de la
// "sensación nativa".
//
// Migrado de una implementación propia (a mano con gsap) a Embla Carousel
// — después de dos rondas de bugs (asimetría de posicionamiento, y luego
// falta de fluidez por el passive-listener de React) quedó claro que
// convenía apoyarse en una librería probada en producción real en vez de
// seguir re-derivando casos borde de gestos táctiles a mano. Confirmado en
// el código fuente de Embla (no en su doc, que tuvo resúmenes
// contradictorios): usa addEventListener nativo con passive:false en
// touchmove, así que la clase de bug de "preventDefault no hace nada" es
// estructuralmente imposible acá. El evento "settle" es el "el gesto ya
// se resolvió del todo" (commit o rebote) que antes armábamos a mano con
// handleTouchEnd + onComplete de gsap.
//
// Ningún hook de datos de esta app tiene cache — cada mount dispara sus
// propios fetches — así que igual que en la versión anterior, solo se
// monta contenido real para la pestaña actual + la vecina que entra
// parcialmente en vista durante un arrastre activo (`extraKey`, derivado
// de slidesInView()), nunca todas a la vez. Eso es responsabilidad
// nuestra en cualquier librería: ni Embla ni Swiper lo dan gratis, las dos
// asumen que los hijos ya están renderizados y solo mueven el contenedor.
//
// PERO montar el vecino recién en pointerDown tiene un costo real: su
// fetch a Supabase arranca justo cuando el usuario ya está arrastrando el
// dedo, así que durante el gesto se ve el estado de carga de esa pantalla
// (pantalla en negro o contenido incompleto) en vez del contenido ya
// listo — reportado por el usuario, empeora en la primera pestaña que se
// visita y mejora después (conexión/JIT ya "tibios", no porque haya
// cache). `preloaded` monta las DOS vecinas inmediatas en segundo plano
// (invisibles, fuera de pantalla) un rato después de que la pestaña
// actual se estabiliza — así el fetch ya está en curso o resuelto antes
// de que el usuario intente deslizar. El delay (PRELOAD_DELAY_MS) es
// para no competir con el fetch de la propia pestaña actual, que tiene
// prioridad. Esto SÍ suma hasta 2 fetches extra por pantalla visitada,
// siempre — el costo que veníamos evitando — pero acá se decidió
// pagarlo a cambio de que el swipe se sienta instantáneo.
const PRELOAD_DELAY_MS = 500;

// FALLO: todas las pestañas comparten el único scroll de <main>
// (NativeShell.js) — lo que bajas en el Catálogo baja lo mismo al pasar a
// Bitácora. El arreglo "obvio" (darle overflow-y:auto a cada slide, scroll
// propio por pestaña) rompe el drag horizontal de Embla en el dispositivo
// real: apenas una slide tiene su propio scroll vertical, el WebView le da
// el gesto al scroll nativo (fast path del compositor, por debajo de los
// listeners no-pasivos de Embla) incluso para un arrastre puramente
// horizontal — confirmado comparando directo contra el código sin tocar
// (mismo swipe exacto por adb: con una sola slide "scrolleable" ya nunca
// llega pointerDown a Embla, el carril queda a mitad de camino, pantalla
// en negro permanente). Ni touchAction:"pan-y" (ni en la slide ni en la
// raíz del carril) lo arregla.
//
// Por eso la solución es otra: seguir con el único <main> de siempre (cero
// cambios en cómo Embla ve el DOM — mismo árbol exacto que la versión que
// sí funciona) y simular el scroll independiente a mano, guardando y
// restaurando main.scrollTop cada vez que tabKey cambia (por drag o por
// toque en la barra, da igual — los dos pasan por el mismo efecto de
// abajo). Un Map por instancia de NativeSwipeTabs alcanza: cuando esta
// instancia es la externa (las 4 pestañas principales) guarda/restaura por
// ruta; cuando es una anidada (Feed/Amigos/Chat dentro de Taberna) guarda/
// restaura por su propio tab interno. Las dos comparten el mismo <main>
// físico pero nunca pisan la entrada de la otra porque cada una solo actúa
// en SUS propias transiciones — y como la pantalla anidada nunca se
// desmonta entre medio (mismo "mounted" de siempre), el valor que la
// externa guarda al salir ya refleja el sub-tab interno que estaba activo.
function findScrollAncestor(el) {
  let node = el?.parentElement;
  while (node && node !== document.body) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
    node = node.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

// Quita cualquier translateY de compensación que hubiera quedado puesto.
function clearPreviewTransform(slideContentRefs, transformedKeyRef) {
  if (transformedKeyRef.current == null) return;
  const el = slideContentRefs.current.get(transformedKeyRef.current);
  if (el) el.style.transform = "";
  transformedKeyRef.current = null;
}

// unpaddedKeys — claves cuyo contenido NO debe recibir el padding
// horizontal de esta slide (ver el comentario grande más abajo, junto al
// div de cada slide): úsalo cuando esa pantalla anida su propio
// NativeSwipeTabs (ej. Social.js con Feed/Amigos/Chat) y aplica el
// padding ella misma, por dentro, a salvo del anidamiento.
const EMPTY_SET = new Set();
const NativeSwipeTabs = ({ tabKey, tabOrder, onSwipe, renderTab, unpaddedKeys = EMPTY_SET }) => {
  const isNative = Capacitor.isNativePlatform();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    startIndex: Math.max(0, tabOrder.indexOf(tabKey)),
    watchDrag: (_api, evt) => !shouldIgnoreSwipeTarget(evt.target),
  });
  const [extraKey, setExtraKey] = useState(null);
  // Scroll independiente por pestaña (ver el comentario grande más arriba)
  // — Map en vez de estado porque no necesita re-render, solo persistir
  // entre cambios de pestaña.
  const scrollPositionsRef = useRef(new Map());
  const prevTabKeyRef = useRef(tabKey);
  // FALLO (reportado tras implementar el scroll simulado de arriba): la
  // vecina que se previsualiza a mitad de arrastre (`extraKey`) comparte
  // el mismo scrollTop físico que la pestaña actual — así que se ve a SU
  // profundidad de scroll, no a la suya propia, y "salta" de golpe al
  // soltar. Arreglo: mientras es solo una previsualización, un
  // translateY puramente cosmético en el CONTENIDO de esa slide (nunca en
  // el div que Embla mide) compensa la diferencia entre el scrollTop
  // compartido y el que esa pestaña tenía guardado — se ve en su propia
  // posición desde el primer fotograma del arrastre. Al asentar, el mismo
  // efecto que hace el swap real de scrollTop (más abajo) quita este
  // transform en el mismo tick, así que no hay salto visible.
  const slideContentRefs = useRef(new Map());
  const transformedKeyRef = useRef(null);
  // Pestañas ya montadas. Una vez montada, una pestaña NO se desmonta
  // mientras dura la sesión (como TikTok/Instagram): así no hay pantalla
  // en negro ni refetch al volver, y se conserva el scroll.
  const [mounted, setMounted] = useState(() => new Set([tabKey]));
  const index = tabOrder.indexOf(tabKey);

  // DEBUG: refs para medir deltas reales en el dispositivo.
  const settleAtRef = useRef(Date.now());
  const dragStartAtRef = useRef(null);
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  // Calentamiento: tras asentarse la pestaña actual se montan, una a una y
  // escalonadas (vecinas primero), las demás pestañas. Cada una hace sus
  // fetches UNA sola vez por sesión; después quedan montadas y el swipe o
  // el toque en la barra enseñan contenido ya pintado.
  useEffect(() => {
    if (!isNative) return;
    settleAtRef.current = Date.now();
    setMounted((prev) => (prev.has(tabKey) ? prev : new Set(prev).add(tabKey)));
    const pending = tabOrder
      .filter((k) => k !== tabKey)
      .sort((a, b) => Math.abs(tabOrder.indexOf(a) - index) - Math.abs(tabOrder.indexOf(b) - index));
    const timers = pending.map((k, i) =>
      setTimeout(() => {
        setMounted((prev) => (prev.has(k) ? prev : new Set(prev).add(k)));
      }, PRELOAD_DELAY_MS + i * 600)
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNative, tabKey]);

  const rafRef = useRef(null);
  // Embla mide el ancho del carril una sola vez, en el montaje — pero en
  // ese momento <main> (NativeShell.js) puede no tener todavía su
  // scrollbar clásica (o puede perderla después, si el contenido cambia
  // de alto), y el ancho disponible cambia sin que Embla se entere. Eso
  // producía a Bitácora desplazada ~15px respecto al resto de pestañas
  // (el primer tramo del carril quedaba con un ancho de slide cacheado
  // distinto del real). reInit() le pide a Embla que vuelva a medir:
  // una vez tras el primer pintado (cuando <main> ya asentó su layout
  // real), y después cada vez que el contenedor cambia de tamaño —esto
  // cubre tanto un resize/rotación como la propia scrollbar apareciendo
  // o desapareciendo, porque ambas cambian el ancho de contenido de
  // <main> y por lo tanto el de este carril, que ResizeObserver detecta
  // igual sea cual sea la causa.
  //
  // reInit() por sí solo NO reposiciona el carril: recalcula los anchos
  // y la lista de snaps hacia ADELANTE, pero deja el desplazamiento
  // actual tal cual estaba (medido con el ancho viejo) — confirmado en
  // el dispositivo, reInit() solo no bastaba, el desfase seguía ahí
  // idéntico. Por eso cada reInit() va seguido de un scrollTo() al
  // snap actual, sin animación, para que la posición se recalcule
  // también con el ancho nuevo.
  useEffect(() => {
    if (!isNative || !emblaApi) return undefined;
    const resnap = () => {
      emblaApi.reInit();
      emblaApi.scrollTo(emblaApi.selectedScrollSnap(), true);
    };
    const raf1 = requestAnimationFrame(() => {
      const raf2 = requestAnimationFrame(resnap);
      rafRef.current = raf2;
    });
    rafRef.current = raf1;

    const root = emblaApi.rootNode();
    const observer = new ResizeObserver(resnap);
    observer.observe(root);

    return () => {
      cancelAnimationFrame(rafRef.current);
      observer.disconnect();
    };
  }, [isNative, emblaApi]);

  // "Última versión" de los props para los listeners de Embla, que se
  // agregan una sola vez por instancia de emblaApi (no en cada render) —
  // sin esto, cerrarían sobre valores desactualizados.
  const latestRef = useRef({ tabKey, tabOrder, onSwipe });
  latestRef.current = { tabKey, tabOrder, onSwipe };

  // Sincroniza tabKey (prop del padre) -> Embla con un salto instantáneo
  // (sin animación): cubre tanto un cambio externo (ej. tocar la barra de
  // navegación) como nuestro propio commit ya resuelto por Embla más
  // abajo (ahí selectedScrollSnap() ya coincide, así que scrollTo es
  // no-op). También es el punto seguro para limpiar `extraKey`: para
  // cuando tabKey ya es el nuevo valor, ese slide se sigue mostrando por
  // la condición `key === tabKey`, así que limpiar el vecino acá no deja
  // un instante con el slide vacío (mismo tipo de bug que costó resolver
  // en la versión anterior, mismo fix: nunca limpiar el preview antes de
  // que el contenido nuevo ya esté garantizado por otro lado).
  useLayoutEffect(() => {
    if (!emblaApi) return;
    // Scroll independiente por pestaña — guarda dónde quedó la pestaña
    // anterior y restaura (o arranca en 0, primera visita) la nueva, todo
    // sobre el mismo <main> de siempre, antes de que se pinte el frame
    // siguiente (useLayoutEffect, no useEffect) para que no se vea un
    // parpadeo con el scroll viejo todavía puesto.
    if (prevTabKeyRef.current !== tabKey) {
      const scrollEl = findScrollAncestor(emblaApi.rootNode());
      if (scrollEl) {
        scrollPositionsRef.current.set(prevTabKeyRef.current, scrollEl.scrollTop);
        scrollEl.scrollTop = scrollPositionsRef.current.get(tabKey) ?? 0;
      }
      prevTabKeyRef.current = tabKey;
    }
    // El swap de scrollTop de arriba ya deja esta slide en su posición real
    // — el translateY de compensación (ver más abajo) ya no hace falta,
    // en el MISMO tick para que no se note el relevo.
    clearPreviewTransform(slideContentRefs, transformedKeyRef);
    const index = tabOrder.indexOf(tabKey);
    if (index !== -1 && emblaApi.selectedScrollSnap() !== index) {
      emblaApi.scrollTo(index, true);
    }
    setExtraKey(null);
  }, [emblaApi, tabKey, tabOrder]);

  // A5 — FALLO: el carril es un flex row con las 4 (o 3) pestañas lado a
  // lado; un flex row sin alto propio se estira para caber a la MÁS ALTA
  // de sus hijos (todas están montadas a la vez, nunca se desmontan — ver
  // el comentario grande de `mounted` más arriba), así que una pestaña
  // corta hereda el scroll de la más larga y se puede bajar a un hueco
  // vacío. Arreglo: alto explícito en el div exterior (el que Embla mide,
  // overflow:hidden de toda la vida) igual al contenido REAL de la
  // pestaña activa — nunca menos que el alto visible de <main>, para que
  // el área de arrastre siga cubriendo toda la pantalla aunque el
  // contenido sea corto. Las vecinas, al no caber, quedan recortadas por
  // ese mismo overflow:hidden — exactamente "recortadas durante el
  // arrastre" sin tocar el translateY de la vecina ni el drag de Embla
  // (nunca se le da overflow propio a ninguna slide, solo a este wrapper
  // de siempre). Se remide al asentar (tabKey cambia) y cada vez que el
  // contenido de la pestaña activa cambia de alto (ResizeObserver) — NO
  // en cada frame del arrastre, para no generar jank.
  const [rowHeight, setRowHeight] = useState(null);
  useLayoutEffect(() => {
    if (!isNative || !emblaApi) return undefined;
    const contentEl = slideContentRefs.current.get(tabKey);
    const scrollEl = findScrollAncestor(emblaApi.rootNode());
    if (!contentEl || !scrollEl) return undefined;

    const measure = () => {
      const viewport = scrollEl.clientHeight;
      setRowHeight(Math.max(contentEl.scrollHeight, viewport));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(contentEl);
    return () => observer.disconnect();
  }, [isNative, emblaApi, tabKey]);

  // "settle": el gesto terminó de resolverse (commit o rebote). Si cambió
  // el índice seleccionado, avisa al padre (onSwipe) — el efecto de arriba
  // se encarga de limpiar extraKey una vez que tabKey ya sea el nuevo
  // valor. Si NO cambió (rebote a la misma pestaña), tabKey no va a
  // cambiar y ese efecto no se va a volver a disparar, así que hay que
  // limpiar extraKey directo acá.
  useEffect(() => {
    if (!emblaApi) return;
    const onSettle = () => {
      const { tabOrder, tabKey, onSwipe } = latestRef.current;
      const index = emblaApi.selectedScrollSnap();
      const newKey = tabOrder[index];
      const msDesdePointerDown = dragStartAtRef.current != null ? Date.now() - dragStartAtRef.current : null;
      logDebug(`[swipe] settle -> "${newKey}" — ${msDesdePointerDown}ms desde pointerDown`);
      if (newKey != null && newKey !== tabKey) {
        onSwipe(newKey);
      } else {
        setExtraKey(null);
      }
    };
    emblaApi.on("settle", onSettle);
    return () => emblaApi.off("settle", onSettle);
  }, [emblaApi]);

  // slidesInView reacciona a un IntersectionObserver interno de Embla, pero
  // también dispara fuera de un arrastre real del usuario: en el init
  // (antes de que Embla aplique su transform, se ve por un instante el
  // layout crudo con el slide 0 en la posición visible) y con retraso
  // después de un settle (issue #291 de embla-carousel: "slidesInView is
  // one select event behind" — puede llegar un evento tardío reportando
  // membresía vieja, ya con el drag terminado). Sin este gate, esos casos
  // montaban contenido de una pestaña que el usuario nunca arrastró, o
  // dejaban montado el vecino después de que el gesto ya se había resuelto
  // — confirmado con logs durante el desarrollo, no es un caso hipotético.
  const draggingRef = useRef(false);
  useEffect(() => {
    if (!emblaApi) return;
    const onPointerDown = () => {
      draggingRef.current = true;
      dragStartAtRef.current = Date.now();
      const msDesdeSettle = Date.now() - settleAtRef.current;
      logDebug(
        `[swipe] pointerDown a los ${msDesdeSettle}ms desde el settle — ` +
        `montadas=${[...mountedRef.current].join(",")}`
      );
    };
    const onPointerUp = () => {
      draggingRef.current = false;
      const dur = dragStartAtRef.current != null ? Date.now() - dragStartAtRef.current : null;
      logDebug(`[swipe] pointerUp — el gesto duró ${dur}ms (mano en pantalla)`);
    };
    const updateExtra = () => {
      if (!draggingRef.current) return;
      const selected = emblaApi.selectedScrollSnap();
      const inView = emblaApi.slidesInView();
      const extraIndex = inView.find((i) => i !== selected);
      const { tabOrder } = latestRef.current;
      const newExtraKey = extraIndex != null ? tabOrder[extraIndex] ?? null : null;
      const msDesdePointerDown = dragStartAtRef.current != null ? Date.now() - dragStartAtRef.current : null;
      logDebug(`[swipe] slidesInView -> vecino "${newExtraKey}" visible a los ${msDesdePointerDown}ms desde pointerDown`);
      if (newExtraKey) setMounted((prev) => (prev.has(newExtraKey) ? prev : new Set(prev).add(newExtraKey)));
      setExtraKey(newExtraKey);

      // Compensación cosmética (ver comentario grande junto a
      // slideContentRefs): la vecina que se previsualiza comparte el
      // mismo scrollTop físico que la pestaña actual, así que sin esto se
      // ve a la profundidad de scroll de la pestaña actual en vez de la
      // suya propia. Si cambió de vecina a mitad de arrastre (poco común,
      // pero posible en un arrastre largo e indeciso), limpia la anterior
      // antes de aplicar la nueva.
      if (transformedKeyRef.current && transformedKeyRef.current !== newExtraKey) {
        clearPreviewTransform(slideContentRefs, transformedKeyRef);
      }
      if (newExtraKey) {
        const scrollEl = findScrollAncestor(emblaApi.rootNode());
        const contentEl = slideContentRefs.current.get(newExtraKey);
        if (scrollEl && contentEl) {
          const savedScroll = scrollPositionsRef.current.get(newExtraKey) ?? 0;
          const offset = scrollEl.scrollTop - savedScroll;
          contentEl.style.transform = offset !== 0 ? `translateY(${offset}px)` : "";
          transformedKeyRef.current = newExtraKey;
        }
      }
    };
    emblaApi.on("pointerDown", onPointerDown);
    emblaApi.on("pointerUp", onPointerUp);
    emblaApi.on("slidesInView", updateExtra);
    return () => {
      emblaApi.off("pointerDown", onPointerDown);
      emblaApi.off("pointerUp", onPointerUp);
      emblaApi.off("slidesInView", updateExtra);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emblaApi]);

  if (!isNative) {
    return <>{renderTab(tabKey)}</>;
  }

  return (
    // minHeight:100% — sin esto, en una pantalla con poco contenido (ej. Mi
    // Cuaderno vacío) este div solo ocupa la altura de su contenido, y el
    // espacio vacío debajo (dentro de <main>, pero fuera de este wrapper)
    // no dispara el gesto: se pierde en silencio. Con esto el área de
    // arrastre cubre toda la pantalla, como en un pager nativo real.
    <div ref={emblaRef} style={{ overflow: "hidden", height: rowHeight != null ? `${rowHeight}px` : "100%" }}>
      <div style={{ display: "flex", alignItems: "flex-start", willChange: "transform" }}>
        {tabOrder.map((key) => (
          // position:"relative" acá — cuando esta slide contiene OTRO
          // NativeSwipeTabs anidado, el contenedor de ESE Embla interno
          // mide su offsetLeft contra su offsetParent — y sin esto, ese
          // offsetParent termina siendo el CARRIL de este Embla externo
          // (tiene transform, así que "roba" el puesto de offsetParent a
          // cualquier ancestro real más arriba), dando un offsetLeft
          // gigante (cientos de px: el índice de esta slide × su ancho)
          // en vez de relativo a esta slide. Con position:relative acá,
          // el Embla anidado para en ESTA slide al buscar su
          // offsetParent (mismo bug que Bitácora, mismo mecanismo,
          // confirmado con el mismo método de medición).
          //
          // El padding horizontal NO puede ir acá cuando la slide anida
          // otro NativeSwipeTabs: el offsetLeft de un elemento SIEMPRE
          // incluye cualquier padding en su camino hasta el offsetParent
          // — es geometría pura, probado con y sin boxSizing, con el
          // padding en este div o en uno hijo, siempre cuenta igual. Por
          // eso `unpaddedKeys` existe: para esas claves puntuales (ver
          // Social.js, que anida Feed/Amigos/Chat) el padding se aplica
          // DENTRO de cada pantalla hoja, nunca en un ancestro del
          // carrusel anidado.
          <div
            key={key}
            style={
              unpaddedKeys.has(key)
                ? { flex: "0 0 100%", minWidth: 0, position: "relative" }
                : { flex: "0 0 100%", minWidth: 0, position: "relative", padding: "0 16px", boxSizing: "border-box" }
            }
          >
            {/* Wrapper interno solo para el translateY de compensación del
                vecino en previsualización (ver slideContentRefs más
                arriba) — nunca el div de arriba, que es el que Embla mide
                directo. */}
            <div
              ref={(el) => {
                if (el) slideContentRefs.current.set(key, el);
                else slideContentRefs.current.delete(key);
              }}
            >
              {(key === tabKey || key === extraKey || mounted.has(key)) && renderTab(key)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default NativeSwipeTabs;
