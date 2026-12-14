import { T } from "../../theme";

// Grupo de pestañas segmentadas — generaliza los varios tab-bar hechos a
// mano por toda la app (La Barra, Taberna, Bitácora, Configuración: cada
// uno con su propio estilo ligeramente distinto). Un solo componente,
// dos variantes:
//   - "full"    primer nivel de navegación dentro de una pantalla: los
//               segmentos reparten el ancho disponible a partes iguales.
//   - "compact" niveles internos/anidados: cada segmento mide lo que
//               necesita su contenido, en fila con separación.
// En ambas variantes: recuadro con fondo propio, borde dorado solo en el
// segmento activo, 40px de alto mínimo (objetivo táctil accesible).
const SegmentedTabs = ({ items, value, onChange, variant = "full", style }) => (
  <div
    role="tablist"
    style={{
      // "compact" se ajusta a su contenido (inline-flex) — no tiene
      // sentido que ocupe todo el ancho en un nivel anidado (ej.
      // Cervezas|Copas dentro de Colección); "full" sigue repartiendo
      // el ancho disponible entre sus segmentos.
      display: variant === "full" ? "flex" : "inline-flex",
      gap: 6,
      padding: 4,
      borderRadius: 12,
      background: T.surface,
      border: `1px solid ${T.border}`,
      ...style,
    }}
  >
    {items.map(({ id, label, Icon }) => {
      const active = id === value;
      return (
        <button
          key={id}
          role="tab"
          aria-selected={active}
          onClick={() => onChange(id)}
          style={{
            flex: variant === "full" ? 1 : "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            minHeight: 40,
            padding: variant === "full" ? "8px 10px" : "8px 16px",
            borderRadius: 9,
            border: active ? `1px solid ${T.gold}` : "1px solid transparent",
            background: active ? "rgba(212,175,55,0.12)" : "transparent",
            color: active ? T.gold : T.textSub,
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          {Icon && <Icon size={14} />}
          {label}
        </button>
      );
    })}
  </div>
);

export default SegmentedTabs;
