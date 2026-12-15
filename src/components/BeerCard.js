import React, { useState, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import { NATIVE_CARD_SHADOW } from "../utils/nativeElevation";
import { useTranslation } from "react-i18next";
import { getCountryName, getCountryAbbrev } from "../utils/countryDisplay";
import { supabase } from "../services/supabase";
import { computeEntryXP, XP_VALUES } from "../utils/xp";
import { toastSave } from "../utils/toast";
import { soundClink } from "../utils/sounds";
import { compressImage, uploadUserBeerPhoto } from "../utils/photoUpload";
import { hashToString } from "../utils/perceptualHash";
import { updateLatestTasting } from "../utils/tastings";
import { registerFirstTasting } from "../utils/registerBeer";
import Lightbox from "./Lightbox";
import BeerInfoModal from "./BeerInfoModal";
import LocationPicker from "./LocationPicker";
import VolumeSelector from "./VolumeSelector";
import { RAREZA_COLECCIONABLE } from "../utils/rareza";
import DualPhotoVerification from "./DualPhotoVerification";
import { CheckIcon, XIcon, ShieldCheckIcon, DeviceCameraIcon, InfoIcon } from "@primer/octicons-react";
import RarityChip from "./ui/RarityChip";

const RATING_OPTIONS = ["", 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

const BeerCard = ({ beer, myBeerData, onSaved, isInMyBeers, onVerMapa, isTrending, autoOpen, onAutoOpened }) => {
  const { t, i18n } = useTranslation();
  const [expanded,  setExpanded]  = useState(false);
  const cardRef = useRef(null);
  const [times,     setTimes]     = useState(myBeerData?.times || 0);
  const [comment,   setComment]   = useState(myBeerData?.comment || "");
  const [rating,    setRating]    = useState(myBeerData?.Rating ?? "");
  const [photoUrl,  setPhotoUrl]  = useState(myBeerData?.user_photo_url || "");
  const [photoHash, setPhotoHash] = useState(undefined); // undefined = sin cambios esta sesión (ver nota en handleSave)
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const fileInputRef = useRef(null);
  const [selfiePhotoUrl,  setSelfiePhotoUrl]  = useState(myBeerData?.selfie_photo_url || "");
  const [selfiePhotoHash, setSelfiePhotoHash] = useState(undefined); // undefined = sin cambios esta sesión
  const [showDualVerify, setShowDualVerify]   = useState(false);
  // cantidad_ml vive por cata en beer_tastings, no hay columna resumen en
  // user_beers para prellenar acá. undefined = "no tocado esta sesión"
  // (mismo criterio que photoHash más abajo) — así, al EDITAR una entrada
  // ya existente, no tocar el selector no borra el volumen que ya tenía
  // guardado esa cata.
  const [cantidadMl, setCantidadMl] = useState(undefined);
  const [location,  setLocation]  = useState(
    myBeerData?.location_lat
      ? { lat: myBeerData.location_lat, lng: myBeerData.location_lng, name: myBeerData.location_name, isPublic: myBeerData.location_public ?? true, price: myBeerData.price_paid ?? null }
      : null
  );
  const [saving,     setSaving]    = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  // Derechos de imagen: solo aplica cuando el lightbox muestra la foto del
  // catálogo (ajena) — la propia foto de cata del usuario (abierta desde el
  // formulario expandido) no necesita este aviso. Se setea junto con
  // lightboxSrc en cada caso, nunca queda "pegado" de una apertura anterior.
  const [lightboxCaption, setLightboxCaption] = useState(null);
  const [infoOpen,   setInfoOpen]  = useState(false);

  // Match de escaneo de código de barras (Fase F1): abre la ficha directo y
  // hace scroll hasta la tarjeta, sin que el usuario tenga que buscarla.
  useEffect(() => {
    if (!autoOpen) return;
    setExpanded(true);
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    onAutoOpened && onAutoOpened();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen]);

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadErr("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sin sesión");
      const { blob, hash } = await compressImage(file);
      const publicUrl = await uploadUserBeerPhoto(supabase, session.user.id, beer.nombre, beer.id, blob);
      setPhotoUrl(publicUrl);
      setPhotoHash(hashToString(hash));
    } catch {
      setUploadErr(t("beerform.uploadError"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl("");
    setPhotoHash(null);
    // Sin foto de la cerveza no tiene sentido conservar la Verificación
    // Reforzada — se limpian juntas.
    setSelfiePhotoUrl("");
    setSelfiePhotoHash(null);
  };

  const handleDualVerifyComplete = ({ photoUrl: newPhotoUrl, photoHash: newPhotoHash, selfiePhotoUrl: newSelfieUrl, selfiePhotoHash: newSelfieHash }) => {
    setPhotoUrl(newPhotoUrl);
    setPhotoHash(newPhotoHash);
    setSelfiePhotoUrl(newSelfieUrl);
    setSelfiePhotoHash(newSelfieHash);
    setShowDualVerify(false);
  };

  const isColeccionable = beer.es_edicion_especial || RAREZA_COLECCIONABLE.has(beer.rareza);
  const collectionBonus = (!isInMyBeers && isColeccionable) ? 20 : 0;
  const xpPreview  = isInMyBeers ? 0 : computeEntryXP({ rating, comment, photo: photoUrl }) + collectionBonus;
  const isComplete =
    rating !== "" && Number(rating) > 0 &&
    comment.trim().length > 0 &&
    photoUrl.trim().length > 0;

  const handleSave = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    setSaving(true);

    if (!isInMyBeers) {
      // Primera vez que se agrega esta cerveza al cuaderno — toda la lógica
      // (fila resumen, primera cata, XP/racha/logros/insignias, toasts y
      // celebraciones) vive en registerFirstTasting, compartida con
      // QuickRegisterModal.jsx para no duplicarla.
      const result = await registerFirstTasting(supabase, beer, {
        photoUrl, photoHash, selfiePhotoUrl, selfiePhotoHash,
        comment, rating, location, times, cantidadMl,
      });
      setSaving(false);
      if (result.error) return;
      onSaved && onSaved();
      return;
    }

    // Ya está en el cuaderno: esto es una EDICIÓN de la reseña actual, no
    // una cata nueva — no otorga XP adicional (por eso no hay chequeo de
    // nivel acá, una edición nunca puede subir de nivel).

    // photo_hash es un bigint de 64 bits — nunca se lee de vuelta desde la
    // base (perdería precisión al pasar por JSON/Number en JS). Solo se
    // manda cuando esta sesión lo calculó (subida nueva) o lo limpió
    // (quitar foto); si no cambió, se omite y Postgres deja intacto el
    // valor ya guardado (mismo criterio que MiCuaderno.js).
    const tastingFields = {
      rating:           rating !== "" ? Number(rating) : null,
      comment:          comment || null,
      user_photo_url:   photoUrl || null,
      selfie_photo_url: selfiePhotoUrl || null,
      location_lat:     location?.lat    ?? null,
      location_lng:     location?.lng    ?? null,
      location_name:    location?.name   ?? null,
      location_public:  location?.isPublic ?? true,
      price_paid:       location?.price  ?? null,
    };
    if (photoHash !== undefined) tastingFields.photo_hash = photoHash;
    if (selfiePhotoHash !== undefined) tastingFields.selfie_photo_hash = selfiePhotoHash;
    if (cantidadMl !== undefined) tastingFields.cantidad_ml = cantidadMl;

    const { error } = await supabase.from("user_beers").update({
      times, comment: comment || "", Rating: tastingFields.rating,
      user_photo_url: tastingFields.user_photo_url,
      selfie_photo_url: tastingFields.selfie_photo_url,
      location_lat: tastingFields.location_lat, location_lng: tastingFields.location_lng,
      location_name: tastingFields.location_name, location_public: tastingFields.location_public,
      price_paid: tastingFields.price_paid,
      ...(photoHash !== undefined ? { photo_hash: photoHash } : {}),
      ...(selfiePhotoHash !== undefined ? { selfie_photo_hash: selfiePhotoHash } : {}),
    }).eq("user_id", session.user.id).eq("beer_id", beer.id);
    if (error) { setSaving(false); return; }
    await updateLatestTasting(supabase, session.user.id, beer.id, tastingFields);

    setSaving(false);
    onSaved && onSaved();

    soundClink();
    toastSave(0, isComplete);
  };

  return (
    <div ref={cardRef} style={cardStyle}>
      {/* Foto — proporción 4/5 fija (espacio reservado mientras carga) con
          las insignias encima. Cada zona táctil hace UNA sola cosa (a
          pedido explícito, antes la foto entera Y el icono "i" abrían lo
          mismo): tocar la foto abre solo el zoom a pantalla completa (con
          el aviso de derechos de imagen); el icono "i" es el único camino
          hacia la ficha (BeerInfoModal, que también tiene el botón de
          mapa de origen). */}
      <div
        onClick={(e) => { e.stopPropagation(); setLightboxCaption(t("beerInfo.imageRights")); setLightboxSrc(beer.foto_url || beer.foto_thumb_url); }}
        style={{
          position: "relative", aspectRatio: "4/5", borderRadius: "8px",
          background: "#0a080e", overflow: "hidden", cursor: "zoom-in",
        }}
      >
        <img
          src={beer.foto_thumb_url || beer.foto_url}
          alt={beer.nombre}
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        {isTrending && (
          <span style={{
            position: "absolute", top: 6, right: 6,
            background: "rgba(0,0,0,0.7)", color: "#ff8a3d",
            fontSize: 12, fontWeight: 700, padding: "2px 6px", borderRadius: 5,
            pointerEvents: "none",
          }}>
            🔥 {t("filters.trending")}
          </span>
        )}
        {isInMyBeers && (
          <span
            title={t("beerform.inNotebook")}
            style={{
              position: "absolute", top: 6, left: 6,
              width: 24, height: 24, borderRadius: "50%",
              background: "#d4af37", color: "#0d0a06",
              display: "flex", alignItems: "center", justifyContent: "center",
              pointerEvents: "none", boxShadow: "0 1px 4px rgba(0,0,0,0.4)",
            }}
          >
            <CheckIcon size={14} />
          </span>
        )}
        {photoUrl?.trim() && (
          <span style={{
            position: "absolute", bottom: 6, right: 6,
            background: "rgba(0,0,0,0.7)", color: selfiePhotoUrl?.trim() ? "#a366e8" : "#d4af37",
            fontSize: 12, fontWeight: 700, padding: "2px 6px", borderRadius: 5,
            pointerEvents: "none", display: "flex", alignItems: "center", gap: 3,
          }}>
            {selfiePhotoUrl?.trim() ? <><ShieldCheckIcon size={12} /> {t("beerform.reinforcedVerified")}</> : <><DeviceCameraIcon size={12} /> {t("beerform.verified")}</>}
          </span>
        )}

        {/* Icono "i" — único camino a la ficha. Objetivo táctil real de
            44x44 (antes 24x24): el círculo visual queda chico (28px)
            centrado adentro, el botón en sí es el que mide 44px. */}
        <button
          onClick={(e) => { e.stopPropagation(); setInfoOpen(true); }}
          title={t("beerInfo.btnTitle")}
          aria-label={t("beerInfo.btnTitle")}
          style={{
            position: "absolute", bottom: 0, left: 0,
            width: 44, height: 44, padding: 0, background: "none", border: "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <span style={{
            width: 28, height: 28, borderRadius: "50%",
            background: "rgba(0,0,0,0.7)", border: "1px solid rgba(212,175,55,0.4)",
            color: "#d4af37", display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <InfoIcon size={13} />
          </span>
        </button>
      </div>

      {/* Nombre + meta + rareza — tocar expande el formulario de registro
          (valoración, comentario, foto, ubicación...), igual que antes;
          solo se quitó el indicador visual ▼/▲, el toque ya funcionaba en
          toda esta zona. */}
      <div onClick={() => setExpanded((v) => !v)} style={{ cursor: "pointer", padding: "6px 0 2px", display: "flex", flexDirection: "column", flex: 1 }}>
        {/* min-height reserva siempre 2 líneas (15px × 1.3 × 2), aunque el
            nombre sea corto y entre en una — así la rareza queda a la misma
            altura entre tarjetas vecinas, sin depender de cuánto texto
            tenga cada nombre. */}
        <p style={{
          margin: "0 0 3px", fontSize: 15, fontWeight: 700, color: "#f0e4cc",
          lineHeight: 1.3, minHeight: "calc(1.3em * 2)", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
          overflow: "hidden", overflowWrap: "break-word", wordBreak: "break-word",
        }}>
          {beer.nombre}
        </p>

        {/* Solo el estilo se recorta con elipsis si no entra — país
            abreviado y grado quedan siempre visibles, nunca se cortan. */}
        <div style={{ margin: "0 0 5px", display: "flex", minWidth: 0, fontSize: 13, color: "#9a7d62" }}>
          <span style={{ flex: "0 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {beer.estilo?.split(" / ")[0]}
          </span>
          <span style={{ flexShrink: 0, whiteSpace: "nowrap" }}>
            &nbsp;· {getCountryAbbrev(beer.pais)} · {beer.alcohol}%
          </span>
        </div>

        <div style={{ marginTop: "auto" }}>
          {beer.rareza && <RarityChip rareza={beer.rareza} />}
        </div>

        {beer.sugerida_por_nombre && (
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "#8b6b2e", fontStyle: "italic" }}>
            💡 {t("beercard.suggestedBy", { nombre: beer.sugerida_por_nombre })}
          </p>
        )}
      </div>

      <Lightbox src={lightboxSrc} alt={beer.nombre} caption={lightboxCaption} onClose={() => setLightboxSrc(null)} />

      {/* ── Detalle: overlay flotante, no empuja el grid (Spotify/Untappd) ── */}
      {expanded && ReactDOM.createPortal(
        <div style={overlayStyle} onClick={() => setExpanded(false)}>
        <div style={modalPanelStyle} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
            {beer.foto_url && (
              <img
                src={beer.foto_url}
                alt={beer.nombre}
                loading="lazy"
                style={{ width: 56, height: 56, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
              />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: "#f0e4cc", lineHeight: 1.3 }}>
                {beer.nombre}
              </p>
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "#9a7d62" }}>
                {beer.estilo} · {getCountryName(beer.pais, i18n.language)} · {beer.alcohol}%
              </p>
            </div>
            <button onClick={() => setExpanded(false)} style={modalCloseBtnStyle}>
              <XIcon size={18} />
            </button>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>{t("beerform.timesLabel")}</label>
            <input
              type="number"
              value={times}
              min="0"
              onChange={(e) => setTimes(Math.max(0, parseInt(e.target.value) || 0))}
              style={inputStyle}
            />
          </div>

          <div style={fieldStyle}>
            <VolumeSelector value={cantidadMl} onChange={setCantidadMl} />
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>
              {t("beerform.ratingLabel")} ⭐ <XpBadge xp={XP_VALUES.RATING} />
            </label>
            <select value={rating} onChange={(e) => setRating(e.target.value)} style={inputStyle}>
              {RATING_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v === "" ? t("beerform.noRating") : `${v} / 5`}
                </option>
              ))}
            </select>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>
              {t("beerform.commentLabel")} <XpBadge xp={XP_VALUES.COMMENT} />
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 400))}
              rows={2}
              maxLength={400}
              placeholder={t("beerform.commentPlaceholder")}
              style={{ ...inputStyle, resize: "none" }}
              spellCheck="true"
              autoCorrect="on"
              autoCapitalize="sentences"
            />
            <div style={{ fontSize: 10, color: comment.length >= 360 ? "#e06c5a" : "#9a7d62", textAlign: "right", marginTop: 3 }}>
              {comment.length}/400
            </div>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>
              {t("beerform.photoLabel")} <XpBadge xp={XP_VALUES.PHOTO} />
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              style={{ display: "none" }}
            />
            {uploadErr && (
              <p style={{ margin: "0 0 6px", fontSize: 11, color: "#c07a3f" }}>{uploadErr}</p>
            )}
            {photoUrl ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <img
                  src={photoUrl} alt="Tu foto"
                  loading="lazy"
                  style={{ width: 56, height: 56, borderRadius: 8, objectFit: "cover", cursor: "pointer", flexShrink: 0 }}
                  onClick={() => { setLightboxCaption(null); setLightboxSrc(photoUrl); }}
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    style={{ ...photoBtnStyle, opacity: uploading ? 0.6 : 1 }}
                  >
                    {uploading ? t("beerform.uploading") : t("beerform.changePhotoBtn")}
                  </button>
                  <button type="button" onClick={handleRemovePhoto} style={clearPhotoBtnStyle}>
                    {t("beerform.removePhotoBtn")}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                style={{ ...photoBtnStyle, width: "100%", opacity: uploading ? 0.6 : 1 }}
              >
                {uploading ? t("beerform.uploading") : t("beerform.uploadPhotoBtn")}
              </button>
            )}
          </div>

          <div style={fieldStyle}>
            {selfiePhotoUrl ? (
              <div style={reinforcedBadgeStyle}>
                <ShieldCheckIcon size={14} /> {t("dualVerify.badgeActive")}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDualVerify(true)}
                style={reinforcedBtnStyle}
              >
                <ShieldCheckIcon size={14} /> {t("dualVerify.startBtn")}
              </button>
            )}
          </div>

          {showDualVerify && (
            <DualPhotoVerification
              beerNombre={beer.nombre}
              beerId={beer.id}
              onComplete={handleDualVerifyComplete}
              onCancel={() => setShowDualVerify(false)}
            />
          )}

          <LocationPicker value={location} onChange={setLocation} />

          {isComplete && (
            <div style={bonusBannerStyle}>
              🎯 {t("beerform.bonusComplete", { xp: XP_VALUES.COMPLETE_BONUS })}
            </div>
          )}

          <button
            onClick={handleSave}
            disabled={saving}
            style={{ ...saveBtn, opacity: saving ? 0.6 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
          >
            {saving ? t("beerform.saving") : (<><CheckIcon size={14} /> {t("beerform.saveBtn", { xp: xpPreview })}</>)}
          </button>
        </div>
        </div>,
        document.body
      )}

      {infoOpen && <BeerInfoModal beer={beer} onClose={() => setInfoOpen(false)} onVerMapa={onVerMapa} isInMyBeers={isInMyBeers} />}
    </div>
  );
};

const XpBadge = ({ xp }) => (
  <span style={{ fontSize: "10px", color: "#d4af37", fontWeight: 700, marginLeft: "4px" }}>
    +{xp} XP
  </span>
);

const cardStyle        = { minWidth: 0, border: "1px solid #2e2215", borderRadius: "10px", padding: "6px", background: "#1c1409", display: "flex", flexDirection: "column", boxShadow: NATIVE_CARD_SHADOW };
const fieldStyle       = { marginBottom: "8px" };
const labelStyle       = { display: "block", fontSize: "11px", fontWeight: "600", color: "#9a7d62", marginBottom: "3px", textTransform: "uppercase", letterSpacing: "0.4px" };
const inputStyle       = { width: "100%", padding: "6px 8px", border: "1px solid #2e2215", borderRadius: "6px", fontSize: "13px", boxSizing: "border-box", background: "#2a1e0f", color: "#f0e4cc" };
const bonusBannerStyle = { background: "rgba(212,175,55,0.10)", border: "1px solid rgba(212,175,55,0.3)", borderRadius: "6px", padding: "6px 10px", fontSize: "11px", color: "#d4af37", fontWeight: "600", marginBottom: "8px" };
const saveBtn          = { width: "100%", padding: "10px", borderRadius: "8px", border: "none", background: "#d4af37", color: "#0d0a06", fontWeight: "700", fontSize: "13px", cursor: "pointer", marginTop: "4px" };
const photoBtnStyle      = { padding: "8px 12px", background: "#1c1409", border: "1.5px dashed #3a2e20", borderRadius: 8, fontSize: 13, color: "#9a7d62", cursor: "pointer", fontWeight: 600, textAlign: "center" };
const clearPhotoBtnStyle = { padding: "6px 10px", background: "#2a0a0a", border: "1px solid #8b2020", borderRadius: 6, color: "#c07a3f", cursor: "pointer", fontSize: 12 };
const reinforcedBtnStyle = { width: "100%", padding: "9px 12px", background: "rgba(163,102,232,0.08)", border: "1.5px dashed rgba(163,102,232,0.4)", borderRadius: 8, fontSize: 12, color: "#a366e8", cursor: "pointer", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 };
const reinforcedBadgeStyle = { padding: "9px 12px", background: "rgba(163,102,232,0.1)", border: "1px solid rgba(163,102,232,0.3)", borderRadius: 8, fontSize: 12, color: "#a366e8", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 };

// Detalle como overlay flotante (portal a document.body) en vez de acordeón
// inline — así el grid de tarjetas colapsadas queda siempre parejo, sin que
// una tarjeta expandida empuje a las demás (mismo patrón que BeerInfoModal.jsx).
const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)",
  zIndex: 9998, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px",
};
const modalPanelStyle = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: "20px 18px 22px", width: "100%", maxWidth: 420, maxHeight: "85dvh",
  overflowY: "auto", boxShadow: "0 8px 40px rgba(0,0,0,0.6)",
};
const modalCloseBtnStyle = {
  background: "none", border: "none", color: "rgba(240,228,204,0.5)",
  cursor: "pointer", padding: "2px 4px", lineHeight: 1, flexShrink: 0, display: "flex",
};

export default BeerCard;
