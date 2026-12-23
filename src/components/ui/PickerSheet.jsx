import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { ChevronDownIcon, CheckIcon, XIcon, SearchIcon } from "@primer/octicons-react";
import { useBackClose } from "../../hooks/useBackClose";

// Selector compartido de "app real" (bottom sheet) para sustituir los
// <select> nativos y las listas de filtros sueltas — mismo patrón de portal
// a document.body que Lightbox.jsx/BeerInfoModal.jsx (si no, un ancestro con
// transform de NativeSwipeTabs rompe el position:fixed del overlay).
//
// `value`/`onChange`: modo simple, value es un valor suelto.
// `multiple`: value es un array, onChange recibe el array completo; el
// sheet suma los botones "Limpiar"/"Aplicar" fijos abajo en vez de cerrar
// al tocar una opción.
// `options`: [{ value, label, sublabel? }]
const PickerSheet = ({
  label, value, onChange, options, placeholder, multiple = false,
  searchable = options?.length > 8, ariaLabel, disabled,
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(multiple ? (value || []) : null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (open) setDraft(multiple ? (value || []) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useBackClose(open ? () => setOpen(false) : null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const filtered = useMemo(() => {
    if (!query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const selected = multiple ? (value || []) : [value];
  const selectedOption = !multiple ? options.find((o) => o.value === value) : null;
  const triggerText = multiple
    ? (selected.length ? t("pickerSheet.selectedCount", { count: selected.length }) : (placeholder || t("pickerSheet.placeholder")))
    : (selectedOption ? selectedOption.label : (placeholder || t("pickerSheet.placeholder")));

  const isChecked = (opt) => (multiple ? draft.includes(opt.value) : value === opt.value);

  const toggleOption = (opt) => {
    if (multiple) {
      setDraft((d) => (d.includes(opt.value) ? d.filter((v) => v !== opt.value) : [...d, opt.value]));
      return;
    }
    onChange(opt.value);
    setOpen(false);
    setQuery("");
  };

  const close = () => { setOpen(false); setQuery(""); };

  return (
    <div>
      {label && <label style={labelStyle}>{label}</label>}
      <button
        type="button"
        ref={triggerRef}
        disabled={disabled}
        onClick={() => setOpen(true)}
        aria-label={ariaLabel || label}
        style={{ ...triggerStyle, opacity: disabled ? 0.5 : 1, ...(selectedOption || selected.length ? triggerActiveStyle : {}) }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {triggerText}
        </span>
        <ChevronDownIcon size={16} />
      </button>

      {open && ReactDOM.createPortal(
        <div style={sheetOverlayStyle} onClick={close}>
          <div style={sheetPanelStyle} onClick={(e) => e.stopPropagation()} role="listbox" aria-multiselectable={multiple}>
            <div style={sheetHandleStyle} />
            <div style={sheetHeaderStyle}>
              <span style={sheetTitleStyle}>{label || placeholder}</span>
              <button type="button" onClick={close} style={sheetCloseBtnStyle} aria-label={t("common.close")}>
                <XIcon size={18} />
              </button>
            </div>

            {searchable && (
              <div style={searchWrapStyle}>
                <SearchIcon size={14} />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("pickerSheet.searchPlaceholder")}
                  style={searchInputStyle}
                />
              </div>
            )}

            <div style={optionsListStyle}>
              {filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isChecked(opt)}
                  onClick={() => toggleOption(opt)}
                  style={optionRowStyle}
                >
                  <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                    <span style={optionLabelStyle}>{opt.label}</span>
                    {opt.sublabel && <span style={optionSublabelStyle}> · {opt.sublabel}</span>}
                  </span>
                  {isChecked(opt) && <CheckIcon size={16} />}
                </button>
              ))}
              {filtered.length === 0 && (
                <p style={emptyStyle}>{t("pickerSheet.noResults")}</p>
              )}
            </div>

            {multiple && (
              <div style={sheetFooterStyle}>
                <button type="button" onClick={() => setDraft([])} style={clearBtnStyle}>
                  {t("pickerSheet.clear")}
                </button>
                <button
                  type="button"
                  onClick={() => { onChange(draft); close(); }}
                  style={applyBtnStyle}
                >
                  {t("pickerSheet.apply")}
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

const labelStyle = {
  display: "block", fontSize: 11, fontWeight: 600, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 6,
};
const triggerStyle = {
  width: "100%", height: 48, boxSizing: "border-box", padding: "0 14px",
  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
  background: "#16110a", border: "1px solid #2e2215", borderRadius: 14,
  color: "#9a7d62", fontSize: 14, cursor: "pointer", textAlign: "left",
};
const triggerActiveStyle = { color: "#f0e4cc", borderColor: "rgba(212,175,55,0.35)" };

const sheetOverlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
  zIndex: 100050, display: "flex", alignItems: "flex-end", justifyContent: "center",
};
const sheetPanelStyle = {
  width: "100%", maxWidth: 480, maxHeight: "80dvh", background: "#1c1409",
  borderTopLeftRadius: 24, borderTopRightRadius: 24, border: "1px solid #2e2215", borderBottom: "none",
  display: "flex", flexDirection: "column", boxShadow: "0 -8px 40px rgba(0,0,0,0.5)",
  animation: "pickerSheetUp 220ms ease-out",
};
const sheetHandleStyle = {
  width: 36, height: 4, borderRadius: 2, background: "#3a2e20", margin: "10px auto 2px",
};
const sheetHeaderStyle = {
  display: "flex", alignItems: "center", justifyContent: "space-between",
  padding: "10px 18px 6px",
};
const sheetTitleStyle = { fontSize: 15, fontWeight: 700, color: "#f0e4cc", fontFamily: "'Playfair Display', serif" };
const sheetCloseBtnStyle = { background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex", padding: 4 };
const searchWrapStyle = {
  display: "flex", alignItems: "center", gap: 8, margin: "4px 18px 8px",
  padding: "0 12px", height: 40, borderRadius: 10, background: "#0d0a06",
  border: "1px solid #2e2215", color: "#9a7d62",
};
const searchInputStyle = {
  flex: 1, background: "none", border: "none", outline: "none", color: "#f0e4cc", fontSize: 14,
};
const optionsListStyle = { overflowY: "auto", paddingBottom: 8 };
const optionRowStyle = {
  width: "100%", minHeight: 52, boxSizing: "border-box", padding: "0 18px",
  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
  background: "none", border: "none", borderBottom: "1px solid rgba(46,34,21,0.6)",
  color: "#f0e4cc", fontSize: 14, cursor: "pointer",
};
const optionLabelStyle = { color: "#f0e4cc" };
const optionSublabelStyle = { color: "#9a7d62", fontSize: 12 };
const emptyStyle = { textAlign: "center", color: "#9a7d62", fontSize: 13, padding: "20px 18px" };
const sheetFooterStyle = {
  display: "flex", gap: 10, padding: "10px 18px calc(14px + env(safe-area-inset-bottom, 0px))",
  borderTop: "1px solid #2e2215",
};
const clearBtnStyle = {
  flex: 1, height: 44, borderRadius: 10, border: "1px solid #2e2215", background: "none",
  color: "#9a7d62", fontWeight: 700, fontSize: 13, cursor: "pointer",
};
const applyBtnStyle = {
  flex: 2, height: 44, borderRadius: 10, border: "none", background: "#d4af37",
  color: "#0d0a06", fontWeight: 700, fontSize: 13, cursor: "pointer",
};

export default PickerSheet;
