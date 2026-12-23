import React from "react";
import { T } from "../../theme";

// Placeholder de carga reutilizable — reemplaza los "Cargando..." en texto
// plano por bloques con la silueta real del contenido que va a aparecer
// (Feed, listas de Amigos/Chat, filas de Ranking), para que no se vea la
// pantalla "vacía" ni salte el layout cuando llegan los datos.
let injected = false;
const injectKeyframes = () => {
  if (injected || typeof document === "undefined") return;
  const tag = document.createElement("style");
  tag.textContent = `@keyframes sk-shimmer { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }`;
  document.head.appendChild(tag);
  injected = true;
};

export const Skeleton = ({ width = "100%", height = 14, radius = 6, style }) => {
  injectKeyframes();
  return (
    <div style={{
      width, height, borderRadius: radius, background: T.surfaceHigh,
      animation: "sk-shimmer 1.4s ease-in-out infinite", flexShrink: 0,
      ...style,
    }} />
  );
};

// Fila tipo Amigos/Chat/Ranking: avatar + dos líneas de texto.
export const SkeletonRow = ({ avatarSize = 44 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px" }}>
    <Skeleton width={avatarSize} height={avatarSize} radius="50%" />
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
      <Skeleton width="45%" height={13} />
      <Skeleton width="70%" height={11} />
    </div>
  </div>
);

// Tarjeta tipo Feed: cabecera (avatar+nombre) + foto + línea de texto.
export const SkeletonFeedCard = () => (
  <div style={{
    background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12,
    padding: 16, marginBottom: 16,
  }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <Skeleton width={40} height={40} radius="50%" />
      <Skeleton width="55%" height={13} />
    </div>
    <Skeleton height={140} radius={8} style={{ marginBottom: 8 }} />
    <Skeleton width="40%" height={12} />
  </div>
);

export default Skeleton;
