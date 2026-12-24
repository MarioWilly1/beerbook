import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import Avatar from "./Avatar";
import ConfirmModal from "./ConfirmModal";
import { fetchBlockedProfiles, unblockUser } from "../hooks/useBlockedUsers";

// M1.5 — lista de "Usuarios bloqueados" dentro de Configuración > Privacidad,
// mismo patrón que HiddenStoriesManager.jsx/HiddenEntriesManager.jsx
// (manager inline, no una pantalla aparte). Cuenta borrada: el bloqueo sigue
// existiendo aunque el perfil ya no — se muestra con un nombre genérico en
// vez de romper la fila, y se puede desbloquear igual para dejar la lista
// limpia.
const BlockedUsersManager = () => {
  const { t } = useTranslation();
  const [blocked, setBlocked]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [unblocking, setUnblocking] = useState(null); // userId en transición
  const [confirmTarget, setConfirmTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setBlocked(await fetchBlockedProfiles());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUnblock = async () => {
    const target = confirmTarget;
    setConfirmTarget(null);
    setUnblocking(target.id);
    await unblockUser(target.id);
    setBlocked((prev) => prev.filter((u) => u.id !== target.id));
    setUnblocking(null);
  };

  if (loading) {
    return <p style={{ color: "#9a7d62", fontSize: 13, margin: 0 }}>{t("settings.privacy.blockedUsers.loading")}</p>;
  }

  if (blocked.length === 0) {
    return (
      <div style={emptyStyle}>
        <p style={{ color: "#9a7d62", fontSize: 13, margin: 0, lineHeight: 1.5 }}>
          {t("settings.privacy.blockedUsers.empty")}
        </p>
      </div>
    );
  }

  return (
    <div>
      {blocked.map((user) => (
        <div key={user.id} style={rowStyle}>
          <Avatar avatarUrl={user.avatar_url} nombre={user.username || "?"} size={36} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: user.username ? "#f0e4cc" : "#9a7d62", marginLeft: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontStyle: user.username ? "normal" : "italic" }}>
            {user.username || t("settings.privacy.blockedUsers.deletedAccount")}
          </span>
          <button
            onClick={() => setConfirmTarget(user)}
            disabled={!!unblocking}
            style={{ ...unblockBtnStyle, opacity: unblocking === user.id ? 0.5 : 1 }}
          >
            {t("settings.privacy.blockedUsers.unblockBtn")}
          </button>
        </div>
      ))}

      {confirmTarget && (
        <ConfirmModal
          title={t("settings.privacy.blockedUsers.unblockBtn")}
          message={t("settings.privacy.blockedUsers.confirmUnblock", { nombre: confirmTarget.username || t("settings.privacy.blockedUsers.deletedAccount") })}
          confirmLabel={t("settings.privacy.blockedUsers.unblockBtn")}
          cancelLabel={t("perfilHub.cancel")}
          onConfirm={handleUnblock}
          onCancel={() => setConfirmTarget(null)}
        />
      )}
    </div>
  );
};

const rowStyle = { display: "flex", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #2e2215" };
const unblockBtnStyle = {
  minHeight: 36, padding: "0 14px", borderRadius: 20, flexShrink: 0,
  border: "1px solid #2e2215", background: "#2a1e0f", color: "#9a7d62",
  fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
};
const emptyStyle = { padding: "14px 16px", background: "#1c1409", borderRadius: 8, border: "1px solid #2e2215" };

export default BlockedUsersManager;
