// Solo el glyph — el texto de cada rareza viene de t(`rareza.${slug}`)
// (claves ya traducidas a es/en/de), nunca hardcodeado.
export const RAREZA_EMOJI = {
  comun: "⚪", poco_comun: "🟢", rara: "🔵",
  epica: "🟣", legendaria: "🟡", mitica: "🌈",
};

export const RAREZA_COLECCIONABLE = new Set(["rara", "epica", "legendaria", "mitica"]);

export const RAREZA_BADGE = {
  // comun: #7a6a55 original era bajo contraste sobre el fondo oscuro de la
  // app — se sube a #b8a083 (mismo tono que el token textSub) sin tocar
  // el resto de rarezas, que ya tenían contraste de sobra.
  comun:      { color: "#b8a083", bg: "rgba(122,106,85,0.1)",   border: "rgba(122,106,85,0.2)"   },
  poco_comun: { color: "#4a9e6a", bg: "rgba(74,158,106,0.12)",  border: "rgba(74,158,106,0.3)"   },
  rara:       { color: "#4a90d9", bg: "rgba(74,144,217,0.12)",  border: "rgba(74,144,217,0.3)"   },
  epica:      { color: "#a366e8", bg: "rgba(163,102,232,0.12)", border: "rgba(163,102,232,0.3)"  },
  legendaria: { color: "#d4af37", bg: "rgba(212,175,55,0.12)",  border: "rgba(212,175,55,0.3)"   },
  mitica:     { color: "#e040fb", bg: "rgba(224,64,251,0.1)",   border: "rgba(224,64,251,0.25)"  },
};
