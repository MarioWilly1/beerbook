import React from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useLugar } from "../hooks/useLugar";
import Avatar from "../components/Avatar";
import { LinkExternalIcon, ArrowLeftIcon } from "@primer/octicons-react";
import { resolveBack } from "../utils/navigateBack";

// Indicador de rango de precio estilo Google Maps — umbrales en € para
// una caña/pinta de cerveza en un bar (España).
const priceTier = (avg) => {
  if (avg == null) return null;
  if (avg < 4) return "€";
  if (avg <= 8) return "€€";
  return "€€€";
};

const LugarPage = () => {
  const { id } = useParams();
  const { t }  = useTranslation();
  const { place, beers, visitors, priceStats, loading, error } = useLugar(id);

  return (
    <div style={pageStyle}>
      <TopBar />

      <div style={contentStyle}>
        {loading && (
          <p style={mutedStyle}>{t("lugar.loading")}</p>
        )}

        {!loading && (error || !place) && (
          <>
            <p style={mutedStyle}>{t("lugar.notFound")}</p>
            <Link to="/" style={backLinkStyle}>{t("lugar.backHome")}</Link>
          </>
        )}

        {!loading && place && (
          <>
            {/* Hero */}
            <div style={heroStyle}>
              <h1 style={heroTitleStyle}>{place.nombre}</h1>

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 10 }}>
                {place.lat && place.lng && (
                  <a
                    href={`https://www.google.com/maps?q=${place.lat},${place.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={mapLinkStyle}
                  >
                    <LinkExternalIcon size={13} /> {t("lugar.moreInfo")}
                  </a>
                )}
                {!place.claimed_by_business && (
                  <span style={unclaimedStyle}>
                    🏳 {t("lugar.unclaimed")}
                  </span>
                )}
              </div>

              <div style={priceCardStyle}>
                {priceStats?.avg_price != null ? (
                  <>
                    <span style={{ fontWeight: 700, color: "#d4af37" }}>
                      💶 €{Number(priceStats.avg_price).toFixed(2)}
                    </span>
                    <span style={{ fontWeight: 700, color: "#9a7d62", marginLeft: 8 }}>
                      {priceTier(Number(priceStats.avg_price))}
                    </span>
                    <span style={{ color: "#9a7d62", marginLeft: 6 }}>
                      {t("lugar.avgPriceLabel", { count: Number(priceStats.sample_count) })}
                    </span>
                  </>
                ) : (
                  <span style={{ color: "#9a7d62" }}>💶 {t("lugar.noPriceData")}</span>
                )}
              </div>
            </div>

            <div style={dividerStyle} />

            {/* Ranking de cervezas */}
            <section style={sectionStyle}>
              <h2 style={sectionTitleStyle}>🍺 {t("lugar.beersRanking")}</h2>
              {beers.length === 0 ? (
                <p style={mutedStyle}>{t("lugar.noBeers")}</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {beers.map((beer) => (
                    <BeerRow key={beer.beer_id} beer={beer} />
                  ))}
                </div>
              )}
            </section>

            <div style={dividerStyle} />

            {/* Visitantes */}
            <section style={sectionStyle}>
              <h2 style={sectionTitleStyle}>👥 {t("lugar.visitors")}</h2>
              {visitors.length === 0 ? (
                <p style={mutedStyle}>{t("lugar.noVisitors")}</p>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                  {visitors.map((v) => (
                    <Link key={v.user_id} to={`/perfil/${v.user_id}`} style={visitorLinkStyle}>
                      <Avatar avatarUrl={v.avatar_url} nombre={v.username} size={44} />
                      <span style={{ fontSize: 11, color: "#9a7d62", marginTop: 5, textAlign: "center", maxWidth: 60, wordBreak: "break-word" }}>
                        {v.username}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};

// L3: página pública (fuera de NativeShell, igual con sesión iniciada — ver
// el branch de rutas públicas en NativeApp.jsx) sin barra inferior ni
// cabecera nativa — antes solo tenía el link a "/" de marca, sin una
// flecha de atrás real ≥44px.
const TopBar = () => {
  const navigate = useNavigate();
  return (
    <div style={topBarStyle}>
      <button
        type="button"
        onClick={() => resolveBack(navigate, "/")}
        aria-label="Atrás"
        style={backBtnStyle}
      >
        <ArrowLeftIcon size={20} />
      </button>
      <Link to="/" style={brandLinkStyle}>🍺 RiBeers</Link>
    </div>
  );
};

const BeerRow = ({ beer }) => (
  <div style={beerRowStyle}>
    {beer.foto_url ? (
      <img src={beer.foto_thumb_url || beer.foto_url} alt={beer.nombre} loading="lazy" style={thumbStyle} />
    ) : (
      <div style={{ ...thumbStyle, background: "#2a1e0f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
        🍺
      </div>
    )}
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontWeight: 700, fontSize: 14, color: "#f0e4cc", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {beer.nombre}
      </div>
      <div style={{ fontSize: 12, color: "#9a7d62" }}>{beer.estilo}</div>
    </div>
    <div style={{ textAlign: "right", flexShrink: 0 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: "#d4af37" }}>{beer.veces}×</div>
      {beer.rating_promedio != null && (
        <div style={{ fontSize: 11, color: "#8b6b2e" }}>⭐ {beer.rating_promedio}</div>
      )}
      {beer.usuarios > 1 && (
        <div style={{ fontSize: 10, color: "#9a7d62" }}>{beer.usuarios} usuarios</div>
      )}
    </div>
  </div>
);

// ── Styles ───────────────────────────────────────────────────────────────────
const pageStyle = {
  minHeight:  "100vh",
  background: "#0d0a06",
};

const topBarStyle = {
  display: "flex", alignItems: "center", gap: 10,
  background:   "#1c1409",
  borderBottom: "1px solid #2e2215",
  padding:      "calc(14px + env(safe-area-inset-top, 0px)) 16px 14px",
};
const backBtnStyle = {
  width: 44, height: 44, flexShrink: 0, marginLeft: -10,
  display: "flex", alignItems: "center", justifyContent: "center",
  background: "none", border: "none", color: "#d4af37", cursor: "pointer", padding: 0,
};

const brandLinkStyle = {
  textDecoration: "none",
  color:          "#d4af37",
  fontFamily:     "'Playfair Display', serif",
  fontSize:       18,
  fontWeight:     700,
};

const contentStyle = {
  maxWidth: 640,
  margin:   "0 auto",
  padding:  "0 20px 48px",
};

const heroStyle = {
  padding: "32px 0 20px",
};

const heroTitleStyle = {
  margin:     "0 0 4px",
  fontSize:   "clamp(22px, 5vw, 30px)",
  fontFamily: "'Playfair Display', serif",
  color:      "#f0e4cc",
  lineHeight: 1.2,
};

const mapLinkStyle = {
  display:        "inline-flex",
  alignItems:     "center",
  gap:            4,
  fontSize:       13,
  color:          "#d4af37",
  textDecoration: "none",
  background:     "rgba(212,175,55,0.1)",
  border:         "1px solid rgba(212,175,55,0.25)",
  borderRadius:   20,
  padding:        "4px 12px",
  fontWeight:     600,
};

const priceCardStyle = {
  marginTop:    10,
  fontSize:     13,
  padding:      "8px 14px",
  background:   "#1c1409",
  border:       "1px solid #2e2215",
  borderRadius: 10,
  display:      "inline-block",
};

const unclaimedStyle = {
  fontSize:     11,
  fontWeight:   600,
  color:        "#9a7d62",
  background:   "#1c1409",
  border:       "1px solid #2e2215",
  borderRadius: 20,
  padding:      "4px 12px",
};

const dividerStyle = {
  borderTop: "1px solid #2e2215",
  margin:    "24px 0",
};

const sectionStyle = {
  marginBottom: 8,
};

const sectionTitleStyle = {
  margin:     "0 0 14px",
  fontSize:   16,
  fontWeight: 700,
  color:      "#f0e4cc",
  fontFamily: "'Playfair Display', serif",
};

const beerRowStyle = {
  display:    "flex",
  alignItems: "center",
  gap:        12,
  padding:    "10px 14px",
  background: "#1c1409",
  border:     "1px solid #2e2215",
  borderRadius: 8,
};

const thumbStyle = {
  width:       48,
  height:      48,
  objectFit:   "cover",
  borderRadius: 6,
  flexShrink:  0,
  background:  "#0a080e",
};

const visitorLinkStyle = {
  display:        "flex",
  flexDirection:  "column",
  alignItems:     "center",
  gap:            2,
  textDecoration: "none",
};

const mutedStyle = {
  color:    "#9a7d62",
  fontSize: 13,
  margin:   "24px 0 0",
};

const backLinkStyle = {
  display:        "inline-block",
  marginTop:      12,
  color:          "#8b6b2e",
  fontSize:       13,
  textDecoration: "none",
};

export default LugarPage;
