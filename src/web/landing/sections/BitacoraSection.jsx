import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import PhoneFrame from "../PhoneFrame";
import PhoneNav from "../PhoneNav";
import GlassIcon from "../GlassIcon";
import { RAREZA_SCALE, rarezaColor } from "../rareza";
import { bgWordStyle } from "../bgWordStyle";
import logoMark from "../logo-mark.png";

gsap.registerPlugin(ScrollTrigger);

// Entradas de cuaderno inventadas — ninguna cerveza, usuario ni foto real.
const NOTEBOOK_ENTRIES = [
  {
    name: "Tormenta Imperial IPA",
    meta: "Double IPA · España · 8.4%",
    note: "Amarga de verdad, con las tapas de anoche quedó genial.",
    rating: "★★★★☆",
    rareza: "rara",
    verified: true,
  },
  {
    name: "Trigo Dorado Clásico",
    meta: "Witbier · Bélgica · 5%",
    note: "Ligera, para empezar la noche. Repetible.",
    rating: "★★★☆☆",
    rareza: "comun",
    verified: false,
  },
];

// Pokédex de la Colección: 16 huecos. Una parte ya está conseguida desde
// el principio (da contexto), otra se "revela" al entrar en pantalla
// (silueta → icono a color, ver ScrollTrigger más abajo) y el resto se
// queda bloqueada a propósito — un Pokédex real nunca está completo.
const COLLECTION_SLOTS = Array.from({ length: 16 }).map((_, i) => {
  const rareza = RAREZA_SCALE[i % RAREZA_SCALE.length].id;
  if (i % 4 === 0) return { id: i, rareza, state: "owned" };
  if (i % 4 === 3) return { id: i, rareza, state: "locked" };
  return { id: i, rareza, state: "reveal" };
});

const BitacoraSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.set(".bitacora-reveal", { opacity: 0, y: 24 });
      gsap.set(".collection-slot--reveal .collection-slot__lock", { opacity: 1, scale: 1 });
      gsap.set(".collection-slot--reveal .collection-slot__icon", { opacity: 0, scale: 0.5 });

      ScrollTrigger.batch(".bitacora-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "power2.out" }),
      });

      ScrollTrigger.create({
        trigger: ".collection-grid",
        start: "top 80%",
        onEnter: () => {
          const slots = gsap.utils.toArray(".collection-slot--reveal");
          const tl = gsap.timeline();
          slots.forEach((slot, i) => {
            tl.to(slot.querySelector(".collection-slot__lock"), {
              opacity: 0, scale: 0.6, duration: 0.4, ease: "power1.in",
            }, i * 0.08)
              .to(slot.querySelector(".collection-slot__icon"), {
                opacity: 1, scale: 1, duration: 0.5, ease: "back.out(2)",
              }, i * 0.08 + 0.05);
          });
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "bitacora-reveal";

  return (
    <section className="feature-section feature-section--bitacora" ref={rootRef}>
      <span className="barra-bgword" style={bgWordStyle("COLECCIÓN")} aria-hidden="true">COLECCIÓN</span>

      <div className="bitacora-layout">
        <div className="bitacora-layout__phone">
          <PhoneFrame>
            <div className="phone-screen__header">
              <img src={logoMark} alt="" className="phone-screen__header-mark" aria-hidden="true" /> RiBeers
            </div>
            <div className="mock-tabs mock-tabs--notebook">
              <span className="mock-tab mock-tab--active">Cuaderno</span>
              <span className="mock-tab">Colección</span>
            </div>
            <div className="notebook-page">
              <div className="notebook-spiral" aria-hidden="true">
                {Array.from({ length: 9 }).map((_, i) => <span key={i} />)}
              </div>
              <div className="notebook-sheet">
                {NOTEBOOK_ENTRIES.map((entry) => (
                  <div className="notebook-entry" key={entry.name}>
                    <div className="notebook-entry__head">
                      <GlassIcon color={rarezaColor(entry.rareza)} />
                      <div>
                        <strong>{entry.name}</strong>
                        <span>{entry.meta}</span>
                      </div>
                      {entry.verified && <span className="notebook-stamp">Verificada</span>}
                    </div>
                    <p className="notebook-note">"{entry.note}"</p>
                    <div className="notebook-entry__rating" aria-hidden="true">{entry.rating}</div>
                  </div>
                ))}
              </div>
            </div>
            <PhoneNav active="bitacora" />
          </PhoneFrame>
        </div>

        <div className="bitacora-layout__text">
          <p className={`feature-section__eyebrow ${revealClass}`}>La Bitácora</p>
          <h2 className={`feature-section__title ${revealClass}`}>
            Tu cuaderno, página a página
          </h2>
          <p className={`feature-section__desc ${revealClass}`}>
            Cada cerveza se anota con tu nota, tu puntuación y, si subes una foto,
            su sello de <strong>verificada</strong>. Y la Colección las ordena como
            un Pokédex: lo que ya tienes, a color — lo que te falta, en silueta.
          </p>

          <div className="collection-grid">
            {COLLECTION_SLOTS.map((slot) => (
              <div
                className={`collection-slot collection-slot--${slot.state}`}
                key={slot.id}
                style={{ "--slot-color": rarezaColor(slot.rareza) }}
              >
                <GlassIcon color={rarezaColor(slot.rareza)} className="collection-slot__icon" />
                {slot.state !== "owned" && (
                  <div className="collection-slot__lock">
                    <span>?</span>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className={`rareza-scale__hint ${revealClass}`}>
            9/16 descubiertas. Sigue catando para completar la colección.
          </p>
        </div>
      </div>
    </section>
  );
};

export default BitacoraSection;
