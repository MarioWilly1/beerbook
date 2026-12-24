import React from "react";
import { useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useConversations } from "../hooks/useConversations";
import { useBlockedUsers } from "../hooks/useBlockedUsers";
import NativePullToRefresh from "../components/NativePullToRefresh";
import Avatar from "../components/Avatar";
import { CommentDiscussionIcon } from "@primer/octicons-react";
import { SkeletonRow } from "../components/ui/Skeleton";

function formatTime(ts) {
  if (!ts) return "";
  const d    = new Date(ts);
  const now  = new Date();
  const diff = now - d;
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days === 0) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (days < 7)  return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

// G2: `header` — la fila de pestañas Feed/Amigos/Chat de Social.js — entra
// DENTRO de este NativePullToRefresh para que viaje con el contenido.
const Chats = ({ header }) => {
  const { t }                   = useTranslation();
  const navigate                = useNavigate();
  const { conversations: rawConversations, loading, reload } = useConversations();
  const { isBlocked } = useBlockedUsers();
  // M1 — oculta conversaciones 1-a-1 con alguien que bloqueé. `other_user_id`
  // es null en el chat grupal de Taberna (no aplica, ese nunca se oculta).
  const conversations = rawConversations.filter((c) => !c.other_user_id || !isBlocked(c.other_user_id));

  if (loading) {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        {header}
        <div style={listStyle}>
          <SkeletonRow /><SkeletonRow /><SkeletonRow />
        </div>
      </div>
    );
  }

  return (
    <NativePullToRefresh onRefresh={reload}>
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {header}
      <h2 style={{ margin: "0 0 4px", fontFamily: "'Playfair Display', serif", color: "#f0e4cc", display: "flex", alignItems: "center", gap: 8 }}>
        <CommentDiscussionIcon size={20} /> {t("chat.title")}
      </h2>
      <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 24px" }}>
        {t("chat.subtitle")}
      </p>
      {conversations.length === 0 ? (
        <div style={emptyStyle}>
          <span style={{ color: "#9a7d62" }}><CommentDiscussionIcon size={40} /></span>
          <p style={{ margin: "12px 0 0", fontWeight: 600, color: "#f0e4cc" }}>{t("chat.empty")}</p>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9a7d62" }}>{t("chat.emptyHint")}</p>
        </div>
      ) : (
        <div style={listStyle}>
          {conversations.map((conv) => (
            <ConvRow
              key={conv.conversation_id}
              conv={conv}
              onClick={conv.other_username ? () => navigate(`/chats/${conv.conversation_id}`) : undefined}
              t={t}
            />
          ))}
        </div>
      )}
    </div>
    </NativePullToRefresh>
  );
};

const ConvRow = ({ conv, onClick, t }) => {
  const hasUnread = Number(conv.unread_count) > 0;
  let preview = "";
  if (conv.last_message) {
    if (conv.last_message_type === "photo") {
      preview = t("chat.lastMessagePhoto");
    } else if (conv.last_message_type === "beer") {
      preview = t("chat.lastMessageBeer");
    } else if (conv.last_message_type === "story_reply") {
      try {
        const d = JSON.parse(conv.last_message);
        preview = d.text || t("chat.lastMessageStoryReply");
      } catch { preview = t("chat.lastMessageStoryReply"); }
    } else {
      preview = conv.last_message;
    }
    if (preview.length > 60) preview = preview.slice(0, 60) + "…";
  } else {
    preview = t("chat.noMessages");
  }

  // Cuenta borrada — ver Chats.js arriba y el comentario en Avatar.jsx.
  // Sin perfil al otro lado no hay nada que abrir (ni DM, ni ficha), así
  // que la fila no es pulsable.
  const isUnknown = !conv.other_username;

  // C3: avatar y nombre tocables → perfil de esa persona, sin disparar
  // también la navegación a la conversación (stopPropagation) — nunca en
  // "Cuenta eliminada" (isUnknown), no hay perfil al que ir. Envueltos
  // cada uno por separado (no todo el bloque) para no tocar el layout
  // original (nombre en línea con la hora, avatar fuera de ese flex).
  const profileLinkProps = isUnknown ? null : {
    to: `/perfil/${conv.other_user_id}`,
    onClick: (e) => e.stopPropagation(),
    style: { textDecoration: "none", display: "flex" },
  };
  const avatarEl = <Avatar avatarUrl={conv.other_avatar_url} nombre={conv.other_username || "?"} size={44} unknown={isUnknown} />;
  const nameEl = (
    <span style={{
      fontWeight: isUnknown ? 400 : hasUnread ? 700 : 600,
      color: isUnknown ? "#9a7d62" : "#f0e4cc",
      fontStyle: isUnknown ? "italic" : "normal",
      fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
    }}>
      {conv.other_username || t("chat.unknownUser")}
    </span>
  );

  return (
    <div onClick={onClick} style={{ ...rowStyle, cursor: isUnknown ? "default" : "pointer" }}>
      {profileLinkProps ? <Link {...profileLinkProps}>{avatarEl}</Link> : avatarEl}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
          {profileLinkProps ? <Link {...profileLinkProps} style={{ ...profileLinkProps.style, minWidth: 0, overflow: "hidden" }}>{nameEl}</Link> : nameEl}
          <span style={{ fontSize: 11, color: "#9a7d62", flexShrink: 0, marginLeft: 8 }}>
            {formatTime(conv.last_message_at)}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{
            fontSize: 13,
            color: hasUnread ? "#d4af37" : "#9a7d62",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            fontWeight: hasUnread ? 600 : 400,
            flex: 1,
          }}>
            {preview}
          </span>
          {hasUnread && (
            <span style={unreadBadge}>{conv.unread_count > 9 ? "9+" : conv.unread_count}</span>
          )}
        </div>
      </div>
    </div>
  );
};

const listStyle   = { background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, overflow: "hidden" };
const rowStyle    = {
  display: "flex", alignItems: "center", gap: 12, padding: "12px 16px",
  cursor: "pointer", borderBottom: "1px solid #2e2215", transition: "background 0.15s",
};
const emptyStyle  = { textAlign: "center", padding: "60px 20px", background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12 };
const unreadBadge = {
  background: "#d4af37", color: "#0d0a06", borderRadius: "50%", minWidth: 20, height: 20,
  fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", padding: "0 4px", flexShrink: 0,
};

export default Chats;
