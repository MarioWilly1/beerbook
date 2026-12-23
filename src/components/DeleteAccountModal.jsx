import React, { useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { AlertIcon, XIcon } from "@primer/octicons-react";
import { supabase } from "../services/supabase";
import { deleteUserStorageFiles } from "../utils/deleteAccountStorage";
import { toastError } from "../utils/toast";
import { useBackClose } from "../hooks/useBackClose";

// K1 — Borrar mi cuenta. Mismo patrón visual de hoja inferior portada a
// document.body que PickerSheet.jsx/ConfirmModal.jsx (position:fixed
// queda atrapado por el transform del carril de NativeSwipeTabs si no se
// porta). El campo "escribe BORRAR" usa la palabra tal cual la define
// t("deleteAccount.confirmWord") — comparación exacta, sensible a mayúsculas,
// igual en los 3 idiomas (cada uno trae su propia palabra).
//
// La función delete_my_account() (ver supabase/migrations/20261223030000)
// SOLO borra filas — por eso acá se borran primero los archivos de Storage
// (deleteUserStorageFiles) y recién después se llama la RPC. Si la RPC
// falla, los archivos ya borrados no se pueden "deshacer", pero la cuenta
// sigue existiendo — se informa con un toast y la persona puede reintentar
// (los buckets ya vacíos simplemente no tienen nada más que borrar la
// segunda vez).
const DeleteAccountModal = ({ userId, onClose }) => {
  const { t } = useTranslation();
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  useBackClose(deleting ? null : onClose);

  const confirmWord = t("deleteAccount.confirmWord");
  const canDelete = confirmText === confirmWord && !deleting;

  const handleDelete = async () => {
    if (!canDelete) return;
    setDeleting(true);
    setError("");

    // No bloquea el paso siguiente aunque algún bucket falle — ver
    // deleteAccountStorage.js (nunca lanza, cuenta los fallos).
    await deleteUserStorageFiles(supabase, userId);

    const { error: rpcError } = await supabase.rpc("delete_my_account");
    if (rpcError) {
      setDeleting(false);
      setError(t("deleteAccount.errorToast"));
      toastError(t("deleteAccount.errorToast"));
      return;
    }

    // Limpia cachés propias (claves "ribeers:*" — ver useUserStats.js,
    // VolumeSelector.jsx) antes de cerrar sesión; el resto del estado de
    // React se pierde solo al re-renderizar NativeApp con session=null.
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith("ribeers:"))
        .forEach((k) => localStorage.removeItem(k));
      sessionStorage.setItem("ribeers:accountDeleted", "1");
    } catch { /* storage no disponible: no es crítico */ }

    await supabase.auth.signOut();
    // No hace falta navegar a mano: NativeApp.jsx ya muestra LoginPage en
    // cuanto session pasa a null (useAuth reacciona al signOut).
  };

  return ReactDOM.createPortal(
    <div onClick={deleting ? undefined : onClose} style={overlayStyle}>
      <div onClick={(e) => e.stopPropagation()} style={panelStyle}>
        <div style={handleStyle} />
        <div style={headerStyle}>
          <span style={titleStyle}>{t("deleteAccount.title")}</span>
          {!deleting && (
            <button onClick={onClose} style={closeBtnStyle} aria-label={t("common.close")}>
              <XIcon size={18} />
            </button>
          )}
        </div>

        <div style={scrollStyle}>
          <p style={introStyle}>{t("deleteAccount.intro")}</p>
          <ul style={listStyle}>
            <li>{t("deleteAccount.bullet1")}</li>
            <li>{t("deleteAccount.bullet2")}</li>
            <li>{t("deleteAccount.bullet3")}</li>
            <li>{t("deleteAccount.bullet4")}</li>
            <li>{t("deleteAccount.bullet5")}</li>
            <li>{t("deleteAccount.bullet6")}</li>
          </ul>

          <div style={warningBoxStyle}>
            <AlertIcon size={16} />
            <span>{t("deleteAccount.cannotUndo")}</span>
          </div>

          <label style={labelStyle}>
            {t("deleteAccount.confirmInstruction", { word: confirmWord })}
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={t("deleteAccount.inputPlaceholder")}
            disabled={deleting}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck="false"
            style={inputStyle}
          />

          {error && <p style={errorStyle}>{error}</p>}
        </div>

        <div style={footerStyle}>
          <button onClick={onClose} disabled={deleting} style={cancelBtnStyle}>
            {t("deleteAccount.cancelBtn")}
          </button>
          <button onClick={handleDelete} disabled={!canDelete} style={{ ...finalBtnStyle, opacity: canDelete ? 1 : 0.5 }}>
            {deleting ? t("deleteAccount.finalBtnLoading") : t("deleteAccount.finalBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)",
  zIndex: 100060, display: "flex", alignItems: "flex-end", justifyContent: "center",
};
const panelStyle = {
  width: "100%", maxWidth: 480, maxHeight: "86dvh", background: "#1c1409",
  borderTopLeftRadius: 24, borderTopRightRadius: 24, border: "1px solid #2e2215", borderBottom: "none",
  display: "flex", flexDirection: "column", boxShadow: "0 -8px 40px rgba(0,0,0,0.5)",
};
const handleStyle = { width: 36, height: 4, borderRadius: 2, background: "#3a2e20", margin: "10px auto 2px", flexShrink: 0 };
const headerStyle = {
  display: "flex", alignItems: "center", justifyContent: "space-between",
  padding: "8px 20px 10px", flexShrink: 0, borderBottom: "1px solid #2e2215",
};
const titleStyle = { fontSize: 16, fontWeight: 700, color: "#f0e4cc", fontFamily: "'Playfair Display', serif" };
const closeBtnStyle = { background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex", padding: 4 };
const scrollStyle = { padding: "16px 20px 4px", overflowY: "auto", flex: 1 };
const introStyle = { margin: "0 0 10px", fontSize: 14, color: "#f0e4cc", fontWeight: 600 };
const listStyle = { margin: "0 0 16px", paddingLeft: 20, fontSize: 13, lineHeight: 1.7, color: "#9a7d62" };
const warningBoxStyle = {
  display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", marginBottom: 20,
  background: "rgba(192,57,43,0.1)", border: "1px solid rgba(192,57,43,0.35)", borderRadius: 10,
  color: "#e5867a", fontSize: 13, fontWeight: 600,
};
const labelStyle = { display: "block", fontSize: 13, color: "#f0e4cc", marginBottom: 8, fontWeight: 600 };
const inputStyle = {
  width: "100%", minHeight: 48, padding: "0 14px", borderRadius: 10, boxSizing: "border-box",
  border: "1px solid #2e2215", background: "#0d0a06", color: "#f0e4cc", fontSize: 15,
  fontWeight: 700, letterSpacing: "0.5px", outline: "none",
};
const errorStyle = { margin: "10px 0 0", fontSize: 12, color: "#e5867a" };
const footerStyle = {
  display: "flex", gap: 10, padding: "12px 20px calc(16px + env(safe-area-inset-bottom, 0px))",
  borderTop: "1px solid #2e2215", flexShrink: 0,
};
const cancelBtnStyle = {
  flex: 1, minHeight: 48, borderRadius: 10, border: "1px solid #2e2215", background: "none",
  color: "#9a7d62", fontWeight: 700, fontSize: 14, cursor: "pointer",
};
const finalBtnStyle = {
  flex: 1.4, minHeight: 48, borderRadius: 10, border: "none",
  background: "#8b3a2e", color: "#f7ecd2", fontWeight: 700, fontSize: 14, cursor: "pointer",
};

export default DeleteAccountModal;
