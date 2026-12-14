import { useTranslation } from "react-i18next";
import { RAREZA_BADGE } from "../../utils/rareza";

// Insignia de rareza — palabra completa (nunca solo el emoji/punto, para
// quien no distingue colores) + punto de color. Reutiliza la paleta ya
// definida en utils/rareza.js (RAREZA_BADGE) en vez de duplicarla — los
// seis niveles posibles son comun/poco_comun/rara/epica/legendaria/mitica,
// con sus claves de traducción en rareza.* (es/en/de).
const RarityChip = ({ rareza, style }) => {
  const { t } = useTranslation();
  const badge = RAREZA_BADGE[rareza] || RAREZA_BADGE.comun;
  const label = t(`rareza.${rareza}`, t("rareza.unknown"));

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "3px 9px",
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1.4,
        color: badge.color,
        background: badge.bg,
        border: `1px solid ${badge.border}`,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: badge.color,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
};

export default RarityChip;
