import React from "react";
import { useTranslation } from "react-i18next";

// Banner de error "con Reintentar" — nunca reemplaza datos reales por
// valores por defecto en silencio. Se usa junto a hooks que, al fallar su
// fetch a Supabase, conservan el último dato en caché (`error` + dato
// previo intacto) en vez de resetear a vacío/0 como si no hubiera nada.
const InlineError = ({ onRetry, stale = false }) => {
  const { t } = useTranslation();
  return (
    <div style={wrapStyle}>
      <span style={textStyle}>
        ⚠️ {stale ? t("common.loadErrorStale") : t("common.loadError")}
      </span>
      <button onClick={onRetry} style={btnStyle}>{t("common.retry")}</button>
    </div>
  );
};

const wrapStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  padding: "10px 14px",
  background: "rgba(192,57,43,0.1)",
  border: "1px solid rgba(192,57,43,0.35)",
  borderRadius: 10,
  marginBottom: 16,
};
const textStyle = { fontSize: 13, color: "#e5847a", fontWeight: 600 };
const btnStyle = {
  background: "none",
  border: "1px solid #c0392b",
  color: "#e5847a",
  borderRadius: 6,
  padding: "5px 12px",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  flexShrink: 0,
};

export default InlineError;
