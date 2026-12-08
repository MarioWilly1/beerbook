import { useEffect, useRef, lazy, Suspense } from "react";
import gsap from "gsap";
import ChapaStatic from "./ChapaStatic";
import HeroQr from "./HeroQr";
import { DOWNLOAD_URL, DOWNLOAD_LABEL } from "./downloadTarget";
import { useIsMobile } from "../../hooks/useIsMobile";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

// three.js (≈600KB) solo se pide cuando hace falta: móvil y reduced-motion
// nunca lo descargan (se quedan con ChapaStatic, puro CSS); en desktop se
// carga como chunk aparte, en paralelo, sin bloquear el bundle inicial.
const ChapaScene = lazy(() => import("./ChapaScene"));

const TITLE_LINES = ["Tu cuaderno de cervezas,", "pero con retos."];

// Hero — primera pantalla de la portada. La chapa es la protagonista
// (grande, animada, gira y reacciona al scroll — ver ChapaScene);
// el titular se queda sobrio y corto (máx. 2 líneas) a propósito, para
// no competir con ella. A un lado, un QR a Instagram (destino fácil de
// cambiar el día que exista la app — ver downloadTarget.js).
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
      tl.from(".landing-hero__chapa-wrap", { opacity: 0, scale: 0.85, duration: 0.7, ease: "back.out(1.4)" })
        .from(".landing-hero__title-line span", { yPercent: 115, duration: 0.7, stagger: 0.1 }, "-=0.4")
        .from(".landing-hero__subtitle", { opacity: 0, y: 16, duration: 0.5 }, "-=0.3")
        .from(".landing-hero__cta", { opacity: 0, y: 16, duration: 0.45 }, "-=0.25")
        .from(".hero-qr", { opacity: 0, y: 16, duration: 0.5 }, "-=0.3")
        .from(".landing-hero__scrolldown", { opacity: 0, duration: 0.5 }, "-=0.2");
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <section className="landing-hero" id="top" ref={rootRef}>
      <div className="landing-hero__main">
        <div className="landing-hero__content-col">
          <div className="landing-hero__chapa-wrap" data-reveal>
            {showStaticChapa ? (
              <ChapaStatic />
            ) : (
              <Suspense fallback={<ChapaStatic />}>
                <ChapaScene scrollProgressRef={scrollProgressRef} />
              </Suspense>
            )}
          </div>

          <h1 className="landing-hero__title">
            {TITLE_LINES.map((line) => (
              <span className="landing-hero__title-line" key={line}>
                <span data-reveal>{line}</span>
              </span>
            ))}
          </h1>
          <p className="landing-hero__subtitle" data-reveal>
            Cada cerveza suma puntos. Cada chapa cuenta una historia.
          </p>
          <a
            className="landing-hero__cta"
            data-reveal
            href={DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            {DOWNLOAD_LABEL}
          </a>
        </div>

        <HeroQr className="landing-hero__qr-col" />
      </div>

      <div className="landing-hero__scrolldown" aria-hidden="true" />
    </section>
  );
};

export default Hero;
