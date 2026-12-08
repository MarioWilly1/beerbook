import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import { DOWNLOAD_URL, DOWNLOAD_LABEL, NOTE_BELOW_QR } from "../downloadTarget";

gsap.registerPlugin(ScrollTrigger);

// Cierre claro antes del pie — su propio momento, no una coletilla
// dentro de la demo. Tono gamberro, CTA honesto (sin insignias de
// tienda falsas: la app todavía no está publicada).
const ClosingSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.set(".closing-reveal", { opacity: 0, y: 24 });
      ScrollTrigger.batch(".closing-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "power2.out" }),
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "closing-reveal";

  return (
    <section className="landing-closing" ref={rootRef}>
      <h2 className={`landing-closing__title ${revealClass}`}>
        Deja de beber a ciegas.<br />Empieza a presumir.
      </h2>
      <a
        className={`landing-hero__cta ${revealClass}`}
        href={DOWNLOAD_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        {DOWNLOAD_LABEL}
      </a>
      <p className={`landing-closing__note ${revealClass}`}>{NOTE_BELOW_QR}.</p>
    </section>
  );
};

export default ClosingSection;
