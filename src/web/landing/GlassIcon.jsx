// Vaso de cerveza en SVG puro — icono compartido por varias secciones de
// la portada (sin fotos, sin capturas).
const GlassIcon = ({ color, glow = false, className = "", style }) => (
  <svg
    viewBox="0 0 24 32"
    className={`glass-icon ${className}`.trim()}
    style={{ overflow: "visible", filter: glow ? `drop-shadow(0 0 14px ${color})` : undefined, ...style }}
    aria-hidden="true"
  >
    <path
      d="M5 2h14l-2 24a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2Z"
      fill="none"
      stroke={color}
      strokeWidth="1.6"
      style={{ transition: "stroke 0.4s ease" }}
    />
    <path d="M5.8 10h12.4" stroke={color} strokeWidth="1.2" opacity="0.6" />
    <rect x="6.6" y="10.6" width="10.8" height="15" fill={color} opacity="0.22" style={{ transition: "fill 0.4s ease" }} />
  </svg>
);

export default GlassIcon;
