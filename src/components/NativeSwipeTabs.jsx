import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { Capacitor } from "@capacitor/core";
import { shouldIgnoreSwipeTarget } from "../utils/touchGestureGuards";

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
const NativeSwipeTabs = ({ tabKey, tabOrder, onSwipe, renderTab }) => {
  const isNative = Capacitor.isNativePlatform();
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    startIndex: Math.max(0, tabOrder.indexOf(tabKey)),
    watchDrag: (_api, evt) => !shouldIgnoreSwipeTarget(evt.target),
  });
  const [extraKey, setExtraKey] = useState(null);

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
    const onPointerDown = () => { draggingRef.current = true; };
    const onPointerUp = () => { draggingRef.current = false; };
    const updateExtra = () => {
      if (!draggingRef.current) return;
      const selected = emblaApi.selectedScrollSnap();
      const inView = emblaApi.slidesInView();
      const extraIndex = inView.find((i) => i !== selected);
      const { tabOrder } = latestRef.current;
      setExtraKey(extraIndex != null ? tabOrder[extraIndex] ?? null : null);
    };
    emblaApi.on("pointerDown", onPointerDown);
    emblaApi.on("pointerUp", onPointerUp);
    emblaApi.on("slidesInView", updateExtra);
    return () => {
      emblaApi.off("pointerDown", onPointerDown);
      emblaApi.off("pointerUp", onPointerUp);
      emblaApi.off("slidesInView", updateExtra);
    };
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
          <div key={key} style={{ flex: "0 0 100%", minWidth: 0 }}>
            {(key === tabKey || key === extraKey) && renderTab(key)}
          </div>
        ))}
      </div>
    </div>
  );
};

export default NativeSwipeTabs;
