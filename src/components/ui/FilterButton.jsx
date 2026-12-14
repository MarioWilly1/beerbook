import { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { FilterIcon } from "@primer/octicons-react";
import { T } from "../../theme";

// Botón "Filtros" + panel desplegable portado a document.body, clamped a
// la pantalla — mismo patrón que BeerFilters.js (La Barra), extraído acá
// para que cualquier pantalla con su propio set de controles (selects,
// sliders...) lo reutilice pasándolos como children, sin duplicar el
// posicionamiento ni el cierre al tocar afuera.
const FilterButton = ({ active, children }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);

  const openPanel = () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 260;
      const margin = 16;
      const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
      setPos({ top: rect.bottom + 6, left });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onClickOutside = (e) => {
      if (
        btnRef.current && !btnRef.current.contains(e.target) &&
        panelRef.current && !panelRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  return (
    <div style={{ position: "relative", flex: "0 0 auto" }}>
      <button
        ref={btnRef}
        onClick={() => (open ? setOpen(false) : openPanel())}
        style={{
          display: "flex", alignItems: "center", gap: 5, minHeight: 44,
          padding: "10px 12px", borderRadius: 10, cursor: "pointer",
          border: `1.5px solid ${active ? T.gold : T.border}`,
          background: active ? "rgba(212,175,55,0.14)" : T.surfaceHigh,
          color: active ? T.gold : T.textMuted,
          fontWeight: 700, fontSize: 13, whiteSpace: "nowrap",
        }}
      >
        <FilterIcon size={14} /> {t("filters.filtersBtn")}
      </button>

      {open && pos && ReactDOM.createPortal(
        <div
          ref={panelRef}
          style={{
            position: "fixed", top: pos.top, left: pos.left, zIndex: 100000,
            width: 260, maxWidth: "calc(100vw - 32px)",
            maxHeight: `calc(100vh - ${pos.top}px - 16px)`, overflowY: "auto",
            background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12,
            padding: 14, boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            display: "flex", flexDirection: "column", gap: 10,
          }}
        >
          {children}
          <button
            onClick={() => setOpen(false)}
            style={{
              padding: "8px 12px", borderRadius: 8, border: "none",
              background: T.gold, color: T.bg, fontWeight: 700, fontSize: 13, cursor: "pointer",
            }}
          >
            {t("filters.applyBtn")}
          </button>
        </div>,
        document.body
      )}
    </div>
  );
};

export default FilterButton;
