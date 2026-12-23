import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import PickerSheet from "./ui/PickerSheet";

// Tamaños típicos de servida — guardan siempre en ml (cantidad_ml en
// beer_tastings). Opcional: si no se toca nada, `value` sigue en null y
// la cata se guarda sin volumen, como cualquier otro campo opcional de
// este formulario.
export const VOLUME_OPTIONS = [
  { key: "cana",     ml: 200,  labelKey: "volume.cana" },
  { key: "quinto",   ml: 200,  labelKey: "volume.quinto" },
  { key: "botellin", ml: 250,  labelKey: "volume.botellin" },
  { key: "tercio",   ml: 330,  labelKey: "volume.tercio" },
  { key: "lata",     ml: 330,  labelKey: "volume.lata" },
  { key: "pinta",    ml: 500,  labelKey: "volume.pinta" },
  { key: "litro",    ml: 1000, labelKey: "volume.litro" },
];
const LAST_VOLUME_KEY = "ribeers:lastVolumeMl";

export function formatMl(ml) {
  return ml >= 1000 ? `${ml / 1000}L` : `${ml / 10}cl`;
}

// `value`/`onChange` controlan cantidad_ml (integer|null) — D3/D4: un solo
// campo desplegable (PickerSheet) en vez de todas las opciones a la vista.
// Por defecto propone el último tamaño usado en este dispositivo.
const VolumeSelector = ({ value, onChange }) => {
  const { t } = useTranslation();
  const preset = VOLUME_OPTIONS.find((o) => o.ml === value);
  const [selectedKey, setSelectedKey] = useState(() => (preset ? preset.key : (value ? "otro" : null)));
  const [customValue, setCustomValue] = useState(() => (preset ? "" : (value || "")));

  // Propone el último volumen usado en este dispositivo solo si el padre
  // todavía no trae un valor (campo recién montado, nada tocado).
  useEffect(() => {
    if (value != null) return;
    const last = Number(localStorage.getItem(LAST_VOLUME_KEY));
    if (!last) return;
    const opt = VOLUME_OPTIONS.find((o) => o.ml === last);
    if (opt) { setSelectedKey(opt.key); onChange(opt.ml); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const options = [
    ...VOLUME_OPTIONS.map((o) => ({ value: o.key, label: `${t(o.labelKey)} · ${formatMl(o.ml)}` })),
    { value: "otro", label: t("volume.otro") },
  ];

  const handlePick = (key) => {
    if (key === "otro") {
      setSelectedKey("otro");
      onChange(customValue ? Number(customValue) : null);
      return;
    }
    const opt = VOLUME_OPTIONS.find((o) => o.key === key);
    setSelectedKey(opt.key);
    setCustomValue("");
    onChange(opt.ml);
    localStorage.setItem(LAST_VOLUME_KEY, String(opt.ml));
  };

  const handleCustomChange = (e) => {
    const raw = e.target.value.replace(/[^\d]/g, "").slice(0, 4);
    setCustomValue(raw);
    setSelectedKey("otro");
    onChange(raw ? Number(raw) : null);
  };

  return (
    <div>
      <PickerSheet
        label={t("volume.label")}
        value={selectedKey}
        onChange={handlePick}
        options={options}
        placeholder={t("volume.placeholder")}
      />
      {selectedKey === "otro" && (
        <input
          type="number"
          inputMode="numeric"
          min="1"
          max="5000"
          value={customValue}
          onChange={handleCustomChange}
          placeholder={t("volume.otroPlaceholder")}
          style={customInputStyle}
        />
      )}
    </div>
  );
};

const customInputStyle = {
  width: "100%", boxSizing: "border-box", marginTop: 8, padding: "8px 12px",
  border: "1px solid #2e2215", borderRadius: 8, fontSize: 13,
  background: "#2a1e0f", color: "#f0e4cc", outline: "none",
};

export default VolumeSelector;
