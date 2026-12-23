import React, { useState, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import { NATIVE_CARD_SHADOW } from "../utils/nativeElevation";
import { useTranslation } from "react-i18next";
import { getCountryName, getCountryAbbrev } from "../utils/countryDisplay";
import CardMeta from "./ui/CardMeta";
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
import { RAREZA_COLECCIONABLE, RAREZA_BADGE } from "../utils/rareza";
import DualPhotoVerification from "./DualPhotoVerification";
import { CheckIcon, XIcon, ShieldCheckIcon, DeviceCameraIcon, InfoIcon, ChevronDownIcon, ChevronUpIcon, TrashIcon, BeakerIcon } from "@primer/octicons-react";
import RarityChip from "./ui/RarityChip";
import RatingStars from "./ui/RatingStars";

const BeerCard = ({ beer, myBeerData, onSaved, isInMyBeers, onVerMapa, isTrending, autoOpen, onAutoOpened }) => {
  const { t, i18n } = useTranslation();
  const [expanded,  setExpanded]  = useState(false);
  const cardRef = useRef(null);
  // Ya no se pide cantidad al registrar (decisión de Mario): el primer
  // registro siempre implica 1 cata real; al editar una entrada ya
  // existente, times se manda tal cual estaba (nadie lo toca desde la UI,
  // ver get_beer_tried_by() en MapaMundial/OriginMapPanel, que sí lo lee).
  const times = myBeerData?.times ?? 1;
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
  const [showMore,   setShowMore]  = useState(false);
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

  const hasPhoto = !!(beer.foto_thumb_url || beer.foto_url);
  const rarezaStyle = RAREZA_BADGE[beer.rareza] || RAREZA_BADGE.comun;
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
        onClick={hasPhoto ? (e) => { e.stopPropagation(); setLightboxCaption(t("beerInfo.imageRights")); setLightboxSrc(beer.foto_url || beer.foto_thumb_url); } : undefined}
        style={{
          position: "relative", aspectRatio: "4/5", borderRadius: "8px",
          background: "#0a080e", overflow: "hidden", cursor: hasPhoto ? "zoom-in" : "default",
        }}
      >
        {hasPhoto ? (
          <img
            src={beer.foto_thumb_url || beer.foto_url}
            alt={beer.nombre}
            loading="lazy"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : (
          // F2b: 36 cervezas nuevas entraron sin foto (Mario las sube
          // después) — antes esto era un <img src=""> roto (icono de
          // imagen rota del navegador + el alt superpuesto). Placeholder
          // de línea con el color de la rareza, nada clicable (no hay
          // nada que ampliar).
          <div style={{
            width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
            background: rarezaStyle.bg, color: rarezaStyle.color,
          }}>
            <BeakerIcon size={36} />
          </div>
        )}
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
        {/* Ya no reserva 2 líneas fijas — un nombre corto (una sola línea)
            dejaba un hueco muerto antes de la meta. Los nombres largos
            siguen recortando a 2 líneas (WebkitLineClamp), solo que ahora
            la altura la pone el contenido real, no un mínimo fijo. */}
        <p style={{
          margin: "0 0 3px", fontSize: 15, fontWeight: 700, color: "#f0e4cc",
          lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
          overflow: "hidden", overflowWrap: "break-word", wordBreak: "break-word",
        }}>
          {beer.nombre}
        </p>

        {/* Meta en una sola línea: el país (y el grado) nunca se recortan,
            solo el estilo pierde texto con elipsis si no entra (pedido
            explícito — antes un join único con ellipsis podía recortar el
            país igual que el estilo). Ver CardMeta.jsx. */}
        <CardMeta
          estilo={beer.estilo?.split(" / ")[0]}
          country={getCountryAbbrev(beer.pais)}
          alcohol={beer.alcohol && `${beer.alcohol}%`}
          style={{ marginBottom: 5, fontSize: 13, color: "#9a7d62" }}
        />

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

      {/* ── Detalle: overlay flotante, no empuja el grid (Spotify/Untappd) ──
          D3: formulario corto — cabecera compacta, puntuación en una fila
          táctil (RatingStars), cantidad en un único PickerSheet (ver
          VolumeSelector), foto en una línea, ubicación en una línea
          (LocationPicker), y comentario plegado bajo "Más detalles". Botón
          principal fijo al fondo del panel (fuera del área con scroll). */}
      {expanded && ReactDOM.createPortal(
        <div style={overlayStyle} onClick={() => setExpanded(false)}>
        <div style={modalPanelStyle} onClick={(e) => e.stopPropagation()}>
          <div style={modalScrollStyle}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 14 }}>
            {beer.foto_url && (
              <img
                src={beer.foto_url}
                alt={beer.nombre}
                loading="lazy"
                style={{ width: 48, height: 48, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
              />
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: "#f0e4cc", lineHeight: 1.3 }}>
                {beer.nombre}
              </p>
              <CardMeta
                estilo={beer.estilo}
                country={getCountryName(beer.pais, i18n.language)}
                alcohol={beer.alcohol && `${beer.alcohol}%`}
                style={{ marginTop: 3, fontSize: 12, color: "#9a7d62" }}
              />
            </div>
            <button onClick={() => setExpanded(false)} style={modalCloseBtnStyle}>
              <XIcon size={18} />
            </button>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>
              {t("beerform.ratingLabel")} <XpBadge xp={XP_VALUES.RATING} />
            </label>
            <RatingStars value={rating} onChange={(v) => setRating(v)} />
          </div>

          <div style={fieldStyle}>
            <VolumeSelector value={cantidadMl} onChange={setCantidadMl} />
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>
              {t("beerform.photoLabel")} <XpBadge xp={XP_VALUES.PHOTO} />
              {!photoUrl && <span style={requiredHintStyle}>{t("beerform.photoRequiredHint")}</span>}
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
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {photoUrl ? (
                <img
                  src={photoUrl} alt="Tu foto"
                  loading="lazy"
                  style={{ width: 56, height: 56, borderRadius: 8, objectFit: "cover", cursor: "pointer", flexShrink: 0 }}
                  onClick={() => { setLightboxCaption(null); setLightboxSrc(photoUrl); }}
                />
              ) : (
                <div style={photoPlaceholderStyle}>
                  <DeviceCameraIcon size={20} />
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                style={{ ...photoRowBtnStyle, opacity: uploading ? 0.6 : 1 }}
              >
                {uploading ? t("beerform.uploading") : (photoUrl ? t("beerform.changePhotoBtn") : t("beerform.uploadPhotoBtn"))}
              </button>
              {photoUrl && (
                <button type="button" onClick={handleRemovePhoto} aria-label={t("beerform.removePhotoBtn")} style={clearPhotoBtnStyle}>
                  <TrashIcon size={14} />
                </button>
              )}
            </div>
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

          <div style={fieldStyle}>
            <LocationPicker value={location} onChange={setLocation} />
          </div>

          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            style={moreDetailsBtnStyle}
          >
            <span>{t("beerform.moreDetailsLabel")}</span>
            {showMore ? <ChevronUpIcon size={16} /> : <ChevronDownIcon size={16} />}
          </button>

          {showMore && (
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
          )}

          {isComplete && (
            <div style={bonusBannerStyle}>
              {t("beerform.bonusComplete", { xp: XP_VALUES.COMPLETE_BONUS })}
            </div>
          )}
          </div>

          <div style={stickyFooterStyle}>
            <button
              onClick={handleSave}
              disabled={saving || (!isInMyBeers && !photoUrl.trim())}
              style={{ ...saveBtn, opacity: (saving || (!isInMyBeers && !photoUrl.trim())) ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
            >
              {saving
                ? t("beerform.saving")
                : (<><CheckIcon size={14} /> {t(isInMyBeers ? "beerform.saveBtn" : "beerform.registerBtn", { xp: xpPreview })}</>)}
            </button>
          </div>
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
const photoRowBtnStyle  = { flex: 1, height: 44, padding: "0 14px", background: "#16110a", border: "1px solid #2e2215", borderRadius: 10, fontSize: 13, color: "#9a7d62", cursor: "pointer", fontWeight: 600, textAlign: "left" };
const photoPlaceholderStyle = {
  width: 56, height: 56, borderRadius: 8, flexShrink: 0,
  background: "#16110a", border: "1.5px dashed #3a2e20",
  display: "flex", alignItems: "center", justifyContent: "center", color: "#6b4f32",
};
const clearPhotoBtnStyle = { width: 44, height: 44, flexShrink: 0, background: "#2a0a0a", border: "1px solid #8b2020", borderRadius: 10, color: "#c07a3f", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" };
const requiredHintStyle = { marginLeft: 6, fontSize: 10, color: "#c07a3f", textTransform: "none", fontWeight: 600 };
const moreDetailsBtnStyle = {
  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
  background: "none", border: "none", borderTop: "1px solid #2e2215", borderBottom: "1px solid #2e2215",
  padding: "10px 2px", margin: "4px 0 8px", color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer",
};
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
  width: "100%", maxWidth: 420, maxHeight: "85dvh",
  display: "flex", flexDirection: "column",
  boxShadow: "0 8px 40px rgba(0,0,0,0.6)", overflow: "hidden",
};
// D3: el botón principal queda fuera del área con scroll, así se ve
// siempre "pegado" al fondo del panel sin tapar contenido ni taparse con
// el teclado (el panel entero usa dvh, se encoge con el teclado en vez de
// quedar cubierto).
const modalScrollStyle = { padding: "20px 18px 4px", overflowY: "auto", flex: 1 };
const stickyFooterStyle = {
  padding: "10px 18px calc(14px + env(safe-area-inset-bottom, 0px))",
  borderTop: "1px solid #2e2215", flexShrink: 0,
};
const modalCloseBtnStyle = {
  background: "none", border: "none", color: "rgba(240,228,204,0.5)",
  cursor: "pointer", padding: "2px 4px", lineHeight: 1, flexShrink: 0, display: "flex",
};

export default BeerCard;
