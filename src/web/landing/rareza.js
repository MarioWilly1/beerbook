// Mismos colores que BeerCard.js (RAREZA_BADGE) — la escala tiene que
// leerse como la de la app real en todas las secciones de la portada.
export const RAREZA_SCALE = [
  { id: "comun", label: "Común", color: "#9a8b73" },
  { id: "poco_comun", label: "Poco común", color: "#4a9e6a" },
  { id: "rara", label: "Rara", color: "#4a90d9" },
  { id: "epica", label: "Épica", color: "#a366e8" },
  { id: "legendaria", label: "Legendaria", color: "#d4af37" },
  { id: "mitica", label: "Mítica", color: "#e040fb" },
];

export const rarezaColor = (id) => RAREZA_SCALE.find((r) => r.id === id)?.color ?? "#9a8b73";
export const rarezaLabel = (id) => RAREZA_SCALE.find((r) => r.id === id)?.label ?? "Común";
