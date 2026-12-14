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
    const index = tabOrder.indexOf(tabKey);
    if (index !== -1 && emblaApi.selectedScrollSnap() !== index) {
      emblaApi.scrollTo(index, true);
    }
    setExtraKey(null);
  }, [emblaApi, tabKey, tabOrder]);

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
    <div ref={emblaRef} style={{ overflow: "hidden", minHeight: "100%" }}>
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
            {(key === tabKey || key === extraKey || mounted.has(key)) && renderTab(key)}
          </div>
        ))}
      </div>
    </div>
  );
};

export default NativeSwipeTabs;
