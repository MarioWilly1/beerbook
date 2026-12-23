import React, { useState, useRef } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { DeviceCameraIcon, XIcon, CalendarIcon } from "@primer/octicons-react";
import { supabase } from "../services/supabase";
import { compressImage, uploadUserBeerPhoto } from "../utils/photoUpload";
import { hashToString } from "../utils/perceptualHash";
import VolumeSelector from "./VolumeSelector";
import RatingStars from "./ui/RatingStars";
import LocationPicker from "./LocationPicker";

const COMMENT_MAX = 200;

function toInputDate(d) {
  return d.toISOString().slice(0, 10);
}
function isToday(d) {
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

// H2 — Formulario "Otra vez" para registrar una re-cata (bottom sheet,
// abierto desde la tarjeta del Cuaderno o desde el Historial de una
// cerveza). Pide foto OBLIGATORIA (decisión explícita: sin foto no se
// guarda, mantiene el incentivo de subir foto); puntuación, nota,
// ubicación, volumen y fecha son opcionales/compactos. La Puntuación acá
// SÍ es por-cata (columna `rating` de beer_tastings, igual que el resto
// de campos) — distinto del campo "representativo" de user_beers, que
// sigue editándose aparte (ver NotebookCard). El XP de re-cata es
// siempre +3 (con foto), sin importar qué otros campos se rellenen —
// mismo criterio ya vigente, migración 20260810000000 protege que esto
// no pise el rating representativo cuando no se manda.
const QuickTastingModal = ({ beer, onClose, onSaved }) => {
  const { t } = useTranslation();
  const [photoFile, setPhotoFile]       = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [rating, setRating]             = useState("");
  const [comment, setComment]           = useState("");
  const [cantidadMl, setCantidadMl]     = useState(null);
  const [location, setLocation]         = useState(null);
  const [date, setDate]                 = useState(() => new Date());
  const [editingDate, setEditingDate]   = useState(false);
  const [saving, setSaving]             = useState(false);
  const [error, setError]               = useState("");
  const fileInputRef = useRef(null);

  const canSave = !!photoFile && !saving;

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sin sesión");

      const { blob, hash } = await compressImage(photoFile);
      const photoUrl = await uploadUserBeerPhoto(supabase, session.user.id, beer.nombre, beer.id, blob);

      await onSaved({
        userId: session.user.id,
        user_photo_url: photoUrl,
        photo_hash: hashToString(hash),
        rating: rating !== "" ? Number(rating) : null,
        comment: comment.trim(),
        cantidad_ml: cantidadMl || null,
        location_lat: location?.lat ?? null,
        location_lng: location?.lng ?? null,
        location_name: location?.name ?? null,
        location_public: location?.isPublic ?? true,
        price_paid: location?.price ?? null,
        // Solo se manda si el usuario tocó la fecha — si no, Postgres usa
        // su propio DEFAULT now() (misma hora exacta del guardado real).
        created_at: isToday(date) ? undefined : date.toISOString(),
      });
    } catch {
      setError(t("quickTasting.error"));
      setSaving(false);
    }
  };

  const dateLabel = isToday(date)
    ? t("quickTasting.dateToday")
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  // Portal a document.body — igual que Lightbox.jsx/BeerInfoModal.jsx. Sin
  // esto, invocado desde dentro de una pestaña nativa (MiCuaderno.js vive
  // en NativeSwipeTabs), el overlay position:fixed queda atrapado por el
  // transform del carril de pestañas y nunca llega a pintarse en pantalla.
  return ReactDOM.createPortal(
    <div onClick={saving ? undefined : onClose} style={overlayStyle}>
      <div onClick={(e) => e.stopPropagation()} style={cardStyle}>
        <div style={scrollStyle}>
        <div style={headerRowStyle}>
          <div>
            <p style={titleStyle}>{t("quickTasting.title")}</p>
            <p style={beerNameStyle}>{beer.nombre}</p>
          </div>
          {!saving && (
            <button onClick={onClose} style={closeBtnStyle}>
              <XIcon size={16} />
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handlePhotoChange}
          style={{ display: "none" }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={saving}
          style={photoBtnStyle}
        >
          {photoPreview ? (
            <img src={photoPreview} alt="" style={photoPreviewImgStyle} />
          ) : (
            <>
              <DeviceCameraIcon size={22} />
              <span>{t("quickTasting.photoPlaceholder")}</span>
            </>
          )}
        </button>

        <div style={{ marginBottom: 12 }}>
          <RatingStars value={rating} onChange={setRating} size={22} />
        </div>

        <div style={{ marginBottom: 12 }}>
          <VolumeSelector value={cantidadMl} onChange={setCantidadMl} />
        </div>

        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX))}
          maxLength={COMMENT_MAX}
          rows={2}
          placeholder={t("quickTasting.commentPlaceholder")}
          disabled={saving}
          style={textareaStyle}
        />
        <div style={counterStyle}>{comment.length}/{COMMENT_MAX}</div>

        <div style={{ marginBottom: 12 }}>
          <LocationPicker value={location} onChange={setLocation} />
        </div>

        {/* Fecha — toque abre el <input type="date"> nativo del sistema
            (date picker real de Android), sin reinventar un calendario
            propio. Nunca una fecha futura (max=hoy). */}
        <div style={dateRowStyle}>
          <button type="button" onClick={() => setEditingDate(true)} style={dateBtnStyle} disabled={saving}>
            <CalendarIcon size={14} /> {dateLabel}
          </button>
          {editingDate && (
            <input
              type="date"
              autoFocus
              defaultValue={toInputDate(date)}
              max={toInputDate(new Date())}
              onChange={(e) => {
                if (e.target.value) setDate(new Date(`${e.target.value}T12:00:00`));
                setEditingDate(false);
              }}
              onBlur={() => setEditingDate(false)}
              style={dateInputStyle}
            />
          )}
          <span style={xpChipStyle}>{t("quickTasting.xpChip")}</span>
        </div>

        {error && <p style={errorStyle}>{error}</p>}
        </div>

        <div style={stickyFooterStyle}>
          <button onClick={handleSave} disabled={!canSave} style={{ ...saveBtnStyle, opacity: canSave ? 1 : 0.5 }}>
            {saving ? t("quickTasting.saving") : t("quickTasting.saveBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(5,4,3,0.82)",
  display: "flex", alignItems: "flex-end", justifyContent: "center",
  zIndex: 3000,
};
const cardStyle = {
  width: "100%", maxWidth: 420, maxHeight: "90dvh",
  background: "#150f08", border: "1px solid #2e2215", borderRadius: "18px 18px 0 0",
  display: "flex", flexDirection: "column", overflow: "hidden",
};
const scrollStyle = { padding: "20px 20px 4px", overflowY: "auto", flex: 1, boxSizing: "border-box" };
const headerRowStyle = {
  display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 14,
};
const titleStyle = { margin: 0, fontSize: 16, fontWeight: 700, color: "#f0e4cc" };
const beerNameStyle = { margin: "2px 0 0", fontSize: 13, color: "#9a7d62" };
const closeBtnStyle = {
  background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex", padding: 4,
};
const photoBtnStyle = {
  width: "100%", minHeight: 120, borderRadius: 12,
  border: "1.5px dashed #2e2215", background: "#1c1409", color: "#9a7d62",
  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
  fontSize: 13, cursor: "pointer", marginBottom: 12, overflow: "hidden", padding: 0,
};
const photoPreviewImgStyle = {
  width: "100%", height: 160, objectFit: "cover", display: "block",
};
const textareaStyle = {
  width: "100%", padding: "10px 12px", borderRadius: 10,
  border: "1px solid #2e2215", background: "#1c1409", color: "#f0e4cc",
  fontSize: 14, fontFamily: "inherit", resize: "none", outline: "none", boxSizing: "border-box",
};
const counterStyle = {
  textAlign: "right", fontSize: 12, color: "#9a7d62", margin: "4px 0 14px",
};
const dateRowStyle = {
  display: "flex", alignItems: "center", gap: 10, marginBottom: 6, position: "relative",
};
const dateBtnStyle = {
  display: "flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 12px",
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 10,
  color: "#9a7d62", fontSize: 13, cursor: "pointer",
};
const dateInputStyle = {
  position: "absolute", left: 0, top: 0, width: 160, minHeight: 44,
  background: "#1c1409", border: "1px solid #d4af37", borderRadius: 10,
  color: "#f0e4cc", fontSize: 13, padding: "0 10px", zIndex: 1,
};
const xpChipStyle = {
  marginLeft: "auto", fontSize: 12, fontWeight: 700, color: "#d4af37",
  background: "rgba(212,175,55,0.12)", border: "1px solid rgba(212,175,55,0.3)",
  borderRadius: 999, padding: "6px 10px",
};
const errorStyle = {
  color: "#c07a3f", fontSize: 12, margin: "0 0 10px",
};
const stickyFooterStyle = {
  padding: "10px 20px calc(14px + env(safe-area-inset-bottom, 0px))",
  borderTop: "1px solid #2e2215", flexShrink: 0,
};
const saveBtnStyle = {
  width: "100%", padding: "12px 16px", borderRadius: 10, border: "none",
  background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: "pointer",
};

export default QuickTastingModal;
