import React from "react";

// Espacio irrompible — ver por qué más abajo, junto al span que lo usa.
const NBSP = String.fromCharCode(160);

// Meta de tarjeta (estilo · país · grado) en una sola línea. El país (y el
// grado) NUNCA deben recortarse — solo el estilo puede perder texto con
// elipsis si no entra. Por eso van en spans separados dentro de un flex
// row: el del estilo puede encoger (minWidth:0 + flexShrink), el del resto
// no (flexShrink:0). Antes todo iba en un único <p> con ellipsis por
// whiteSpace:nowrap, que podía recortar el país igual que el estilo.
const CardMeta = ({ estilo, country, alcohol, style }) => {
  const fixed = [country, alcohol].filter(Boolean).join(" · ");
  if (!estilo && !fixed) return null;

  return (
    <p style={{ display: "flex", margin: 0, overflow: "hidden", whiteSpace: "nowrap", ...style }}>
      {estilo && (
        <span style={{
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          minWidth: 0, flexShrink: 1,
        }}>
          {estilo}
        </span>
      )}
      {fixed && (
        <span style={{ flexShrink: 0, whiteSpace: "nowrap" }}>
          {/* Un espacio normal al principio del contenido de un flex item
              se recorta (misma regla de colapso de blancos que al final
              de una línea) — se veía "Lager· ES" pegado, sin hueco antes
              del "·". NBSP no se recorta. */}
          {estilo ? `${NBSP}· ` : ""}{fixed}
        </span>
      )}
    </p>
  );
};

export default CardMeta;
