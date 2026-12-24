import React, { useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { CheckIcon, XIcon } from "@primer/octicons-react";
import { supabase } from "../services/supabase";
import { useBackClose } from "../hooks/useBackClose";
import BlockUserModal from "./BlockUserModal";

// M2/M3 — denunciar un perfil (y sus campos concretos) o un mensaje de
// chat, ambos caen en `user_reports`. Un solo componente para no duplicar
// el flujo (motivo + texto opcional + ofrecer bloquear después) — lo que
// cambia entre los dos casos es la lista de motivos y si hay `messageId`.
//
// `reasons`: [{ value, labelKey, context }] — `context` es el valor real
// que se guarda en user_reports.context (puede ser más específico que
// "perfil": nombre/avatar/bio, según qué motivo se elija).
const PROFILE_REASONS = [
  { value: "nombre",      labelKey: "report.reasonName",       context: "nombre" },
  { value: "foto",        labelKey: "report.reasonAvatar",      context: "avatar" },
  { value: "bio",         labelKey: "report.reasonBio",         context: "bio" },
  { value: "acoso_spam",  labelKey: "report.reasonHarassment",  context: "perfil" },
  { value: "otro",        labelKey: "report.reasonOther",       context: "perfil" },
];
const MESSAGE_REASONS = [
  { value: "inapropiado", labelKey: "report.reasonMessageInappropriate", context: "mensaje" },
  { value: "acoso_spam",  labelKey: "report.reasonHarassment",           context: "mensaje" },
  { value: "otro",        labelKey: "report.reasonOther",                context: "mensaje" },
];

const ReportUserModal = ({ reportedId, reportedUsername, kind, messageId, onClose }) => {
  const { t } = useTranslation();
  const reasons = kind === "mensaje" ? MESSAGE_REASONS : PROFILE_REASONS;
  const [reasonValue, setReasonValue] = useState(reasons[0].value);
  const [text, setText]       = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError]     = useState("");
  const [done, setDone]       = useState(false);
  const [showBlock, setShowBlock] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useBackClose(sending ? null : onClose);

  const selectedReason = reasons.find((r) => r.value === reasonValue) || reasons[0];

  const handleSubmit = async () => {
    if (sending || done) return; // doble pulsación
    setSending(true);
    setError("");

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setSending(false); return; }

    const label = t(selectedReason.labelKey);
    const reason = (text.trim() ? `${label}: ${text.trim()}` : label).slice(0, 300);

    const { error: err } = await supabase.from("user_reports").insert({
      reporter_id: session.user.id,
      reported_id: reportedId,
      context: selectedReason.context,
      message_id: kind === "mensaje" ? messageId : null,
      reason,
    });

    setSending(false);
    if (err) {
      setError(t("report.error"));
      return;
    }
    setDone(true);
  };

  return ReactDOM.createPortal(
    <div onClick={sending ? undefined : onClose} style={overlayStyle}>
      <div onClick={(e) => e.stopPropagation()} style={panelStyle}>
        {done ? (
          <>
            <p style={doneTitleStyle}><CheckIcon size={16} /> {t("report.sent")}</p>
            {!blocked && (
              <button onClick={() => setShowBlock(true)} style={blockOfferBtnStyle}>
                {t("report.alsoBlock", { nombre: reportedUsername })}
              </button>
            )}
            <button onClick={onClose} style={{ ...cancelBtnStyle, width: "100%", marginTop: 10 }}>
              {t("report.close")}
            </button>
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
              <p style={titleStyle}>{kind === "mensaje" ? t("report.titleMessage") : t("report.titleProfile")}</p>
              <button onClick={onClose} style={closeBtnStyle} aria-label={t("common.close")}>
                <XIcon size={18} />
              </button>
            </div>
            <p style={subtitleStyle}>{t("report.subtitle", { nombre: reportedUsername })}</p>

            <label style={labelStyle}>{t("report.reasonLabel")}</label>
            <div style={reasonListStyle}>
              {reasons.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setReasonValue(r.value)}
                  style={{ ...reasonBtnStyle, ...(reasonValue === r.value ? reasonBtnActiveStyle : {}) }}
                >
                  {t(r.labelKey)}
                </button>
              ))}
            </div>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 300))}
              maxLength={300}
              rows={3}
              placeholder={t("report.textPlaceholder")}
              style={textareaStyle}
            />
            <div style={{ fontSize: 11, color: "#9a7d62", textAlign: "right", margin: "2px 0 12px" }}>
              {text.length}/300
            </div>

            {error && <p style={{ margin: "0 0 12px", fontSize: 12, color: "#c0392b" }}>{error}</p>}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button onClick={onClose} disabled={sending} style={cancelBtnStyle}>
                {t("report.cancelBtn")}
              </button>
              <button onClick={handleSubmit} disabled={sending} style={{ ...submitBtnStyle, opacity: sending ? 0.6 : 1 }}>
                {sending ? "…" : t("report.submitBtn")}
              </button>
            </div>
          </>
        )}
      </div>

      {showBlock && (
        <BlockUserModal
          userId={reportedId}
          username={reportedUsername}
          onClose={() => setShowBlock(false)}
          onBlocked={() => { setShowBlock(false); setBlocked(true); }}
        />
      )}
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
  width: "100%", maxWidth: 400,
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: "20px 20px 18px", maxHeight: "85dvh", overflowY: "auto",
};
const titleStyle = { margin: 0, fontSize: 15, fontWeight: 700, color: "#f0e4cc" };
const subtitleStyle = { margin: "0 0 14px", fontSize: 13, color: "#9a7d62" };
const closeBtnStyle = { background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex", padding: 4, flexShrink: 0 };
const labelStyle = {
  display: "block", fontSize: 11, fontWeight: 700, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 8,
};
const reasonListStyle = { display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 };
const reasonBtnStyle = {
  textAlign: "left", minHeight: 44, padding: "0 14px", borderRadius: 10,
  border: "1px solid #2e2215", background: "#2a1e0f", color: "#9a7d62",
  fontSize: 13.5, fontWeight: 600, cursor: "pointer",
};
const reasonBtnActiveStyle = { border: "1px solid #d4af37", background: "rgba(212,175,55,0.12)", color: "#d4af37" };
const textareaStyle = {
  width: "100%", boxSizing: "border-box", padding: "10px 12px",
  border: "1.5px solid #2e2215", borderRadius: 10, fontSize: 13.5,
  outline: "none", background: "#2a1e0f", color: "#f0e4cc", resize: "none",
  fontFamily: "inherit",
};
const cancelBtnStyle = {
  minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid #2e2215",
  background: "none", color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer",
};
const submitBtnStyle = {
  minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid #d4af3788",
  background: "#d4af371e", color: "#f0e4cc", fontSize: 13, fontWeight: 700, cursor: "pointer",
};
const doneTitleStyle = {
  margin: "0 0 16px", fontSize: 14, color: "#f0e4cc", fontWeight: 600,
  display: "flex", alignItems: "center", gap: 8,
};
const blockOfferBtnStyle = {
  width: "100%", minHeight: 44, padding: "0 16px", borderRadius: 10,
  border: "1px solid #8b2020", background: "rgba(139,32,32,0.12)",
  color: "#e5867a", fontSize: 13, fontWeight: 700, cursor: "pointer",
};

export default ReportUserModal;
