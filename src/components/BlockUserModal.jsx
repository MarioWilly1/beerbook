import React, { useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { useBackClose } from "../hooks/useBackClose";
import { blockUser } from "../hooks/useBlockedUsers";
import { toastError } from "../utils/toast";

// M1 — confirmación antes de bloquear, mismo patrón visual portado a
// document.body que ConfirmModal.jsx (necesario: esta pantalla vive dentro
// de NativeSwipeTabs, un ancestro con transform rompe position:fixed si no
// se porta). Texto literal pedido por Mario, sin revelar nada más.
const BlockUserModal = ({ userId, username, onClose, onBlocked }) => {
  const { t } = useTranslation();
  const [blocking, setBlocking] = useState(false);

  useBackClose(blocking ? null : onClose);

  const handleBlock = async () => {
    if (blocking) return;
    setBlocking(true);
    const { error } = await blockUser(userId);
    setBlocking(false);
    if (error) {
      toastError(t("block.error"));
      return;
    }
    onBlocked();
  };

  return ReactDOM.createPortal(
    <div onClick={blocking ? undefined : onClose} style={overlayStyle}>
      <div onClick={(e) => e.stopPropagation()} style={panelStyle}>
        <p style={titleStyle}>{t("block.confirmTitle", { nombre: username })}</p>
        <p style={bodyStyle}>{t("block.confirmBody")}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button onClick={onClose} disabled={blocking} style={cancelBtnStyle}>
            {t("block.cancelBtn")}
          </button>
          <button onClick={handleBlock} disabled={blocking} style={{ ...blockBtnStyle, opacity: blocking ? 0.6 : 1 }}>
            {blocking ? t("block.blocking") : t("block.confirmBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const overlayStyle = {
  position: "fixed", inset: 0, zIndex: 100070,
  background: "rgba(5,4,3,0.82)",
  display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
};
const panelStyle = {
  width: "100%", maxWidth: 380,
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: "22px 20px",
};
const titleStyle = { margin: "0 0 8px", fontSize: 15, fontWeight: 700, color: "#f0e4cc" };
const bodyStyle = { margin: "0 0 18px", fontSize: 13, color: "#9a7d62", lineHeight: 1.5 };
const cancelBtnStyle = {
  minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid #2e2215",
  background: "none", color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer",
};
const blockBtnStyle = {
  minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid #8b2020",
  background: "rgba(139,32,32,0.2)", color: "#e5867a", fontSize: 13, fontWeight: 700, cursor: "pointer",
};

export default BlockUserModal;
