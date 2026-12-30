import React, { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useTranslation } from "react-i18next";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat } from "@zxing/library";
import { useBeers } from "../hooks/useBeers";
import { useUserBeers } from "../hooks/useUserBeers";
import { supabase } from "../services/supabase";
import { compressImage, uploadUserBeerPhoto } from "../utils/photoUpload";
import { hashToString } from "../utils/perceptualHash";
import { insertTasting } from "../utils/tastings";
import { registerFirstTasting } from "../utils/registerBeer";
import { logActivity } from "../utils/activity";
import { soundClink } from "../utils/sounds";
import { computeEntryXP } from "../utils/xp";
import { matchBeerFromText, HIGH_CONFIDENCE_THRESHOLD } from "../utils/matchBeerFromText";
import BeerAutocomplete from "./BeerAutocomplete";
import SuggestBeerModal from "./SuggestBeerModal";
import VolumeSelector from "./VolumeSelector";
import LocationPicker from "./LocationPicker";
import RatingStars from "./ui/RatingStars";
import { XIcon, DeviceCameraIcon, SearchIcon, ChevronDownIcon, ChevronUpIcon, CheckIcon } from "@primer/octicons-react";

// Registro rápido de una cerveza (Fase G, ampliado en la Tanda S): abre la
// cámara directo, intenta identificar la cerveza por código de barras y,
// si no hay match, por el texto de la etiqueta vía ML Kit (offline, nunca
// sale del dispositivo — ver src/utils/matchBeerFromText.js). Si tampoco,
// cae al buscador por nombre con la foto ya adjunta.
//
// A partir de la Tanda S, "registro rápido" vuelve a ser un registro
// COMPLETO (valoración, comentario, ubicación, precio, cantidad) — mismos
// campos y mismas reglas de XP que el registro normal (BeerCard.js), solo
// que con un orden pensado para ir rápido: 1) foto, 2) cerveza, 3)
// valoración y comentario, 4) guardar, con lo opcional (ubicación/
// cantidad) plegado bajo "Más detalles".
const QuickRegisterModal = ({ onClose }) => {
  const { t } = useTranslation();
  const { beers } = useBeers();
  const { userBeers } = useUserBeers();
  const isNative = Capacitor.isNativePlatform();

  // init | search | ocrSuggestions | confirm | saving | saved
  const [phase, setPhase] = useState("init");
  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoHash, setPhotoHash] = useState(undefined);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [selectedBeer, setSelectedBeer] = useState(null);
  const [fromOcr, setFromOcr] = useState(false);
  const [ocrSuggestions, setOcrSuggestions] = useState([]);
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [cantidadMl, setCantidadMl] = useState(null);
  const [location, setLocation] = useState(null);
  const [showMore, setShowMore] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [error, setError] = useState("");
  const [savedXp, setSavedXp] = useState(0);
  const fileInputRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (isNative) attemptNativeCamera();
    return () => { if (closeTimerRef.current) clearTimeout(closeTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attemptNativeCamera = async () => {
    try {
      const { Camera, CameraResultType, CameraSource, CameraDirection } = await import("@capacitor/camera");
      const photo = await Camera.getPhoto({
        resultType: CameraResultType.Uri, source: CameraSource.Camera,
        direction: CameraDirection.Rear, quality: 90,
      });
      const res = await fetch(photo.webPath);
      const blob = await res.blob();
      await handlePhotoCaptured(blob, photo.path);
    } catch {
      // Cancelado o sin permiso de cámara — cae al buscador por nombre.
      setPhase("search");
    }
  };

  const handleWebFile = (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    handlePhotoCaptured(file, null);
  };

  const handlePhotoCaptured = async (fileOrBlob, nativePath) => {
    setError("");
    const { blob, hash } = await compressImage(fileOrBlob);
    setPhotoBlob(blob);
    setPhotoHash(hash);
    setPhotoPreview(URL.createObjectURL(blob));

    // 1) Código de barras — si hay match es exacto, no hace falta nada más.
    try {
      const reader = new BrowserMultiFormatReader();
      reader.possibleFormats = [
        BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      ];
      const img = new Image();
      const loaded = new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      img.src = URL.createObjectURL(blob);
      await loaded;
      const result = await reader.decodeFromImageElement(img);
      const code = result.getText();
      const match = beers.find((b) => b.codigo_barras === code);
      if (match) {
        setSelectedBeer(match);
        setFromOcr(false);
        setPhase("confirm");
        return;
      }
    } catch {
      // No se detectó código de barras — sigue al OCR/buscador.
    }

    // 2) Lectura de la etiqueta (ML Kit, offline, solo nativo). Nunca
    // registra sola: como mucho preselecciona con "¿Es esta?" a confirmar,
    // o muestra sugerencias para elegir.
    if (isNative && nativePath) {
      try {
        const { TextRecognition } = await import("@capacitor-mlkit/text-recognition");
        const ocrResult = await TextRecognition.processImage({ path: nativePath });
        const matches = matchBeerFromText(ocrResult.text, beers, 3);
        if (matches.length && matches[0].score >= HIGH_CONFIDENCE_THRESHOLD) {
          setSelectedBeer(matches[0].beer);
          setFromOcr(true);
          setPhase("confirm");
          return;
        }
        if (matches.length && matches[0].score > 0) {
          setOcrSuggestions(matches);
          setPhase("ocrSuggestions");
          return;
        }
      } catch {
        // ML Kit falló o no había texto legible — cae al buscador manual.
      }
    }
    setPhase("search");
  };

  const handleSelectBeer = (beer) => {
    setSelectedBeer(beer);
    setFromOcr(false);
    setPhase("confirm");
  };

  const alreadyOwned = selectedBeer && userBeers.some((u) => u.beer_id === selectedBeer.id);
  const xpPreview = alreadyOwned ? 3 : computeEntryXP({ rating, comment, photo: photoBlob ? "x" : "" });

  const handleConfirm = async () => {
    setPhase("saving");
    setError("");
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setError(t("quickRegister.saveError")); setPhase("confirm"); return; }

    let photoUrl = "";
    let hashStr;
    if (photoBlob) {
      photoUrl = await uploadUserBeerPhoto(supabase, session.user.id, selectedBeer.nombre, selectedBeer.id, photoBlob);
      hashStr = hashToString(photoHash);
    }

    const trimmedComment = comment.trim();
    const locationFields = {
      location_lat: location?.lat ?? null,
      location_lng: location?.lng ?? null,
      location_name: location?.name ?? null,
      location_public: location?.isPublic ?? true,
      price_paid: location?.price ?? null,
    };

    if (alreadyOwned) {
      // Ya está en el cuaderno — re-cata liviana (mismo patrón que
      // handleQuickTasting en MiCuaderno.js): no toca la foto/rating
      // representativos salvo lo que esta cata trae de nuevo.
      const { error: tastingError } = await insertTasting(supabase, session.user.id, selectedBeer.id, {
        rating: rating !== "" ? Number(rating) : null,
        comment: trimmedComment || null,
        user_photo_url: photoUrl || null,
        cantidad_ml: cantidadMl || null,
        ...locationFields,
        ...(hashStr !== undefined ? { photo_hash: hashStr } : {}),
      });
      if (tastingError) { setError(t("quickRegister.saveError")); setPhase("confirm"); return; }
      await logActivity(session.user.id, selectedBeer.id, { comment: trimmedComment, photo: photoUrl });
      soundClink();
      setSavedXp(3);
      finishWithSuccess();
      return;
    }

    const result = await registerFirstTasting(supabase, selectedBeer, {
      photoUrl, photoHash: hashStr, comment: trimmedComment, rating,
      location: location || (locationFields.price_paid != null ? { price: locationFields.price_paid, isPublic: true } : null),
      cantidadMl,
    });
    if (result.error) { setError(t("quickRegister.saveError")); setPhase("confirm"); return; }
    setSavedXp(xpPreview);
    finishWithSuccess();
  };

  // D4/S4 — antes `onClose()` se llamaba apenas terminaba el guardado: el
  // modal (zIndex 100000, tapa toda la pantalla) desaparecía de golpe justo
  // cuando la pantalla de debajo todavía estaba recalculando su lista tras
  // el evento global `onBeerRegistered` (logros/insignias/refetch), así que
  // durante ese hueco no había nada pintado todavía — eso es la "pantalla
  // en blanco" de ~1s. Ahora se muestra una confirmación breve (XP ganado)
  // DENTRO del propio modal, que sigue tapando la pantalla mientras esa
  // recarga de fondo termina, y recién entonces se cierra.
  const finishWithSuccess = () => {
    setPhase("saved");
    closeTimerRef.current = setTimeout(onClose, 900);
  };

  const handleBackToSearch = () => {
    setSelectedBeer(null);
    setFromOcr(false);
    setComment("");
    setRating("");
    setPhase("search");
  };

  return (
    <div style={overlayStyle} onClick={phase === "saving" || phase === "saved" ? undefined : onClose}>
      <div style={{ ...modalStyle, ...(phase === "saved" ? modalSavedStyle : null) }} onClick={(e) => e.stopPropagation()}>
        {phase !== "saved" && (
          <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
            <h2 style={{ margin: 0, flex: 1, fontFamily: "'Playfair Display', serif", color: "#f0e4cc", fontSize: 19 }}>
              {t("quickRegister.title")}
            </h2>
            {phase !== "saving" && (
              <button onClick={onClose} style={{ background: "none", border: "none", color: "#9a7d62", cursor: "pointer", lineHeight: 1, display: "flex" }}>
                <XIcon size={20} />
              </button>
            )}
          </div>
        )}

        {phase === "init" && !isNative && (
          <div>
            <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 18px", lineHeight: 1.5 }}>
              {t("quickRegister.introSubtitle")}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleWebFile}
              style={{ display: "none" }}
            />
            <button onClick={() => fileInputRef.current?.click()} style={primaryBtnStyle}>
              <DeviceCameraIcon size={16} /> {t("quickRegister.takePhotoBtn")}
            </button>
            <button onClick={() => setPhase("search")} style={secondaryLinkStyle}>
              <SearchIcon size={13} /> {t("quickRegister.searchInsteadBtn")}
            </button>
          </div>
        )}

        {phase === "init" && isNative && (
          <p style={{ color: "#9a7d62", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
            {t("quickRegister.openingCamera")}
          </p>
        )}

        {phase === "search" && (
          <div>
            {photoPreview && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                <img src={photoPreview} alt="" style={{ width: 56, height: 56, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
                <p style={{ margin: 0, fontSize: 12, color: "#9a7d62", lineHeight: 1.4 }}>
                  {t("quickRegister.photoAttachedHint")}
                </p>
              </div>
            )}
            <BeerAutocomplete
              beers={beers}
              onSelect={handleSelectBeer}
              placeholder={t("quickRegister.searchPlaceholder")}
              autoFocus
            />
            <button
              onClick={() => setShowSuggest(true)}
              style={secondaryLinkStyle}
            >
              {t("quickRegister.notFoundBtn")}
            </button>
          </div>
        )}

        {phase === "ocrSuggestions" && (
          <div>
            {photoPreview && (
              <img src={photoPreview} alt="" style={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 8, marginBottom: 12 }} />
            )}
            <p style={{ margin: "0 0 10px", fontSize: 12, color: "#9a7d62" }}>
              {t("quickRegister.ocrSuggestionsHint")}
            </p>
            {ocrSuggestions.map(({ beer, score }) => (
              <button
                key={beer.id}
                onClick={() => handleSelectBeer(beer)}
                style={suggestionCardStyle}
              >
                {beer.foto_thumb_url && (
                  <img src={beer.foto_thumb_url} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover", flexShrink: 0 }} />
                )}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 700, fontSize: 14, color: "#f0e4cc" }}>{beer.nombre}</span>
                  <span style={{ display: "block", fontSize: 11, color: "#9a7d62" }}>{beer.estilo}</span>
                </span>
                <span style={{ fontSize: 11, color: "#8b6b2e", flexShrink: 0 }}>{score}%</span>
              </button>
            ))}
            <button onClick={() => setPhase("search")} style={secondaryLinkStyle}>
              <SearchIcon size={13} /> {t("quickRegister.searchInsteadBtn")}
            </button>
          </div>
        )}

        {(phase === "confirm" || phase === "saving") && selectedBeer && (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              {photoPreview ? (
                <img src={photoPreview} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
              ) : selectedBeer.foto_url ? (
                <img src={selectedBeer.foto_url} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
              ) : null}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: 16, color: "#f0e4cc" }}>{selectedBeer.nombre}</p>
                <p style={{ margin: "3px 0 0", fontSize: 12, color: "#9a7d62" }}>{selectedBeer.estilo}</p>
              </div>
            </div>

            {fromOcr && phase === "confirm" && (
              <div style={ocrBannerStyle}>
                <span>{t("quickRegister.ocrConfirmHint")}</span>
                <button type="button" onClick={handleBackToSearch} style={ocrChangeBtnStyle}>
                  {t("quickRegister.ocrChangeBtn")}
                </button>
              </div>
            )}

            {alreadyOwned && (
              <p style={{ margin: "0 0 14px", fontSize: 12, color: "#c07a3f", lineHeight: 1.5 }}>
                {t("quickRegister.alreadyOwnedHint")}
              </p>
            )}

            {phase !== "saving" && (
              <div style={{ marginBottom: 14 }}>
                <label style={fieldLabelStyle}>{t("beerform.ratingLabel")}</label>
                <RatingStars value={rating} onChange={setRating} size={22} />
              </div>
            )}

            {phase !== "saving" && (
              <div style={{ marginBottom: 14 }}>
                <label style={fieldLabelStyle}>{t("quickRegister.commentLabel")}</label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value.slice(0, 400))}
                  placeholder={t("quickRegister.commentPlaceholder")}
                  rows={2}
                  maxLength={400}
                  style={textareaStyle}
                  spellCheck="true"
                  autoCorrect="on"
                  autoCapitalize="sentences"
                />
              </div>
            )}

            {phase !== "saving" && (
              <>
                <button type="button" onClick={() => setShowMore((v) => !v)} style={moreDetailsBtnStyle}>
                  <span>{t("beerform.moreDetailsLabel")}</span>
                  {showMore ? <ChevronUpIcon size={16} /> : <ChevronDownIcon size={16} />}
                </button>
                {showMore && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ marginBottom: 14 }}>
                      <VolumeSelector value={cantidadMl} onChange={setCantidadMl} />
                    </div>
                    <div style={{ marginBottom: 4 }}>
                      <LocationPicker value={location} onChange={setLocation} />
                    </div>
                  </div>
                )}
              </>
            )}

            {error && <p style={{ margin: "14px 0 0", fontSize: 12, color: "#c07a3f" }}>{error}</p>}

            <button onClick={handleConfirm} disabled={phase === "saving"} style={{ ...primaryBtnStyle, marginTop: 16, opacity: phase === "saving" ? 0.6 : 1 }}>
              {phase === "saving" ? t("quickRegister.saving") : t("quickRegister.confirmBtn", { xp: xpPreview })}
            </button>
            {phase !== "saving" && (
              <button onClick={handleBackToSearch} style={secondaryLinkStyle}>
                {t("quickRegister.backBtn")}
              </button>
            )}
          </div>
        )}

        {phase === "saved" && (
          <div style={savedContentStyle}>
            <span style={savedCheckStyle}><CheckIcon size={28} /></span>
            <p style={{ margin: "12px 0 2px", fontSize: 16, fontWeight: 700, color: "#f0e4cc" }}>
              {t("quickRegister.savedTitle")}
            </p>
            <p style={{ margin: 0, fontSize: 13, color: "#d4af37", fontWeight: 700 }}>
              +{savedXp} XP
            </p>
          </div>
        )}
      </div>

      {showSuggest && (
        <SuggestBeerModal onClose={() => setShowSuggest(false)} t={t} />
      )}
    </div>
  );
};

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: 100000, padding: 16,
};
const modalStyle = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: 28, width: "100%", maxWidth: 420, maxHeight: "85dvh", overflowY: "auto",
  boxSizing: "border-box",
  transition: "opacity 0.25s ease",
};
const modalSavedStyle = { padding: "36px 28px" };
const savedContentStyle = { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" };
const savedCheckStyle = {
  width: 56, height: 56, borderRadius: "50%", background: "rgba(212,175,55,0.15)",
  border: "1px solid rgba(212,175,55,0.4)", color: "#d4af37",
  display: "flex", alignItems: "center", justifyContent: "center",
};
const primaryBtnStyle = {
  width: "100%", padding: "12px 0", borderRadius: 8, border: "none",
  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
  background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: "pointer",
  minHeight: 44,
};
const secondaryLinkStyle = {
  width: "100%", marginTop: 12, padding: "8px 0", background: "none", border: "none",
  color: "#8b6b2e", fontSize: 13, fontWeight: 600, cursor: "pointer",
  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
  textDecoration: "underline", textDecorationColor: "#9a7d62", minHeight: 44,
};
const fieldLabelStyle = {
  display: "block", fontSize: 11, fontWeight: 700, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 7,
};
const textareaStyle = {
  width: "100%", padding: "9px 12px", borderRadius: 8,
  background: "#0d0a06", border: "1px solid #2e2215", color: "#f0e4cc",
  fontSize: 13, outline: "none", boxSizing: "border-box", resize: "none",
  fontFamily: "Inter, sans-serif",
};
const moreDetailsBtnStyle = {
  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
  background: "none", border: "none", borderTop: "1px solid #2e2215", padding: "12px 0 6px",
  color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 44,
};
const suggestionCardStyle = {
  width: "100%", display: "flex", alignItems: "center", gap: 10,
  background: "#0d0a06", border: "1px solid #2e2215", borderRadius: 10,
  padding: "8px 10px", marginBottom: 8, cursor: "pointer", minHeight: 56,
  textAlign: "left",
};
const ocrBannerStyle = {
  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
  background: "rgba(212,175,55,0.1)", border: "1px solid rgba(212,175,55,0.3)",
  borderRadius: 8, padding: "8px 12px", marginBottom: 14, fontSize: 12, color: "#d4af37",
};
const ocrChangeBtnStyle = {
  background: "none", border: "none", color: "#d4af37", fontSize: 12, fontWeight: 700,
  textDecoration: "underline", cursor: "pointer", flexShrink: 0, padding: "6px 0",
};

export default QuickRegisterModal;
