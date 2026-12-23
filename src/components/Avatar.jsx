import React, { useState } from "react";
import { PersonIcon } from "@primer/octicons-react";
import { T } from "../theme";

const PALETTE = ["#b8941f", "#2ecc71", "#3498db", "#9b59b6", "#e07b39"];

// `unknown` — cuenta borrada o sin perfil resuelto (ver Chats.js: cuando
// get_my_conversations() no encuentra fila en profiles para el otro
// participante). Antes caía en el mismo fallback que un usuario real sin
// foto (inicial "?" con color del PALETTE) — indistinguible a simple
// vista de cualquier otro avatar. Silueta neutra en vez de inicial.
const Avatar = ({ avatarUrl, nombre, size = 40, unknown = false }) => {
  const [imgError, setImgError] = useState(false);

  const initial = (nombre || "?")[0].toUpperCase();
  const color   = PALETTE[initial.charCodeAt(0) % PALETTE.length];

  const base = {
    width: size, height: size, borderRadius: "50%", flexShrink: 0,
  };

  if (unknown) {
    return (
      <div style={{
        ...base, background: T.surfaceHigh, color: T.textMuted,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <PersonIcon size={Math.round(size * 0.55)} />
      </div>
    );
  }

  if (avatarUrl && !imgError) {
    return (
      <img
        src={avatarUrl}
        alt={nombre || "avatar"}
        onError={() => setImgError(true)}
        style={{ ...base, objectFit: "cover", background: "#f0ece4" }}
      />
    );
  }

  return (
    <div style={{
      ...base,
      background: color,
      color: "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 700,
      fontSize: Math.round(size * 0.4),
    }}>
      {initial}
    </div>
  );
};

export default Avatar;
