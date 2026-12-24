import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { useFriends } from "../hooks/useFriends";
import { useBlockedUsers } from "../hooks/useBlockedUsers";
import NativePullToRefresh from "../components/NativePullToRefresh";
import { checkSocialAchievements } from "../utils/achievements";
import { useUserStats } from "../hooks/useUserStats";
import Avatar from "../components/Avatar";
import InlineError from "../components/InlineError";
import ConfirmModal from "../components/ConfirmModal";
import { toastAchievements } from "../utils/toast";
import { useDM } from "../hooks/useDM";
import { CommentIcon, SearchIcon, TrashIcon, PeopleIcon } from "@primer/octicons-react";
import Button from "../components/ui/Button";
import { T } from "../theme";
import { SkeletonRow } from "../components/ui/Skeleton";

// C3: avatar + nombre tocables en cada fila → perfil de ese usuario.
// Envuelve los dos juntos en un único Link (misma área táctil para
// ambos) sin tocar el resto de la fila (botones de acción siguen fuera).
const UserLink = ({ userId, children }) => (
  <Link to={`/perfil/${userId}`} style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textDecoration: "none", color: "inherit" }}>
    {children}
  </Link>
);

// G2: `header` — la fila de pestañas Feed/Amigos/Chat de Social.js — entra
// DENTRO de este NativePullToRefresh para que viaje con el contenido.
const Amigos = ({ header }) => {
  const { t } = useTranslation();
  const { openDM } = useDM();
  const {
    friends: rawFriends, sentRequests: rawSentRequests, receivedRequests: rawReceivedRequests,
    loading, error, refetch, sendRequest, acceptRequest, rejectRequest, removeFriend,
  } = useFriends();
  const { isBlocked } = useBlockedUsers();
  // M1 — red de seguridad cliente (bloquear ya rompe amistad/solicitudes
  // server-side, esto cubre el instante entre bloquear y el próximo refetch).
  const friends          = rawFriends.filter((f) => !isBlocked(f.id));
  const sentRequests     = rawSentRequests.filter((f) => !isBlocked(f.id));
  const receivedRequests = rawReceivedRequests.filter((f) => !isBlocked(f.id));
  const { refetch: refetchStats } = useUserStats();
  const [searchTerm, setSearchTerm]     = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching]       = useState(false);
  const [actionMsg, setActionMsg]       = useState("");
  const [removeTarget, setRemoveTarget] = useState(null);

  const handleSearch = async () => {
    if (!searchTerm.trim()) return;
    setSearching(true);
    const { data } = await supabase.rpc("search_users", { search_term: searchTerm.trim() });
    // M1 — no mostrar en resultados de búsqueda a quien bloqueé.
    setSearchResults((data || []).filter((u) => !isBlocked(u.id)));
    setSearching(false);
  };

  const handleKeyDown = (e) => { if (e.key === "Enter") handleSearch(); };

  const getUserStatus = (userId) => {
    if (friends.some((f) => f.id === userId))          return "friend";
    if (sentRequests.some((r) => r.id === userId))     return "sent";
    if (receivedRequests.some((r) => r.id === userId)) return "received";
    return "none";
  };

  const handleSend = async (userId) => {
    const { error } = await sendRequest(userId);
    // M1 — mensaje amable sin revelar un bloqueo entre medio.
    flash(error ? t("block.sendFailedGeneric") : t("friends.requestSent"));
  };

  const handleAccept = async (fromUserId) => {
    await acceptRequest(fromUserId);
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const newAch = await checkSocialAchievements(session.user.id);
      if (newAch.length > 0) {
        toastAchievements(newAch);
        refetchStats();
      }
    }
    flash(t("friends.nowFriends"));
  };

  const handleReject = async (fromUserId) => {
    await rejectRequest(fromUserId);
    flash(t("friends.requestRejected"));
  };

  const handleRemove = (friendId) => setRemoveTarget(friendId);

  const confirmRemove = async () => {
    const friendId = removeTarget;
    setRemoveTarget(null);
    await removeFriend(friendId);
    flash(t("friends.friendRemoved"));
  };

  const flash = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(""), 3000);
  };

  if (loading) {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        {header}
        <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
          <SkeletonRow /><SkeletonRow /><SkeletonRow />
        </div>
      </div>
    );
  }

  return (
    <NativePullToRefresh onRefresh={() => refetch({ silent: true })}>
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {header}
      <h2 style={{ margin: "0 0 4px", display: "flex", alignItems: "center", gap: 8 }}>
        <PeopleIcon size={20} /> {t("friends.title")}
      </h2>
      <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 24px" }}>
        {t("friends.count", { count: friends.length })}
      </p>
      {error && <InlineError onRetry={refetch} stale={friends.length > 0} />}

      {actionMsg && <div style={flashStyle}>{actionMsg}</div>}

      {/* Solicitudes recibidas */}
      {receivedRequests.length > 0 && (
        <section style={sectionStyle}>
          <h3 style={sectionTitle}>
            {t("friends.receivedRequests")}
            <span style={badgeStyle}>{receivedRequests.length}</span>
          </h3>
          {receivedRequests.map((req) => (
            <div key={req.id} style={rowStyle}>
              <UserLink userId={req.id}>
                <Avatar avatarUrl={req.avatar_url} nombre={req.username} size={36} />
                <span style={usernameStyle}>{req.username}</span>
              </UserLink>
              <button onClick={() => handleAccept(req.id)} style={btnGreen}>{t("friends.accept")}</button>
              <button onClick={() => handleReject(req.id)} style={btnGray}>{t("friends.reject")}</button>
            </div>
          ))}
        </section>
      )}

      {/* Buscador */}
      <section style={sectionStyle}>
        <h3 style={sectionTitle}>{t("friends.searchTitle")}</h3>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            type="text" value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("friends.searchPlaceholder")}
            style={inputStyle}
          />
          <Button onClick={handleSearch} disabled={searching} style={{ flexShrink: 0, padding: "0 14px" }}>
            {searching ? "..." : <><SearchIcon size={14} /> {t("friends.searchBtn")}</>}
          </Button>
        </div>

        {searchResults.length === 0 && searchTerm && !searching && (
          <p style={{ color: "#9a7d62", fontSize: 13 }}>{t("friends.noResults", { term: searchTerm })}</p>
        )}

        {searchResults.map((user) => {
          const status = getUserStatus(user.id);
          return (
            <div key={user.id} style={rowStyle}>
              <UserLink userId={user.id}>
                <Avatar avatarUrl={user.avatar_url} nombre={user.username} size={36} />
                <span style={usernameStyle}>{user.username}</span>
              </UserLink>
              {status === "friend"   && <span style={chipGreen}>✓ {t("friends.statusFriends")}</span>}
              {status === "sent"     && <span style={chipGray}>{t("friends.statusSent")}</span>}
              {status === "received" && <button onClick={() => handleAccept(user.id)} style={btnGreen}>{t("friends.accept")}</button>}
              {status === "none"     && <button onClick={() => handleSend(user.id)} style={btnGold}>{t("friends.addBtn")}</button>}
            </div>
          );
        })}
      </section>

      {/* Mis amigos */}
      <section style={sectionStyle}>
        <h3 style={sectionTitle}>{t("friends.myFriends")}</h3>
        {error && friends.length === 0 ? null : friends.length === 0 ? (
          <div style={emptyStyle}>
            <span style={{ color: "#9a7d62" }}><PeopleIcon size={32} /></span>
            <p style={{ margin: "10px 0 0", fontSize: 13, color: "#9a7d62" }}>{t("friends.empty")}</p>
          </div>
        ) : (
          friends.map((f) => (
            <div key={f.id} style={rowStyle}>
              <UserLink userId={f.id}>
                <Avatar avatarUrl={f.avatar_url} nombre={f.username} size={36} />
                <span style={usernameStyle}>{f.username}</span>
              </UserLink>
              {/* C2c: cuadrados e idénticos (44×44, mismo borde y radio),
                  alineados a la derecha — "eliminar" discreta (sin texto,
                  solo icono con title/aria-label), el rojo pleno se
                  reserva para la confirmación (ConfirmModal, danger) que
                  sigue abriéndose antes de borrar nada. */}
              <button onClick={() => openDM(f.id)} style={squareBtnStyle} title={t("friends.sendMessage")} aria-label={t("friends.sendMessage")}>
                <CommentIcon size={16} />
              </button>
              <button onClick={() => handleRemove(f.id)} style={{ ...squareBtnStyle, color: T.textMuted }} title={t("friends.removeBtn")} aria-label={t("friends.removeBtn")}>
                <TrashIcon size={16} />
              </button>
            </div>
          ))
        )}
      </section>

      {/* Solicitudes enviadas */}
      {sentRequests.length > 0 && (
        <section style={{ ...sectionStyle, opacity: 0.7 }}>
          <h3 style={sectionTitle}>{t("friends.sentRequests", { count: sentRequests.length })}</h3>
          {sentRequests.map((r) => (
            <div key={r.id} style={rowStyle}>
              <UserLink userId={r.id}>
                <Avatar avatarUrl={r.avatar_url} nombre={r.username} size={36} />
                <span style={usernameStyle}>{r.username}</span>
              </UserLink>
              <span style={chipGray}>{t("friends.pending")}</span>
            </div>
          ))}
        </section>
      )}

      {removeTarget && (
        <ConfirmModal
          title={t("friends.removeBtn")}
          message={t("friends.confirmRemove")}
          confirmLabel={t("friends.removeBtn")}
          cancelLabel={t("perfilHub.cancel")}
          danger
          onConfirm={confirmRemove}
          onCancel={() => setRemoveTarget(null)}
        />
      )}
    </div>
    </NativePullToRefresh>
  );
};

const sectionStyle = { background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: "16px 20px", marginBottom: 20 };
const emptyStyle   = { textAlign: "center", padding: "32px 20px" };
const sectionTitle = { margin: "0 0 14px", fontSize: 15, fontWeight: 700, color: "#f0e4cc", display: "flex", alignItems: "center", gap: 8, fontFamily: "'Playfair Display', serif" };
const rowStyle     = { display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderBottom: "1px solid #2e2215" };
// C2b: sin minWidth:0 + overflow + ellipsis, un username largo no se
// recortaba — estiraba toda la fila (flex:1 por sí solo no basta, un
// flex item no encoge por debajo del ancho de su propio contenido) y
// con eso la tarjeta/página entera, descuadrando a la derecha.
const usernameStyle = {
  flex: 1, minWidth: 0, fontWeight: 600, color: "#f0e4cc",
  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
};
const inputStyle   = { flex: 1, minWidth: 0, padding: "8px 12px", border: "1px solid #2e2215", borderRadius: 8, fontSize: 14, background: "#2a1e0f", color: "#f0e4cc" };
const flashStyle   = { background: "#0f2a18", border: "1px solid #2a6b3a", borderRadius: 8, padding: "10px 16px", marginBottom: 16, fontSize: 14, color: "#2a6b3a" };
const badgeStyle   = { background: "#8b2020", color: "#f0e4cc", borderRadius: "50%", fontSize: 11, fontWeight: 700, width: 20, height: 20, display: "inline-flex", alignItems: "center", justifyContent: "center" };
const chipGreen    = { fontSize: 12, color: "#2a6b3a", fontWeight: 600, background: "#0f2a18", padding: "3px 10px", borderRadius: 20 };
const chipGray     = { fontSize: 12, color: "#9a7d62", background: "#2a1e0f", padding: "3px 10px", borderRadius: 20 };
const btnGold      = { padding: "6px 14px", background: "#d4af37", color: "#0d0a06", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" };
const btnGreen     = { padding: "6px 14px", background: "#2a6b3a", color: "#f0e4cc", border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" };
const btnGray      = { padding: "6px 14px", background: "#2a1e0f", color: "#9a7d62", border: "1px solid #2e2215", borderRadius: 8, fontWeight: 600, fontSize: 13, cursor: "pointer" };
const squareBtnStyle = {
  width: 44, height: 44, flexShrink: 0, padding: 0,
  background: "#1c1409", color: "#d4af37", border: "1px solid #2e2215", borderRadius: 8,
  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
};

export default Amigos;
