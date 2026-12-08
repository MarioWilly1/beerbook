import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";

gsap.registerPlugin(ScrollTrigger);

// Cuántas cervezas "catadas" por país — datos inventados para la demo.
// Los contornos sí son reales: Natural Earth 110m Admin 0 Countries
// (dominio público, naturalearthdata.com), proyectados a mano en
// tools/mapdata/build-map.mjs → src/web/landing/worldMap.js. Ese archivo
// pesa ~40KB (gzip) así que se carga perezoso (ver abajo), no entra en
// el bundle inicial.
const TASTED = {
  ES: 42, BE: 31, DE: 27, IE: 14, US: 22, MX: 9, BR: 7, JP: 18, AU: 6, ZA: 4,
};

// Marcos y etiquetas inventados, nombres reales del shop de la app
// (ver i18n shop.item) — pero sin precios ni datos de cuenta reales.
const FRAMES = [
  { id: "oro", label: "Dorado", price: 400, style: "conic-gradient(from 90deg, #fbe7a1, #d4af37, #8a6a16, #d4af37, #fbe7a1)" },
  { id: "plata", label: "Plata", price: 250, style: "conic-gradient(from 90deg, #f2f4f6, #b9c1c9, #7c858c, #b9c1c9, #f2f4f6)" },
  { id: "neon", label: "Neón", price: 600, style: "conic-gradient(from 90deg, #ff6ec7, #6ea8ff, #ff6ec7)" },
  { id: "madera", label: "Roble", price: 180, style: "conic-gradient(from 90deg, #a9763f, #6b4a28, #a9763f)" },
];

const TAGS = [
  { label: "Novato Entusiasta", price: 50 },
  { label: "Cazador de Rarezas", price: 300 },
  { label: "Alma de Barril", price: 450 },
  { label: "Sediento", price: 120 },
];

const MundoTiendaSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const [frameId, setFrameId] = useState("oro");
  const [tag, setTag] = useState(TAGS[0].label);
  const [worldMap, setWorldMap] = useState(null);
  const [hovered, setHovered] = useState(null);

  // El contorno del mundo pesa ~40KB (gzip): se pide aparte, solo cuando
  // esta sección se monta, para no engordar el bundle inicial.
  useEffect(() => {
    let cancelled = false;
    import("../worldMap").then((mod) => { if (!cancelled) setWorldMap(mod); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.set(".mundo-reveal", { opacity: 0, y: 24 });
      ScrollTrigger.batch(".mundo-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.08, ease: "power2.out" }),
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "mundo-reveal";
  const frame = FRAMES.find((f) => f.id === frameId);

  return (
    <section className="feature-section feature-section--mundo" ref={rootRef}>
      <div className="mundo-grid">
        <div className={`mundo-half ${revealClass}`}>
          <p className="feature-section__eyebrow">Mapa mundial</p>
          <h3 className="mundo-half__title">Tu cuaderno tiene pasaporte</h3>
          <p className="mundo-half__desc">
            Cada país dorado es un sitio del que ya has catado algo. Pasa el ratón
            y descubre cuántas cervezas llevas de cada origen.
          </p>
          <div className="mini-map">
            {worldMap ? (
              <svg className="mini-map__svg" viewBox={worldMap.WORLD_VIEWBOX} preserveAspectRatio="xMidYMid meet">
                {worldMap.WORLD_COUNTRIES.map((c, i) => {
                  const count = TASTED[c.iso];
                  return (
                    <path
                      key={`${c.name}-${i}`}
                      d={c.d}
                      className={count ? "mini-map__country mini-map__country--tasted" : "mini-map__country"}
                      onMouseEnter={count ? () => setHovered({ name: c.name, count }) : undefined}
                      onMouseLeave={count ? () => setHovered(null) : undefined}
                    />
                  );
                })}
              </svg>
            ) : (
              <div className="mini-map__loading" aria-hidden="true" />
            )}
          </div>
          <p className="mini-map__caption">
            {hovered ? <><strong>{hovered.name}</strong> · {hovered.count} cervezas</> : "Pasa el ratón por un país dorado"}
          </p>
          <p className="mundo-source">
            Contornos: Natural Earth (dominio público) · datos de ejemplo inventados
          </p>
        </div>

        <div className={`mundo-half ${revealClass}`}>
          <p className="feature-section__eyebrow">La Trastienda</p>
          <h3 className="mundo-half__title">Presume de perfil</h3>
          <p className="mundo-half__desc">
            Gasta tus Chapas en marcos de avatar y etiquetas. Pruébalos antes de
            equiparlos — toca cualquiera de abajo.
          </p>

          <div className="shop-preview">
            <div className="profile-avatar-frame" style={{ background: frame.style }}>
              <div className="profile-avatar">🙂</div>
            </div>
            <span className="shop-preview__tag">{tag}</span>
          </div>

          <p className="shop-row__label">Marcos</p>
          <div className="shop-row">
            {FRAMES.map((f) => (
              <button
                type="button"
                key={f.id}
                className={`shop-swatch-wrap${f.id === frameId ? " shop-swatch-wrap--active" : ""}`}
                onClick={() => setFrameId(f.id)}
                onMouseEnter={() => setFrameId(f.id)}
              >
                <span className="shop-swatch" style={{ background: f.style }} aria-label={f.label} />
                <span className="shop-price">🪙 {f.price}</span>
              </button>
            ))}
          </div>

          <p className="shop-row__label">Etiquetas</p>
          <div className="shop-row shop-row--tags">
            {TAGS.map((t) => (
              <button
                type="button"
                key={t.label}
                className={`shop-tag${t.label === tag ? " shop-tag--active" : ""}`}
                onClick={() => setTag(t.label)}
                onMouseEnter={() => setTag(t.label)}
              >
                {t.label} <span className="shop-price">🪙 {t.price}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default MundoTiendaSection;
