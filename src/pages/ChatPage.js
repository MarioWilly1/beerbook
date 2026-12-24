import React, { useState, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useChat } from "../hooks/useChat";
import { useChatPhoto } from "../hooks/useChatPhoto";
import { useBlockedUsers } from "../hooks/useBlockedUsers";
import Avatar from "../components/Avatar";
import ChatBeerPicker from "../components/ChatBeerPicker";
import ReportUserModal from "../components/ReportUserModal";
import { useIsMobile } from "../hooks/useIsMobile";
import { toastInfo } from "../utils/toast";
import { ArrowLeftIcon, DeviceCameraIcon, BeakerIcon, PaperAirplaneIcon, BookIcon, FlagIcon } from "@primer/octicons-react";

// M3 — pulsación larga (misma duración que un long-press estándar de
// Android) sobre un mensaje AJENO abre el menú de denuncia. Un toque
// normal no debe disparar nada: se cancela si el dedo se levanta antes.
const LONG_PRESS_MS = 500;

function formatMsgTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ── Bubble: foto ─────────────────────────────────────────────────────────────
const PhotoBubble = ({ url, isMe, time }) => {
  const [err, setErr] = useState(false);
  return (
    <div style={{ maxWidth: "72%", display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start" }}>
      {err ? (
        <div style={bubbleStyle(isMe)}>
          <DeviceCameraIcon size={14} />
        </div>
      ) : (
        <img
          src={url}
          alt=""
          onError={() => setErr(true)}
          style={{
            maxWidth: "100%",
            maxHeight: 260,
            borderRadius: isMe ? "12px 12px 4px 12px" : "12px 12px 12px 4px",
            display: "block",
            objectFit: "cover",
          }}
        />
      )}
      <span style={{ fontSize: 10, color: "#9a7d62", marginTop: 2, padding: "0 2px" }}>{time}</span>
    </div>
  );
};

// ── Bubble: cerveza ───────────────────────────────────────────────────────────
const BeerBubble = ({ content, isMe, time }) => {
  let beer = {};
  try { beer = JSON.parse(content); } catch {}
  return (
    <div style={{ ...bubbleStyle(isMe), padding: 0, overflow: "hidden", maxWidth: "72%" }}>
      {beer.photo_url && (
        <img
          src={beer.photo_url}
          alt=""
          style={{ width: "100%", maxHeight: 130, objectFit: "cover", display: "block" }}
        />
      )}
      <div style={{ padding: beer.photo_url ? "8px 12px 6px" : "10px 12px 6px" }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: isMe ? "#0d0a06" : "#f0e4cc", display: "flex", alignItems: "center", gap: 5 }}>
          <BeakerIcon size={13} /> {beer.nombre || "Cerveza"}
        </span>
        {(beer.estilo || beer.pais) && (
          <span style={{ fontSize: 11, color: isMe ? "rgba(13,10,6,0.6)" : "#9a7d62", display: "block", marginTop: 2 }}>
            {[beer.estilo, beer.pais].filter(Boolean).join(" · ")}
          </span>
        )}
        <span style={{ fontSize: 10, color: isMe ? "rgba(13,10,6,0.5)" : "#9a7d62", marginTop: 4, display: "block", textAlign: "right" }}>
          {time}
        </span>
      </div>
    </div>
  );
};

// ── Bubble: respuesta a historia ──────────────────────────────────────────────
const StoryReplyBubble = ({ content, isMe, time, t }) => {
  let data = {};
  try { data = JSON.parse(content); } catch {}
  const [imgErr, setImgErr] = useState(false);

  const hasPhoto = data.story_type === "photo" && data.story_photo_url && !imgErr;
  const hasText  = data.story_type === "text" && data.story_text;

  return (
    <div style={{ ...bubbleStyle(isMe), padding: 0, overflow: "hidden", maxWidth: "72%" }}>
      {/* Preview de la historia */}
      <div style={{ position: "relative", borderBottom: `1px solid ${isMe ? "rgba(13,10,6,0.2)" : "#2e2215"}` }}>
        {hasPhoto ? (
          <img
            src={data.story_photo_url}
            alt=""
            onError={() => setImgErr(true)}
            style={{ width: "100%", maxHeight: 110, objectFit: "cover", display: "block" }}
          />
        ) : hasText ? (
          <div style={{
            background: data.story_bg || "#1c1409",
            minHeight: 60, padding: "14px 14px",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <span style={{ fontSize: 12, color: "#f0e4cc", fontFamily: "'Playfair Display', serif", textAlign: "center" }}>
              {data.story_text}
            </span>
          </div>
        ) : (
          <div style={{ padding: "10px 14px", display: "flex", alignItems: "center", minHeight: 40 }}>
            <span style={{ fontSize: 12, color: isMe ? "rgba(13,10,6,0.5)" : "#9a7d62", fontStyle: "italic" }}>
              {t("chat.storyExpired")}
            </span>
          </div>
        )}
        <div style={{
          position: "absolute", bottom: 0, left: 0, right: 0,
          background: "rgba(0,0,0,0.45)",
          padding: "3px 8px",
          fontSize: 10, color: "rgba(240,228,204,0.85)",
          display: "flex", alignItems: "center", gap: 4,
        }}>
          {/* owner_username es lo que graban las respuestas nuevas
              (StoryViewer.jsx); owner_nombre es el campo viejo — mensajes
              ya enviados antes de este cambio lo siguen teniendo, se
              queda como fallback para no romper el historial. */}
          <BookIcon size={10} /> {t("chat.storyReplyLabel", { nombre: data.owner_username || data.owner_nombre || "?" })}
        </div>
      </div>
      {/* Texto de respuesta */}
      {data.text && (
        <div style={{ padding: "8px 12px 2px" }}>
          <span style={{ fontSize: 14, lineHeight: 1.4, wordBreak: "break-word", color: isMe ? "#0d0a06" : "#f0e4cc" }}>
            {data.text}
          </span>
        </div>
      )}
      <div style={{ padding: "2px 12px 6px", textAlign: "right" }}>
        <span style={{ fontSize: 10, color: isMe ? "rgba(13,10,6,0.5)" : "#9a7d62" }}>{time}</span>
      </div>
    </div>
  );
};

// ── Página principal del chat ─────────────────────────────────────────────────
const ChatPage = () => {
  const { id }          = useParams();
  const navigate        = useNavigate();
  const { t }           = useTranslation();
  const isMobile        = useIsMobile();
  const { messages: rawMessages, otherUser, currentUserId, loading, sendMessage } = useChat(id);
  const { uploadChatPhoto, uploading: uploadingPhoto } = useChatPhoto();
  const { isBlocked } = useBlockedUsers();

  const [text, setText]               = useState("");
  const [sending, setSending]         = useState(false);
  const [showBeerPicker, setShowBeerPicker] = useState(false);
  const [reportTarget, setReportTarget] = useState(null); // mensaje a denunciar, o null
  const [showReportModal, setShowReportModal] = useState(false);
  const longPressTimer = useRef(null);

  const messagesEndRef = useRef(null);
  const inputRef       = useRef(null);
  const photoInputRef  = useRef(null);

  // M1 — en el chat grupal de Taberna (otherUser === null, varios
  // remitentes), se ocultan los mensajes de quien bloqueé; nunca los
  // propios. En un DM 1-a-1 el bloqueo ya rompe la conversación entera
  // server-side (no hace falta filtrar mensaje por mensaje acá).
  const messages = rawMessages.filter((m) => m.sender_id === currentUserId || !isBlocked(m.sender_id));

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    const val = text.trim();
    if (!val || sending) return;
    setSending(true);
    setText("");
    const { ok, blocked } = await sendMessage(val, "text");
    setSending(false);
    if (!ok) { setText(val); if (blocked) toastInfo(t("block.sendFailedGeneric")); return; }
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !currentUserId) return;
    if (file.size > 10 * 1024 * 1024) return;
    const url = await uploadChatPhoto(file, currentUserId);
    if (!url) return;
    const { ok, blocked } = await sendMessage(url, "photo");
    if (!ok && blocked) toastInfo(t("block.sendFailedGeneric"));
  };

  const handleBeerSelect = async (beer) => {
    setShowBeerPicker(false);
    const content = JSON.stringify({
      id: beer.id,
      nombre: beer.nombre,
      estilo: beer.estilo || null,
      pais: beer.pais || null,
      photo_url: beer.user_photo_url || beer.foto_url || null,
    });
    const { ok, blocked } = await sendMessage(content, "beer");
    if (!ok && blocked) toastInfo(t("block.sendFailedGeneric"));
  };

  // M3 — pulsación larga sobre un mensaje ajeno. Se cancela (clearTimeout)
  // en touchend/touchmove para que un scroll normal de la lista no la
  // dispare por accidente.
  const handleMsgTouchStart = (msg) => {
    if (msg.sender_id === currentUserId) return;
    longPressTimer.current = setTimeout(() => setReportTarget(msg), LONG_PRESS_MS);
  };
  const cancelLongPress = () => {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
  };

  const renderMessage = (msg) => {
    const isMe = msg.sender_id === currentUserId;
    const time = formatMsgTime(msg.created_at);
    switch (msg.type) {
      case "photo":
        return <PhotoBubble url={msg.content} isMe={isMe} time={time} />;
      case "beer":
        return <BeerBubble content={msg.content} isMe={isMe} time={time} />;
      case "story_reply":
        return <StoryReplyBubble content={msg.content} isMe={isMe} time={time} t={t} />;
      default:
        return (
          <div style={bubbleStyle(isMe)}>
            <span style={{ fontSize: 14, lineHeight: 1.45, wordBreak: "break-word" }}>{msg.content}</span>
            <span style={{ fontSize: 10, color: isMe ? "rgba(13,10,6,0.55)" : "#9a7d62", marginTop: 2, display: "block", textAlign: "right" }}>
              {time}
            </span>
          </div>
        );
    }
  };

  return (
    <div style={isMobile ? mobilePageStyle : pageStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <button onClick={() => navigate("/chats")} style={backBtnStyle}><ArrowLeftIcon size={18} /></button>
        {/* C3: cabecera tocable → perfil de la otra persona */}
        {otherUser ? (
          <Link to={`/perfil/${otherUser.id}`} style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, textDecoration: "none" }}>
            <Avatar avatarUrl={otherUser.avatar_url} nombre={otherUser.username} size={36} />
            <span style={{ fontWeight: 700, fontSize: 15, color: "#f0e4cc", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {otherUser.username}
            </span>
          </Link>
        ) : (
          <span style={{ fontWeight: 700, fontSize: 15, color: "#f0e4cc", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            …
          </span>
        )}
      </div>

      {/* Messages */}
      <div style={messagesAreaStyle}>
        {loading ? (
          <p style={{ color: "#9a7d62", textAlign: "center", padding: 24 }}>{t("chat.loading")}</p>
        ) : messages.length === 0 ? (
          <div style={{ textAlign: "center", color: "#9a7d62", padding: "40px 20px" }}>
            <p style={{ margin: "0 0 6px", fontSize: 13 }}>{t("chat.noMessages")}</p>
            <p style={{ margin: 0, fontSize: 12 }}>{t("chat.sendFirstMessage")}</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const isMe       = msg.sender_id === currentUserId;
            const showAvatar = !isMe && (i === 0 || messages[i - 1]?.sender_id !== msg.sender_id);
            return (
              <div
                key={msg.id}
                style={{ display: "flex", flexDirection: "column", alignItems: isMe ? "flex-end" : "flex-start", marginBottom: 4 }}
                onTouchStart={() => handleMsgTouchStart(msg)}
                onTouchEnd={cancelLongPress}
                onTouchMove={cancelLongPress}
              >
                {showAvatar && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2, marginLeft: 4 }}>
                    <Avatar avatarUrl={msg.sender?.avatar_url} nombre={msg.sender?.username || "?"} size={20} />
                    <span style={{ fontSize: 11, color: "#9a7d62" }}>{msg.sender?.username}</span>
                  </div>
                )}
                {renderMessage(msg)}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div style={inputAreaStyle}>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: "none" }}
          onChange={handlePhotoChange}
        />
        <button
          onClick={() => photoInputRef.current?.click()}
          disabled={uploadingPhoto}
          title={t("chat.sendPhoto")}
          style={attachBtnStyle}
        >
          {uploadingPhoto ? "⏳" : <DeviceCameraIcon size={16} />}
        </button>
        <button
          onClick={() => setShowBeerPicker(true)}
          title={t("chat.shareBeer")}
          style={attachBtnStyle}
        >
          <BeakerIcon size={16} />
        </button>
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t("chat.typeMessage")}
          style={inputStyle}
          disabled={sending}
          maxLength={1000}
          autoComplete="off"
          spellCheck="true"
          autoCorrect="on"
          autoCapitalize="sentences"
        />
        <button
          onClick={handleSend}
          disabled={!text.trim() || sending}
          style={sendBtnStyle(!!text.trim() && !sending)}
        >
          <PaperAirplaneIcon size={16} />
        </button>
      </div>

      {showBeerPicker && (
        <ChatBeerPicker
          onSelect={handleBeerSelect}
          onClose={() => setShowBeerPicker(false)}
        />
      )}

      {/* M3 — pulsación larga sobre un mensaje ajeno: no había ningún menú
          previo, se agrega uno chico con la única opción pedida (deja
          sitio para sumar más acciones más adelante sin rehacer esto). */}
      {reportTarget && !showReportModal && ReactDOM.createPortal(
        <div onClick={() => setReportTarget(null)} style={msgMenuOverlayStyle}>
          <div onClick={(e) => e.stopPropagation()} style={msgMenuPanelStyle}>
            <button onClick={() => setShowReportModal(true)} style={msgMenuItemStyle}>
              <FlagIcon size={14} /> {t("report.menuBtnMessage")}
            </button>
          </div>
        </div>,
        document.body
      )}

      {showReportModal && reportTarget && (
        <ReportUserModal
          reportedId={reportTarget.sender_id}
          reportedUsername={reportTarget.sender?.username || "?"}
          kind="mensaje"
          messageId={reportTarget.id}
          onClose={() => { setShowReportModal(false); setReportTarget(null); }}
        />
      )}
    </div>
  );
};

// ── Styles ────────────────────────────────────────────────────────────────────
const pageStyle = {
  display: "flex", flexDirection: "column",
  height: "calc(100vh - 56px)", margin: "-28px", overflow: "hidden",
};
// On mobile: fixed below the 52px header, full width
const mobilePageStyle = {
  position: "fixed", top: 52, left: 0, right: 0, bottom: 0,
  display: "flex", flexDirection: "column", overflow: "hidden",
  background: "#0d0a06",
};
const headerStyle = {
  display: "flex", alignItems: "center", gap: 10,
  padding: "12px 16px",
  background: "#1c1409", borderBottom: "1px solid #2e2215",
  flexShrink: 0,
};
const backBtnStyle = {
  background: "none", border: "none", color: "#d4af37",
  cursor: "pointer", padding: "0 8px 0 0", lineHeight: 1, flexShrink: 0,
  display: "flex", alignItems: "center",
};
const messagesAreaStyle = {
  flex: 1, overflowY: "auto", padding: "16px 16px 8px",
  display: "flex", flexDirection: "column",
};
const bubbleStyle = (isMe) => ({
  maxWidth: "72%",
  background: isMe ? "#d4af37" : "#2a1e0f",
  color:      isMe ? "#0d0a06" : "#f0e4cc",
  border:     isMe ? "none"    : "1px solid #2e2215",
  borderRadius: isMe ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
  padding: "8px 12px",
  marginBottom: 2,
});
const inputAreaStyle = {
  display: "flex", gap: 6, padding: "10px 12px",
  // Con la barra inferior ahora oculta durante la conversación (ver
  // NativeShell.js), esta fila pasa a tocar el borde real de la
  // pantalla — necesita su propia zona segura para no quedar bajo la
  // barra de gestos de Android (antes se la daba gratis la BottomNav de
  // encima, que reservaba ese espacio aunque tapara mal el resto).
  paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))",
  background: "#1c1409", borderTop: "1px solid #2e2215",
  flexShrink: 0, alignItems: "center",
};
const attachBtnStyle = {
  width: 38, height: 38, borderRadius: "50%", border: "1px solid #2e2215",
  background: "#2a1e0f", color: "#d4af37",
  fontSize: 16, cursor: "pointer",
  display: "flex", alignItems: "center", justifyContent: "center",
  flexShrink: 0, padding: 0,
};
// FALLO (A4): sin minWidth:0 el input no cedía espacio por debajo de su
// ancho "auto" por defecto (mismo bug que el botón "Buscar" de Amigos) —
// con un mensaje largo o el teclado reduciendo el ancho disponible, la
// fila entera se salía por la derecha y el botón de enviar quedaba
// cortado fuera de pantalla.
const inputStyle = {
  flex: 1, minWidth: 0, padding: "10px 14px",
  background: "#2a1e0f", color: "#f0e4cc",
  border: "1px solid #2e2215", borderRadius: 24,
  fontSize: 14, outline: "none",
};
const sendBtnStyle = (active) => ({
  width: 42, height: 42, borderRadius: "50%", border: "none",
  background: active ? "#d4af37" : "#2a1e0f",
  color: active ? "#0d0a06" : "#9a7d62",
  fontSize: 16, cursor: active ? "pointer" : "default",
  display: "flex", alignItems: "center", justifyContent: "center",
  flexShrink: 0, minWidth: 42, transition: "background 0.15s, color 0.15s",
});

const msgMenuOverlayStyle = {
  position: "fixed", inset: 0, zIndex: 2500,
  background: "rgba(5,4,3,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center",
};
const msgMenuPanelStyle = {
  width: "100%", maxWidth: 420, background: "#1c1409",
  borderTopLeftRadius: 18, borderTopRightRadius: 18, border: "1px solid #2e2215", borderBottom: "none",
  padding: "10px 0 calc(10px + env(safe-area-inset-bottom, 0px))",
};
const msgMenuItemStyle = {
  width: "100%", minHeight: 48, display: "flex", alignItems: "center", gap: 10,
  padding: "0 20px", background: "none", border: "none", color: "#e5867a",
  fontSize: 14, fontWeight: 600, cursor: "pointer", textAlign: "left",
};

export default ChatPage;
