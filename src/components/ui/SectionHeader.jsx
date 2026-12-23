import React from "react";
import { ArrowLeftIcon } from "@primer/octicons-react";
import logo192 from "../../assets/logo-192.png";

// Cabecera fija y compacta de cada sección nativa (Barra, Bitácora, Taberna,
// Perfil) — D6: antes solo mostraba la marca "RiBeers" siempre igual; ahora
// cambia por sección (logo pequeño + nombre + línea de contexto muted) y
// admite una acción opcional a la derecha (icono 44px, la que ya existiera
// en esa sección). Respeta el pull-to-refresh (no roba scroll, la jarra
// sigue anclada al borde de <main> vía portal, ver NativePullToRefresh.jsx)
// — este header vive FUERA de <main>, igual que el header genérico que
// reemplaza.
//
// E4b: variante para pantallas secundarias (Ranking, Configuración...) —
// `onBack` sustituye el logo por una flecha de atrás (mismo tamaño táctil
// 44px que la acción de la derecha), sin cambiar nada más del estilo.
const SectionHeader = ({ title, subtitle, action, onTitleClick, onBack }) => (
  <header style={headerStyle}>
    {onBack ? (
      <div style={brandWrapStyle}>
        <button type="button" onClick={onBack} aria-label={title} style={backBtnStyle}>
          <ArrowLeftIcon size={20} />
        </button>
        <div style={{ minWidth: 0 }}>
          <p style={titleStyle}>{title}</p>
          {subtitle && <p style={subtitleStyle}>{subtitle}</p>}
        </div>
      </div>
    ) : (
      <button type="button" onClick={onTitleClick} style={brandWrapStyle}>
        <img src={logo192} alt="" style={logoStyle} />
        <div style={{ minWidth: 0 }}>
          <p style={titleStyle}>{title}</p>
          {subtitle && <p style={subtitleStyle}>{subtitle}</p>}
        </div>
      </button>
    )}
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        aria-label={action.label}
        title={action.label}
        style={actionBtnStyle}
      >
        <action.Icon size={20} />
      </button>
    )}
    <div style={edgeStyle} />
  </header>
);

const headerStyle = {
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  minHeight: 56,
  padding: "env(safe-area-inset-top, 0px) 14px 0",
  backgroundImage: "linear-gradient(rgba(13,10,6,0.97), rgba(13,10,6,0.97)), url('/wood.jpg')",
  backgroundSize: "cover",
  backgroundPosition: "center",
  borderBottom: "none",
  position: "relative",
};
const edgeStyle = {
  position: "absolute", left: 0, right: 0, bottom: 0, height: 1,
  background: "linear-gradient(90deg, rgba(212,175,55,0.7), rgba(212,175,55,0))",
};
const brandWrapStyle = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  minWidth: 0,
  flex: 1,
  padding: "6px 0",
  background: "none",
  border: "none",
  cursor: "pointer",
  textAlign: "left",
};
const backBtnStyle = {
  width: 44, height: 44, flexShrink: 0,
  display: "flex", alignItems: "center", justifyContent: "center",
  background: "none", border: "none", color: "#d4af37", cursor: "pointer", padding: 0,
  marginLeft: -10,
};
const logoStyle = {
  width: 28,
  height: 28,
  objectFit: "contain",
  borderRadius: 8,
  flexShrink: 0,
};
const titleStyle = {
  margin: 0,
  fontFamily: "'Playfair Display', serif",
  fontSize: 22,
  lineHeight: 1.15,
  color: "#f0e4cc",
  fontWeight: 700,
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
};
const subtitleStyle = {
  margin: "2px 0 0",
  fontSize: 12,
  color: "#9a7d62",
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
};
const actionBtnStyle = {
  width: 44, height: 44, flexShrink: 0,
  display: "flex", alignItems: "center", justifyContent: "center",
  background: "none", border: "none", color: "#d4af37", cursor: "pointer",
};

export default SectionHeader;
