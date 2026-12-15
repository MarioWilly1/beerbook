import React, { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "@primer/octicons-react";

let floatIdSeq = 0;

// Botón "🍺 Veces probada: N [+]" — un toque abre QuickTastingModal (foto
// obligatoria, comentario/volumen opcionales) para registrar una re-cata.
// El bump + "+3 XP" flotando son solo feedback visual del toque; el save
// real (y el XP, siempre +3 porque la foto es obligatoria) ocurre recién
// al confirmar el modal — ver onQuickTasting en MiCuaderno.js.
//
// `compact` — variante chica sin el texto de la etiqueta (solo "🍺 N" +
// el botón "+"), pensada para superponerse como badge sobre la foto en la
// tarjeta colapsada de Mi Cuaderno. La vista expandida (detalle) sigue
// usando la variante completa, ahí sí hay espacio de sobra.
//
// El botón "+" mide 44x44 en las dos variantes (antes 20/15px) — objetivo
// táctil mínimo a pedido explícito; el badge compacto crece junto con él
// (su alto lo termina marcando este hijo, no hace falta forzarlo aparte).
const QuickTastingWidget = ({ count, onTap, pending, compact }) => {
  const { t } = useTranslation();
  const [bump, setBump]   = useState(false);
  const [floats, setFloats] = useState([]);

  const handleClick = useCallback((e) => {
    e.stopPropagation();
    if (pending) return;
    setBump(true);
    setTimeout(() => setBump(false), 260);
    const id = ++floatIdSeq;
    setFloats((prev) => [...prev, id]);
    setTimeout(() => setFloats((prev) => prev.filter((f) => f !== id)), 900);
    onTap();
  }, [pending, onTap]);

  const label = t("notebook.quickTastingBtn");

  return (
    <div style={compact ? wrapCompactStyle : wrapStyle} onClick={(e) => e.stopPropagation()}>
      <span style={{ fontSize: compact ? 11 : 12, color: compact ? "#f0e4cc" : "#9a7d62" }}>
        🍺{compact ? " " : ` ${t("notebook.timesTriedLabel")}: `}
        <strong style={{ ...countStyle, transform: bump ? "scale(1.35)" : "scale(1)" }}>{count}</strong>
      </span>
      <button
        onClick={handleClick}
        disabled={pending}
        title={label}
        aria-label={label}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center",
          width: 44, height: 44, padding: 0, background: "none", border: "none", flexShrink: 0,
          opacity: pending ? 0.5 : 1, cursor: pending ? "not-allowed" : "pointer",
        }}
      >
        <span style={compact ? plusBtnCompactStyle : plusBtnStyle}>
          <PlusIcon size={compact ? 10 : 12} />
        </span>
      </button>
      {floats.map((id) => (
        <span key={id} className="quick-tasting-float">+3 XP</span>
      ))}
    </div>
  );
};

const wrapStyle = {
  position: "relative", display: "inline-flex", alignItems: "center", gap: 8,
  padding: "4px 8px", borderRadius: 8, minWidth: 0, maxWidth: "100%",
  background: "rgba(212,175,55,0.08)", border: "1px solid rgba(212,175,55,0.2)",
};
const wrapCompactStyle = {
  position: "relative", display: "inline-flex", alignItems: "center", gap: 5,
  padding: "2px 6px", borderRadius: 20, minWidth: 0,
  background: "rgba(0,0,0,0.65)", border: "1px solid rgba(212,175,55,0.35)",
};
const countStyle = { display: "inline-block", color: "#d4af37", transition: "transform 0.25s cubic-bezier(0.34,1.56,0.64,1)" };
const plusBtnStyle = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: 20, height: 20, borderRadius: "50%", flexShrink: 0,
  border: "1px solid rgba(212,175,55,0.5)", background: "rgba(212,175,55,0.15)",
  color: "#d4af37", padding: 0,
};
const plusBtnCompactStyle = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: 15, height: 15, borderRadius: "50%", flexShrink: 0,
  border: "1px solid rgba(212,175,55,0.5)", background: "rgba(212,175,55,0.2)",
  color: "#d4af37", padding: 0,
};

export default QuickTastingWidget;
