import React from "react";
import { useTranslation } from "react-i18next";
import { StarIcon, StarFillIcon, XCircleIcon } from "@primer/octicons-react";

// Puntuación 1–5 en pasos de 0.5 (10 opciones) — D3/D4: escala corta (≤10
// pasos) va en una sola fila táctil, no en un PickerSheet. Cada estrella se
// divide en mitad izquierda (half) / mitad derecha (full) mediante dos
// botones superpuestos; el relleno visual usa un StarFillIcon recortado al
// 50% de ancho quand corresponde media estrella.
const RatingStars = ({ value, onChange, size = 26 }) => {
  const { t } = useTranslation();
  const numeric = value === "" || value == null ? 0 : Number(value);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((star) => {
        const fillLevel = Math.max(0, Math.min(1, numeric - (star - 1))); // 0, 0.5 o 1
        return (
          <span key={star} style={{ position: "relative", width: size, height: size, display: "inline-block" }}>
            <StarIcon size={size} fill="#3a2e20" />
            {fillLevel > 0 && (
              <span style={{ position: "absolute", inset: 0, overflow: "hidden", width: `${fillLevel * 100}%` }}>
                <StarFillIcon size={size} fill="#d4af37" />
              </span>
            )}
            <button
              type="button"
              aria-label={t("beerform.ratingValue", { value: star - 0.5 })}
              onClick={() => onChange(star - 0.5)}
              style={{ ...hitAreaStyle, left: 0, width: "50%" }}
            />
            <button
              type="button"
              aria-label={t("beerform.ratingValue", { value: star })}
              onClick={() => onChange(star)}
              style={{ ...hitAreaStyle, right: 0, width: "50%" }}
            />
          </span>
        );
      })}
      {numeric > 0 && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("beerform.noRating")}
          style={clearBtnStyle}
        >
          <XCircleIcon size={14} />
        </button>
      )}
    </div>
  );
};

const hitAreaStyle = {
  position: "absolute", top: 0, bottom: 0, background: "none", border: "none",
  padding: 0, margin: 0, cursor: "pointer",
};
const clearBtnStyle = {
  background: "none", border: "none", color: "#6b4f32", cursor: "pointer",
  display: "flex", padding: 2, marginLeft: 2,
};

export default RatingStars;
