import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import GlassIcon from "../GlassIcon";
import { rarezaColor, rarezaLabel } from "../rareza";
import { bgWordStyle } from "../bgWordStyle";

gsap.registerPlugin(ScrollTrigger);

const DEMO_BEER = { name: "Trigo Dorado Clásico", meta: "Witbier · Bélgica · 5%", rareza: "comun" };
const CONFETTI = ["🍺", "✨", "🎉", "🍻", "🥳"];
const XP_PER_LEVEL = 100;
const START_LEVEL = 4;
const START_XP = 74;
const XP_GAIN = 38;

const DemoSection = () => {
  const rootRef = useRef(null);
  const cardRef = useRef(null);
  const xpFillRef = useRef(null);
  const xpPopRef = useRef(null);
  const levelNumRef = useRef(null);
  const flashRef = useRef(null);
  const confettiRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [registered, setRegistered] = useState(false);
  const [playing, setPlaying] = useState(false);
  const xpState = useRef({ level: START_LEVEL, xp: START_XP });

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.set(".demo-reveal", { opacity: 0, y: 24 });
      ScrollTrigger.batch(".demo-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.1, ease: "power2.out" }),
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  const handleRegister = () => {
    if (playing || registered) return;
    setPlaying(true);
    setRegistered(true);

    const before = xpState.current;
    let xp = before.xp + XP_GAIN;
    let level = before.level;
    let leveledUp = false;
    if (xp >= XP_PER_LEVEL) {
      xp -= XP_PER_LEVEL;
      level += 1;
      leveledUp = true;
    }
    xpState.current = { level, xp };

    if (reducedMotion) {
      if (xpFillRef.current) xpFillRef.current.style.width = `${xp}%`;
      if (levelNumRef.current) levelNumRef.current.textContent = level;
      setPlaying(false);
      return;
    }

    const tl = gsap.timeline({ onComplete: () => setPlaying(false) });
    tl.to(cardRef.current, { scale: 1.03, duration: 0.15, ease: "power2.out" })
      .to(cardRef.current, { scale: 1, duration: 0.25, ease: "elastic.out(1, 0.5)" })
      .fromTo(
        xpPopRef.current,
        { opacity: 0, y: 0, scale: 0.6 },
        { opacity: 1, y: -30, scale: 1.1, duration: 0.5, ease: "back.out(2)" },
        "<"
      )
      .to(xpPopRef.current, { opacity: 0, y: -50, duration: 0.5, ease: "power1.in" }, "+=0.35");

    if (leveledUp) {
      // Primero se ve la barra llegar a 100, luego el destello de subida
      // y el número de nivel cambia, y la barra vuelve a 0 para mostrar
      // el resto de la XP ganada en el nivel nuevo.
      tl.to(xpFillRef.current, { width: "100%", duration: 0.5, ease: "power2.out" }, 0.1)
        .to(flashRef.current, { opacity: 1, duration: 0.15 })
        .to(levelNumRef.current, { scale: 1.4, duration: 0.2, ease: "back.out(3)" }, "<")
        .call(() => { if (levelNumRef.current) levelNumRef.current.textContent = level; })
        .set(xpFillRef.current, { width: "0%" })
        .to(levelNumRef.current, { scale: 1, duration: 0.25, ease: "power2.out" })
        .to(flashRef.current, { opacity: 0, duration: 0.4 }, "<")
        .to(xpFillRef.current, { width: `${xp}%`, duration: 0.5, ease: "power2.out" });
    } else {
      tl.to(xpFillRef.current, { width: `${xp}%`, duration: 0.6, ease: "power2.out" }, 0.1);
    }

    const bits = confettiRef.current?.children || [];
    gsap.set(bits, { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 });
    Array.from(bits).forEach((bit, i) => {
      const angle = (i / bits.length) * Math.PI * 2;
      gsap.to(bit, {
        x: Math.cos(angle) * 90,
        y: Math.sin(angle) * 90 - 30,
        opacity: 0,
        rotate: 180,
        duration: 1,
        ease: "power2.out",
        delay: 0.05 * i,
      });
    });
  };

  const revealClass = reducedMotion ? "" : "demo-reveal";
  const displayRating = hoverRating || rating;

  return (
    <section className="feature-section feature-section--demo" ref={rootRef}>
      <span className="barra-bgword" style={bgWordStyle("PRUÉBALO")} aria-hidden="true">PRUÉBALO</span>

      <div className="demo-intro">
        <p className={`feature-section__eyebrow ${revealClass}`} style={{ textAlign: "center" }}>
          Demo
        </p>
        <h2 className={`feature-section__title ${revealClass}`} style={{ textAlign: "center", margin: "0 auto 8px" }}>
          Así de fácil es registrar una ronda
        </h2>
        <p className={`feature-section__desc ${revealClass}`} style={{ textAlign: "center", margin: "0 auto" }}>
          Nada de formularios eternos. Puntúala, regístrala, sube de nivel — pruébalo aquí mismo.
        </p>
      </div>

      <div className={`demo-card-wrap ${revealClass}`}>
        <div className="demo-card demo-card--big" ref={cardRef}>
          <div className="demo-confetti" ref={confettiRef} aria-hidden="true">
            {CONFETTI.map((e, i) => <span key={i}>{e}</span>)}
          </div>

          <GlassIcon color={rarezaColor(DEMO_BEER.rareza)} glow={registered} className="demo-card__glass" />
          <strong className="demo-card__name">{DEMO_BEER.name}</strong>
          <span className="demo-card__meta">{DEMO_BEER.meta}</span>
          <span className="demo-card__rareza" style={{ color: rarezaColor(DEMO_BEER.rareza) }}>
            {rarezaLabel(DEMO_BEER.rareza)}
          </span>

          <div className="demo-stars" role="group" aria-label="Puntuar esta cerveza">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                type="button"
                key={n}
                className={`demo-star${n <= displayRating ? " demo-star--on" : ""}`}
                onClick={() => setRating(n)}
                onMouseEnter={() => setHoverRating(n)}
                onMouseLeave={() => setHoverRating(0)}
                aria-label={`${n} estrellas`}
              >
                ★
              </button>
            ))}
          </div>

          <div className="demo-level-row">
            <span className="level-badge-wrap">
              <span className="level-flash" ref={flashRef} />
              <span className="level-badge demo-level-badge">
                Nivel <span ref={levelNumRef}>{START_LEVEL}</span>
              </span>
            </span>
          </div>
          <div className="xp-bar demo-xp-bar">
            <div className="xp-bar__fill" ref={xpFillRef} style={{ width: `${START_XP}%` }} />
          </div>

          <div className="demo-card__action">
            <span className="demo-xp-pop" ref={xpPopRef}>+{XP_GAIN} XP</span>
            <button
              type="button"
              className={`demo-register-btn${registered ? " demo-register-btn--done" : ""}`}
              onClick={handleRegister}
              disabled={registered}
            >
              {registered ? "✓ ¡Registrada!" : "Registrar ronda"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DemoSection;
