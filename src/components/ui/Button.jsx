import { T } from "../../theme";

// Botón compartido — cuatro variantes, todas con 44px de alto mínimo
// (objetivo táctil accesible, mayor que los 40px de SegmentedTabs porque
// un botón suele ser la acción principal de su contexto).
const VARIANTS = {
  primary: {
    background: T.gold,
    color: T.bg,
    border: "none",
  },
  secondary: {
    background: "transparent",
    color: T.text,
    border: `1px solid ${T.border}`,
  },
  text: {
    background: "transparent",
    color: T.gold,
    border: "none",
    padding: "0 4px",
  },
  danger: {
    background: T.errorBg,
    color: T.errorText,
    border: `1px solid ${T.error}`,
  },
};

const Button = ({ variant = "primary", disabled, style, children, ...rest }) => {
  const v = VARIANTS[variant] || VARIANTS.primary;
  return (
    <button
      disabled={disabled}
      style={{
        minHeight: variant === "text" ? "auto" : 44,
        padding: variant === "text" ? "8px 4px" : "0 20px",
        borderRadius: variant === "text" ? 0 : 10,
        fontSize: 14,
        fontWeight: 700,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        textDecoration: variant === "text" ? "underline" : "none",
        textDecorationColor: variant === "text" ? T.textMuted : undefined,
        ...v,
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

export default Button;
