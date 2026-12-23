import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import PhoneFrame from "../PhoneFrame";
import PhoneNav from "../PhoneNav";
import GlassIcon from "../GlassIcon";
import { RAREZA_SCALE } from "../rareza";
import { bgWordStyle } from "../bgWordStyle";
import logoMark from "../logo-mark.png";

gsap.registerPlugin(ScrollTrigger);

// Nombre y datos inventados — ninguna cerveza, usuario ni foto real. La
// primera tarjeta reacciona a la rareza que se esté mirando (ver
// `activeId`); el resto llena el móvil para que no se vea vacío — una
// brilla siempre (Legendaria) y otra entra con su propia animación
// (Mítica, con etiqueta "¡Nueva!").
const FEATURED_BEER = { name: "Tormenta Imperial IPA", meta: "Double IPA · España · 8.4%" };
const OTHER_BEERS = [
  { name: "Bruma de Medianoche", meta: "Stout Imperial · Irlanda · 9.1%", rareza: "epica" },
  { name: "Trigo Dorado Clásico", meta: "Witbier · Bélgica · 5%", rareza: "comun" },
  { name: "Saison del Puerto", meta: "Saison · España · 6.2%", rareza: "poco_comun" },
  { name: "Ámbar del Monasterio", meta: "Abadía · Francia · 8%", rareza: "legendaria", glow: true },
  { name: "Edición Fantasma", meta: "Sour · Japón · 7.3%", rareza: "mitica", isNew: true },
];

const BarraSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const [activeId, setActiveId] = useState("rara");

  const active = RAREZA_SCALE.find((r) => r.id === activeId);
  const isMitica = activeId === "mitica";

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.set(".barra-reveal", { opacity: 0, y: 24 });
      gsap.set(".rareza-scale__chip", { opacity: 0, y: 16, scale: 0.85 });
      gsap.set(".escaping-glass", { opacity: 0, scale: 0.6 });
      gsap.set(".barra-bgword", { opacity: 0 });

      ScrollTrigger.batch(".barra-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "power2.out" }),
      });

      ScrollTrigger.create({
        trigger: ".rareza-scale",
        start: "top 85%",
        onEnter: () => {
          gsap.to(".rareza-scale__chip", {
            opacity: 1, y: 0, scale: 1, duration: 0.5, stagger: 0.09, ease: "back.out(1.7)",
          });
          gsap.to(".escaping-glass", {
            opacity: 1, scale: 1, duration: 0.7, stagger: 0.15, ease: "back.out(1.6)",
          });
          gsap.to(".barra-bgword", { opacity: 1, duration: 1.2, ease: "power1.out" });
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "barra-reveal";

  return (
    <section
      className={`feature-section feature-section--barra${isMitica ? " feature-section--mitica" : ""}`}
      ref={rootRef}
      style={{ "--active-color": active.color }}
    >
      <span className="barra-bgword" style={bgWordStyle("RAREZA")} aria-hidden="true">RAREZA</span>

      {isMitica && !reducedMotion && (
        <div className="mitica-sparkles" aria-hidden="true">
          {Array.from({ length: 16 }).map((_, i) => (
            <span
              className="mitica-sparkles__dot"
              style={{
                "--i": i,
                "--dot-top": `${(i * 13.7) % 100}%`,
                "--dot-left": `${(i * 31.3) % 100}%`,
              }}
              key={i}
            />
          ))}
        </div>
      )}

      <div className="barra-layout">
        <div className="barra-layout__phone">
          <PhoneFrame>
            <div className="phone-screen__header">
              <img src={logoMark} alt="" className="phone-screen__header-mark" aria-hidden="true" /> RiBeers
            </div>
            <div className="phone-screen__body">
              <div className="mock-search">🔍 Buscar cervezas…</div>
              <div className="mock-chips">
                <span className="mock-chip">🔥 Trending</span>
                <span className="mock-chip">☰ Filtros</span>
              </div>
              <div className="mock-tabs">
                <span className="mock-tab mock-tab--active">Catálogo</span>
                <span className="mock-tab">Comunidad</span>
              </div>
              <div className="mock-beer-list">
                <div className="mock-beer-card mock-beer-card--featured" style={{ borderColor: active.color }}>
                  <GlassIcon color={active.color} glow={isMitica} />
                  <div className="mock-beer-card__info">
                    <strong>{FEATURED_BEER.name}</strong>
                    <span>{FEATURED_BEER.meta}</span>
                  </div>
                  <span className="mock-rareza-pill" style={{ color: active.color }}>{active.label}</span>
                </div>
                {OTHER_BEERS.map((beer) => {
                  const r = RAREZA_SCALE.find((x) => x.id === beer.rareza);
                  return (
                    <div
                      className={`mock-beer-card${beer.glow ? " mock-beer-card--glow" : ""}${beer.isNew ? ` mock-beer-card--entering ${revealClass}` : ""}`}
                      style={beer.glow ? { "--glow-color": r.color } : undefined}
                      key={beer.name}
                    >
                      <GlassIcon color={r.color} />
                      <div className="mock-beer-card__info">
                        <strong>{beer.name}</strong>
                        <span>{beer.meta}</span>
                      </div>
                      {beer.isNew && <span className="mock-new-badge">Nueva</span>}
                      <span className="mock-rareza-pill" style={{ color: r.color }}>{r.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <PhoneNav active="barra" />
          </PhoneFrame>

          {/* Cervezas que se escapan del marco — rompen la caja del móvil
              y reaccionan al mismo color que se esté mirando en la escala. */}
          <GlassIcon
            color={active.color}
            glow={isMitica}
            className="escaping-glass escaping-glass--top"
          />
          <GlassIcon
            color={active.color}
            glow={isMitica}
            className="escaping-glass escaping-glass--bottom"
          />
        </div>

        <div className="barra-layout__text">
          <p className={`feature-section__eyebrow ${revealClass}`}>La Barra</p>
          <h2 className={`feature-section__title feature-section__title--huge ${revealClass}`}>
            Descubre tu<br />próxima ronda
          </h2>
          <p className={`feature-section__desc ${revealClass}`}>
            Busca por nombre, escanea el código de barras o saca una foto a la etiqueta.
            Cada cerveza que registras entra en tu colección con su rareza, su estilo y su país
            de origen — y las raras de verdad se notan.
          </p>

          <div className="rareza-scale" role="group" aria-label="Escala de rareza (toca una para ver el efecto)">
            {RAREZA_SCALE.map((r) => (
              <button
                type="button"
                className={`rareza-scale__chip${r.id === activeId ? " rareza-scale__chip--active" : ""}`}
                key={r.id}
                style={{ color: r.color, borderColor: r.color, "--chip-color": r.color }}
                onMouseEnter={() => setActiveId(r.id)}
                onFocus={() => setActiveId(r.id)}
                onClick={() => setActiveId(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p className={`rareza-scale__hint ${revealClass}`}>
            Cuanto más rara, más currada te costó encontrarla. Tócalas.
          </p>
        </div>
      </div>
    </section>
  );
};

export default BarraSection;
