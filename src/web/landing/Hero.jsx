import { useEffect, useRef } from "react";
import gsap from "gsap";
import HeroQr from "./HeroQr";
import heroLogo from "./logo-hero.png";
import { DOWNLOAD_URL, DOWNLOAD_LABEL } from "./downloadTarget";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

const TITLE_LINES = ["Tu cuaderno de cervezas,", "pero con retos."];

// Hero — primera pantalla de la portada. Dos columnas en escritorio:
// izquierda el texto (titular sobrio, máx. 2 líneas, subtítulo, CTA y
// una tarjeta de QR compacta alineada con el titular); derecha el logo
// grande, centrado verticalmente — la protagonista visual (antes había
// una chapa 3D con three.js; ver landing.css .landing-hero__logo para
// el halo dorado y la animación de flotación, que respeta
// prefers-reduced-motion).
// En móvil se apila: logo, titular, botón, QR (ver orden con
// flex "order" en landing.css, no cambia el DOM).
const Hero = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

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
        <div className="landing-hero__text-col">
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

          <HeroQr className="hero-qr--card" />
        </div>

        <div className="landing-hero__chapa-col">
          <div className="landing-hero__chapa-wrap" data-reveal>
            <img src={heroLogo} alt="RiBeers" className="landing-hero__logo" />
          </div>
        </div>
      </div>

      <div className="landing-hero__scrolldown" aria-hidden="true" />
    </section>
  );
};

export default Hero;
