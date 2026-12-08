import { useEffect, useRef, lazy, Suspense } from "react";
import gsap from "gsap";
import ChapaStatic from "./ChapaStatic";
import { useIsMobile } from "../../hooks/useIsMobile";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

// three.js (≈600KB) solo se pide cuando hace falta: móvil y reduced-motion
// nunca lo descargan (se quedan con ChapaStatic, puro CSS); en desktop se
// carga como chunk aparte, en paralelo, sin bloquear el bundle inicial.
const ChapaScene = lazy(() => import("./ChapaScene"));

const TITLE_LINES = ["Tu cuaderno de cervezas,", "pero con retos."];

// Hero — primera pantalla de la portada. Titular enorme + chapa dorada en
// 3D que reacciona al scroll (ver ChapaCanvas) + CTA a Instagram (la
// descarga real se añade cuando exista en la tienda).
const Hero = ({ scrollProgressRef }) => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const isMobile = useIsMobile(640);
  // Móvil Y motion reducido piden lo mismo: nada de WebGL, solo el sello
  // dorado estático en CSS (más barato, misma identidad visual).
  const showStaticChapa = reducedMotion || isMobile;

  useEffect(() => {
    if (!rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        delay: reducedMotion ? 0 : 0.15,
      });
      if (reducedMotion) {
        // Gate de accesibilidad: aparece directo, sin desplazamiento ni fade.
        gsap.set(".landing-hero [data-reveal]", { opacity: 1, y: 0 });
        return;
      }
      tl.from(".landing-hero__eyebrow", { opacity: 0, y: 14, duration: 0.5 })
        .from(".landing-hero__title-line span", { yPercent: 115, duration: 0.85, stagger: 0.1 }, "-=0.2")
        .from(".landing-hero__subtitle", { opacity: 0, y: 16, duration: 0.6 }, "-=0.35")
        .from(".landing-hero__cta", { opacity: 0, y: 16, duration: 0.5 }, "-=0.3")
        .from(".landing-hero__scrolldown", { opacity: 0, duration: 0.5 }, "-=0.2");
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section className="landing-hero" ref={rootRef}>
      <p className="landing-hero__eyebrow" data-reveal>Chapa y Espuma</p>

      {/* La chapa se dibuja POR ENCIMA del titular a propósito (ver
          landing.css): el titular "pasa por detrás", como si la chapa
          estuviera sellada sobre el texto. Se superpone justo en el hueco
          entre las dos líneas para no tapar ninguna por completo. */}
      <div className="landing-hero__stage">
        <h1 className="landing-hero__title">
          {TITLE_LINES.map((line) => (
            <span className="landing-hero__title-line" key={line}>
              <span data-reveal>{line}</span>
            </span>
          ))}
        </h1>
        <div className="landing-hero__chapa-wrap">
          {showStaticChapa ? (
            <ChapaStatic />
          ) : (
            <Suspense fallback={<ChapaStatic />}>
              <ChapaScene scrollProgressRef={scrollProgressRef} />
            </Suspense>
          )}
        </div>
      </div>

      <div className="landing-hero__content">
        <p className="landing-hero__subtitle" data-reveal>
          Cada cerveza suma puntos. Cada chapa cuenta una historia. Cada reto, una ronda más.
        </p>
        <a
          className="landing-hero__cta"
          data-reveal
          href="https://www.instagram.com/chapa_y_espuma"
          target="_blank"
          rel="noopener noreferrer"
        >
          Síguenos en @chapa_y_espuma
        </a>
      </div>

      <div className="landing-hero__scrolldown" aria-hidden="true" />
    </section>
  );
};

export default Hero;
