import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import PhoneFrame from "../PhoneFrame";
import PhoneNav from "../PhoneNav";
import { bgWordStyle } from "../bgWordStyle";
import logoMark from "../logo-mark.png";

gsap.registerPlugin(ScrollTrigger);

const BADGES = [
  { tier: "Bronce", color: "#b4752b" },
  { tier: "Plata", color: "#b9c1c9" },
  { tier: "Oro", color: "#d4af37" },
  { tier: "Platino", color: "#8fe3e0" },
];

// Comunidad inventada — mismos nombres que en La Taberna, para que la
// portada se sienta como un sitio con continuidad, no viñetas sueltas.
const RANKING_SLOTS = [
  { name: "LupuloLola", emoji: "👩‍🦰", xp: "4 120 XP" },
  { name: "Tú", emoji: "🙂", xp: "3 860 XP" },
  { name: "Barril_Dani", emoji: "🧔", xp: "3 640 XP" },
  { name: "DonMalta", emoji: "👨‍🦳", xp: "2 990 XP" },
];

const NivelSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const xpFillRef = useRef(null);
  const levelNumRef = useRef(null);
  const xpLabelRef = useRef(null);
  const flashRef = useRef(null);
  const leveledRef = useRef(false);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.set(".nivel-reveal", { opacity: 0, y: 24 });
      gsap.set(".nivel-satellite", { opacity: 0, scale: 0.8, y: 16 });
      gsap.set(".badge-chip", { opacity: 0, scale: 0.5 });

      ScrollTrigger.batch(".nivel-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.1, ease: "power2.out" }),
      });

      ScrollTrigger.create({
        trigger: ".nivel-stage",
        start: "top 80%",
        onEnter: () => {
          gsap.to(".nivel-satellite", { opacity: 1, scale: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "back.out(1.6)" });
          gsap.to(".badge-chip", { opacity: 1, scale: 1, duration: 0.45, stagger: 0.1, delay: 0.3, ease: "back.out(2.2)" });
        },
      });

      // Barra de XP ligada al scroll — se llena a medida que se avanza
      // por la sección; al completarse, sube de nivel con un destello.
      ScrollTrigger.create({
        trigger: ".nivel-stage",
        start: "top 90%",
        end: "+=320",
        scrub: 0.4,
        onUpdate: (self) => {
          const pct = 12 + self.progress * 84;
          // Una vez subido de nivel, esta actualización genérica se para:
          // si no, pisaría en el siguiente frame el texto que pone el
          // propio destello de subida ("0/1200 XP"), ver más abajo.
          if (!leveledRef.current) {
            if (xpFillRef.current) xpFillRef.current.style.width = `${Math.min(pct, 96)}%`;
            if (xpLabelRef.current) xpLabelRef.current.textContent = `${Math.round(pct * 10)}/1000 XP`;
          }
          if (self.progress > 0.96 && !leveledRef.current) {
            leveledRef.current = true;
            const tl = gsap.timeline();
            tl.to(flashRef.current, { opacity: 1, duration: 0.15 })
              .to(levelNumRef.current, { scale: 1.4, duration: 0.2, ease: "back.out(3)" }, "<")
              .call(() => {
                if (levelNumRef.current) levelNumRef.current.textContent = "13";
                if (xpLabelRef.current) xpLabelRef.current.textContent = "0/1200 XP";
              })
              .to(levelNumRef.current, { scale: 1, duration: 0.25, ease: "power2.out" })
              .to(flashRef.current, { opacity: 0, duration: 0.4 }, "<");
          } else if (self.progress <= 0.96 && leveledRef.current) {
            leveledRef.current = false;
            if (levelNumRef.current) levelNumRef.current.textContent = "12";
          }
        },
      });

      // Ranking que se reordena: LupuloLola (fila 1) y Tú (fila 2)
      // intercambian posición visual, los números de puesto se quedan
      // fijos — como cuando te adelantan de verdad.
      ScrollTrigger.create({
        trigger: ".ranking-card",
        start: "top 80%",
        onEnter: () => {
          // OJO: no medir ni animar aquí mismo — a esta hora el satélite
          // todavía está entrando (scale 0.8→1, y 16→0, ver arriba), así
          // que getBoundingClientRect() daría una posición "de tránsito"
          // y el intercambio saldría descuadrado. Se espera a que esa
          // entrada termine del todo antes de medir y animar el cambio.
          gsap.delayedCall(1.05, () => {
            const row1 = document.querySelector(".ranking-row[data-slot='0'] .ranking-row__mover");
            const row2 = document.querySelector(".ranking-row[data-slot='1'] .ranking-row__mover");
            if (!row1 || !row2) return;
            const dy = row2.getBoundingClientRect().top - row1.getBoundingClientRect().top;
            gsap.to(row1, { y: dy, duration: 0.8, ease: "power2.inOut" });
            gsap.to(row2, { y: -dy, duration: 0.8, ease: "power2.inOut" });
          });
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "nivel-reveal";
  const satelliteClass = reducedMotion ? "" : "nivel-satellite";

  return (
    <section className="feature-section feature-section--nivel" ref={rootRef}>
      <span className="barra-bgword" style={bgWordStyle("NIVEL")} aria-hidden="true">NIVEL</span>

      <div className="nivel-intro">
        <p className={`feature-section__eyebrow ${revealClass}`} style={{ textAlign: "center" }}>
          Perfil · Prestigio · Ligas
        </p>
        <h2 className={`feature-section__title ${revealClass}`} style={{ textAlign: "center", margin: "0 auto 8px" }}>
          Sube de nivel, de verdad
        </h2>
        <p className={`feature-section__desc ${revealClass}`} style={{ textAlign: "center", margin: "0 auto" }}>
          Cada cerveza suma XP. Cada nivel, un paso más. Y cuando llegues arriba
          del todo, siempre puedes volver a empezar — con corona.
        </p>
      </div>

      <div className="nivel-stage">
        <div className={`nivel-satellite nivel-satellite--challenge ${satelliteClass}`}>
          <div className="widget-card">
            <p className="widget-card__title">⏳ Reto semanal</p>
            <p className="widget-card__body">Prueba 3 estilos distintos</p>
            <div className="widget-progress"><span style={{ width: "66%" }} /></div>
            <p className="widget-card__foot">2/3 · Quedan 2 días</p>
          </div>
        </div>

        <div className={`nivel-satellite nivel-satellite--badges ${satelliteClass}`}>
          <div className="widget-card">
            <p className="widget-card__title">🏅 El Palmarés</p>
            <div className="badge-row">
              {BADGES.map((b) => (
                <span className="badge-chip" key={b.tier} style={{ "--badge-color": b.color }}>
                  <span className="badge-chip__icon" />
                  {b.tier}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="nivel-phone">
          <PhoneFrame>
            <div className="phone-screen__header">
              <img src={logoMark} alt="" className="phone-screen__header-mark" aria-hidden="true" /> RiBeers
            </div>
            <div className="phone-screen__body phone-screen__body--nivel">
              <div className="profile-avatar-frame">
                <div className="profile-avatar">🙂</div>
              </div>
              <p className="profile-username">ChapaMaster</p>
              <div className="level-badge-wrap">
                <span className="level-flash" ref={flashRef} />
                <span className="level-badge">
                  Nivel <span ref={levelNumRef}>12</span>
                </span>
              </div>
              <div className="xp-bar">
                <div className="xp-bar__fill" ref={xpFillRef} style={{ width: reducedMotion ? "96%" : "12%" }} />
              </div>
              <p className="xp-bar__label" ref={xpLabelRef}>{reducedMotion ? "960/1000 XP" : "120/1000 XP"}</p>

              <div className="profile-stats">
                <div className="profile-stats__item">
                  <strong>246</strong>
                  <span>🍺 probadas</span>
                </div>
                <div className="profile-stats__item">
                  <strong>58.4L</strong>
                  <span>🧊 litros</span>
                </div>
                <div className="profile-stats__item">
                  <strong>12</strong>
                  <span>🔥 racha (días)</span>
                </div>
                <div className="profile-stats__item">
                  <strong>1 240</strong>
                  <span>🪙 chapas</span>
                </div>
              </div>
            </div>
            <PhoneNav active="perfil" />
          </PhoneFrame>
        </div>

        <div className={`nivel-satellite nivel-satellite--prestige ${satelliteClass}`}>
          <div className="widget-card widget-card--prestige">
            <p className="widget-card__title">👑 Prestigio 2</p>
            <p className="widget-card__body">
              Tu nivel vuelve a 1, pero conservas tu XP histórico, tus logros
              e insignias.
            </p>
          </div>
        </div>

        <div className={`nivel-satellite nivel-satellite--ranking ${satelliteClass}`}>
          <div className="widget-card ranking-card">
            <p className="widget-card__title">🏆 Liga 2</p>
            {RANKING_SLOTS.map((user, i) => (
              <div className="ranking-row" data-slot={i} key={`slot-${i}`}>
                <span className="ranking-row__rank">{i + 1}</span>
                <span className="ranking-row__mover">
                  <span className="ranking-row__avatar">{user.emoji}</span>
                  <span className={`ranking-row__name${user.name === "Tú" ? " ranking-row__name--self" : ""}`}>
                    {user.name}
                  </span>
                  <span className="ranking-row__xp">{user.xp}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default NivelSection;
