import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import ReactDOM from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useIsMobile } from "../hooks/useIsMobile";
import { getCountryName } from "../utils/countryDisplay";
import BeerInfoModal from "../components/BeerInfoModal";
import ConfirmModal from "../components/ConfirmModal";
import CollectionCard from "../components/CollectionCard";
import BeerFilters from "../components/BeerFilters";
import { useMyBeers } from "../hooks/useMyBeers";
import { onBeerRegistered } from "../utils/beerEvents";
import NativePullToRefresh from "../components/NativePullToRefresh";
import { onActiveTabTapped } from "../utils/tabTapReset";
import { useBackClose } from "../hooks/useBackClose";
import { useCollectibleBeers } from "../hooks/useCollectibleBeers";
import { useUserStats } from "../hooks/useUserStats";
import { supabase } from "../services/supabase";
import { getLevelInfo, XP_VALUES } from "../utils/xp";
import { updateStreak } from "../utils/streak";
import { fetchAchievementStats, checkAndAwardAchievements, checkSeriesAchievements } from "../utils/achievements";
import { checkAndAwardBadges } from "../utils/badges";
import { fetchWeeklyChallengeProgress, checkAndAwardWeeklyChallenge } from "../utils/weeklyChallenge";
import { logActivity } from "../utils/activity";
import Lightbox from "../components/Lightbox";
import LocationPicker from "../components/LocationPicker";
import { toastSave, toastAchievements, toastBadges, toastLevelUp } from "../utils/toast";
import { celebrateLevel, celebrateAchievement } from "../utils/celebrate";
import { soundClink, soundLevelUp, soundAchievement } from "../utils/sounds";
import { hashToString } from "../utils/perceptualHash";
import { compressImage, uploadUserBeerPhoto } from "../utils/photoUpload";
import { insertTasting, updateLatestTasting } from "../utils/tastings";
import TastingGalleryModal from "../components/TastingGalleryModal";
import TastingHistorial from "../components/TastingHistorial";
import QuickTastingWidget from "../components/QuickTastingWidget";
import QuickTastingModal from "../components/QuickTastingModal";
import GlassesTab from "./GlassesTab";
import DualPhotoVerification from "../components/DualPhotoVerification";
import { RAREZA_BADGE } from "../utils/rareza";
import RarityChip from "../components/ui/RarityChip";
import SegmentedTabs from "../components/ui/SegmentedTabs";
import FilterButton from "../components/ui/FilterButton";
import PickerSheet from "../components/ui/PickerSheet";
import RatingStars from "../components/ui/RatingStars";
import { getCountryAbbrev } from "../utils/countryDisplay";
import CardMeta from "../components/ui/CardMeta";
import {
  BookIcon, DiamondIcon, BeakerIcon, ContainerIcon, LockIcon, DeviceCameraIcon, TrashIcon,
  CheckIcon, SearchIcon, XIcon, ShieldCheckIcon, InfoIcon,
} from "@primer/octicons-react";

// Mismo helper que Dashboard.js/OriginMapPanel.js — no está extraído a un
// util compartido en este proyecto, se duplica igual que en esos dos.
function normalizeStr(str) {
  if (!str) return "";
  const nfd = str.normalize("NFD");
  let out = "";
  for (let i = 0; i < nfd.length; i++) {
    const code = nfd.charCodeAt(i);
    if (code < 0x0300 || code > 0x036f) out += nfd[i];
  }
  return out.toLowerCase();
}

// H2: "Última: hace 3 días" — mismo criterio de granularidad que
// Feed.js/timeAgo (minutos/horas/días), pero con las etiquetas propias de
// esta tarjeta ("Última: ..." en vez de solo el tiempo relativo) y sin
// los tramos de minutos/horas (acá no importa tanto la precisión fina,
// la cata más reciente casi siempre fue "hoy" o hace unos días).
function formatLastTasting(iso, t) {
  if (!iso) return null;
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return t("notebook.lastTastingToday");
  if (days === 1) return t("notebook.lastTastingYesterday");
  return t("notebook.lastTastingDaysAgo", { count: days });
}

const RAREZA_ORDER  = ["mitica", "legendaria", "epica", "rara", "poco_comun", "comun"];
const RAREZA_STYLE = {
  comun:      { border: "1px solid #2e2215",      glow: "none" },
  poco_comun: { border: "1.5px solid #2d6645",    glow: "none" },
  rara:       { border: "2px solid #1a6fa8",       glow: "0 0 8px 2px rgba(26,111,168,0.25)" },
  epica:      { border: "2px solid #7c3aed",       glow: "0 0 8px 2px rgba(124,58,237,0.3)" },
  legendaria: { border: "2px solid #b8940a",       glow: "0 0 12px 4px rgba(212,175,55,0.3)" },
  mitica:     { border: "2px solid #9020d0",       glow: "0 0 12px 4px rgba(144,32,208,0.4)" },
};

const overlayS = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16,
};
const panelS = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: "24px 20px", width: "100%", maxWidth: 420, boxShadow: "0 8px 40px rgba(0,0,0,0.7)",
};

// ── LockedCard ─────────────────────────────────────────────────────────────────
const LockedCard = ({ beer, onClick }) => {
  const rs = RAREZA_STYLE[beer.rareza] || RAREZA_STYLE.comun;

  return (
    <div
      onClick={() => onClick(beer)}
      style={{
        borderRadius: 14, overflow: "hidden", cursor: "pointer",
        border: rs.border, background: "#1c1409", opacity: 0.7,
        transition: "opacity 0.15s, transform 0.15s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; e.currentTarget.style.transform = "scale(1.02)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.opacity = "0.7"; e.currentTarget.style.transform = "scale(1)"; }}
    >
      <div style={{ position: "relative", aspectRatio: "3/4", overflow: "hidden" }}>
        <img
          src={beer.foto_thumb_url || beer.foto_url}
          alt={beer.nombre}
          loading="lazy"
          style={{
            width: "100%", height: "100%", objectFit: "cover",
            filter: "grayscale(1) brightness(0.55)", display: "block",
          }}
        />
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.25)", color: "#f0e4cc",
          filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))",
        }}>
          <LockIcon size={32} />
        </div>
        <div style={{ position: "absolute", top: 8, right: 8 }}>
          <RarityChip rareza={beer.rareza} style={{ background: "rgba(0,0,0,0.65)" }} />
        </div>
      </div>
      <div style={{ padding: "10px 12px 12px", background: "#160f07" }}>
        <p style={{
          margin: "0 0 2px", fontWeight: 700, fontSize: 12, color: "#9a7d62",
          fontFamily: "'Playfair Display', serif", lineHeight: 1.3,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          {beer.nombre}
        </p>
        <p style={{ margin: 0, fontSize: 12, color: "#9a7d62" }}>
          {beer.estilo || "—"}
        </p>
      </div>
    </div>
  );
};

// ── LockedInfoModal ────────────────────────────────────────────────────────────
const LockedInfoModal = ({ beer, onClose }) => {
  const { t } = useTranslation();
  return (
    <div style={overlayS} onClick={onClose}>
      <div style={{ ...panelS, textAlign: "center", padding: "36px 28px" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontSize: 56, marginBottom: 14 }}>🔒</div>
        <p style={{
          margin: "0 0 6px", fontSize: 15, fontWeight: 700, color: "#9a7d62",
          fontFamily: "'Playfair Display', serif",
        }}>
          {beer.nombre}
        </p>
        <span style={{
          display: "inline-block", padding: "3px 10px", borderRadius: 20,
          fontSize: 12, fontWeight: 700, marginBottom: 20,
          background: "rgba(90,70,50,0.15)", color: "#9a7d62", border: "1px solid rgba(90,70,50,0.3)",
        }}>
          {beer.rareza ? t(`rareza.${beer.rareza}`) : t("rareza.unknown")}
        </span>
        <p style={{ color: "#8b6b2e", fontSize: 14, lineHeight: 1.6, margin: "0 0 8px" }}>
          {t("coleccion.lockedNotYet")}
        </p>
        <p style={{ color: "#9a7d62", fontSize: 12, lineHeight: 1.6, margin: "0 0 24px" }}>
          {t("coleccion.lockedHint")}
        </p>
        <button onClick={onClose}
          style={{
            padding: "10px 28px", borderRadius: 8, border: "none",
            background: "#2a1e0f", color: "#8b6b2e", fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}>
          {t("coleccion.closeBtn")}
        </button>
      </div>
    </div>
  );
};

// ── BeerColeccionTab (Pokédex de cervezas) ──────────────────────────────────────
// G2: `header` — lo que viva ARRIBA de este contenido (pestañas
// Cuaderno/Colección y/o Cervezas/Copas) tiene que entrar DENTRO del
// mismo NativePullToRefresh para que viaje con el resto al tirar hacia
// abajo, igual que en Dashboard.js (La Barra) — antes quedaba fuera y se
// veía fijo mientras el resto del contenido sí se desplazaba.
const BeerColeccionTab = ({ header }) => {
  const { t } = useTranslation();
  const { items, loading, refetch } = useCollectibleBeers();
  const [nameSearch,    setNameSearch]    = useState("");
  const [rarezaFilter,  setRarezaFilter]  = useState("all");
  const [familiaFilter, setFamiliaFilter] = useState("all");
  const [showFilter,    setShowFilter]    = useState("all");
  const [lockedModal,   setLockedModal]   = useState(null);

  if (loading) {
    return (
      <div>
        {header}
        <div style={{ textAlign: "center", padding: "60px 20px", color: "#9a7d62" }}>
          <p style={{ fontSize: 14 }}>{t("coleccion.loadingBeers")}</p>
        </div>
      </div>
    );
  }

  const families = [...new Set(items.map((b) => b.familia).filter(Boolean))].sort();

  const visible = items
    .filter((b) => !nameSearch || normalizeStr(b.nombre).includes(normalizeStr(nameSearch)))
    .filter((b) => rarezaFilter  === "all" || b.rareza  === rarezaFilter)
    .filter((b) => familiaFilter === "all" || b.familia === familiaFilter)
    .filter((b) => showFilter === "all" || (showFilter === "owned" ? b.owned : !b.owned))
    .sort((a, b) => {
      const rd = RAREZA_ORDER.indexOf(a.rareza ?? "comun") - RAREZA_ORDER.indexOf(b.rareza ?? "comun");
      if (rd !== 0) return rd;
      if (a.owned !== b.owned) return a.owned ? -1 : 1;
      return (a.nombre || "").localeCompare(b.nombre || "");
    });

  const ownedCount = items.filter((b) => b.owned).length;
  const totalCount = items.length;
  const pct = totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0;

  return (
    <NativePullToRefresh onRefresh={() => refetch({ silent: true })}>
    <div>
      {header}
      {/* Un único contador (antes se repetía: título "Colección" acá +
          "7/23" acá Y en el párrafo de abajo). El título ya lo dice la
          pestaña (SegmentedTabs de arriba), así que no hace falta
          repetirlo acá. */}
      <div style={{
        background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12,
        padding: "16px 18px", marginBottom: 16,
      }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
          <span style={{ fontSize: 14, color: "#9a7d62" }}>
            <strong style={{ color: "#f0e4cc", fontSize: 18 }}>{ownedCount}</strong> / {totalCount} {t("coleccion.obtainedSuffix")}
          </span>
          <span style={{ fontSize: 12, color: "#9a7d62", marginLeft: "auto" }}>{pct}%</span>
        </div>
        <div style={{ height: 6, background: "#2e2215", borderRadius: 10, overflow: "hidden" }}>
          <div style={{
            height: "100%", borderRadius: 10, width: `${pct}%`,
            background: pct === 100
              ? "linear-gradient(90deg, #d4af37, #c07a3f)"
              : "linear-gradient(90deg, #4a90d9, #d4af37)",
            transition: "width 0.5s ease",
          }} />
        </div>
        {totalCount > 0 && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            {RAREZA_ORDER.filter((r) => items.some((b) => b.rareza === r)).map((r) => {
              const tot = items.filter((b) => b.rareza === r).length;
              const got = items.filter((b) => b.rareza === r && b.owned).length;
              return (
                <span key={r} style={{
                  display: "inline-flex", alignItems: "center", gap: 5,
                  fontSize: 12, padding: "3px 9px", borderRadius: 20,
                  background: "rgba(0,0,0,0.3)", color: got === tot ? "#d4af37" : "#9a7d62",
                  border: "1px solid #2e2215",
                }}>
                  <span aria-hidden="true" style={{
                    width: 7, height: 7, borderRadius: "50%", flexShrink: 0,
                    background: (RAREZA_BADGE[r] || RAREZA_BADGE.comun).color,
                  }} />
                  {got}/{tot}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
          <span style={{
            position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)",
            color: "#9a7d62", pointerEvents: "none", display: "flex",
          }}>
            <SearchIcon size={14} />
          </span>
          <input
            type="text"
            value={nameSearch}
            onChange={(e) => setNameSearch(e.target.value)}
            placeholder={t("coleccion.searchBeersPlaceholder")}
            style={{
              width: "100%", minHeight: 44, boxSizing: "border-box",
              padding: "9px 32px 9px 34px",
              background: "#1c1409", border: "1px solid #2e2215",
              borderRadius: 8, color: "#f0e4cc", fontSize: 14, outline: "none",
            }}
          />
          {nameSearch && (
            <button onClick={() => setNameSearch("")}
              style={{
                position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
                background: "none", border: "none", color: "#9a7d62",
                cursor: "pointer", lineHeight: 1, display: "flex",
              }}>
              <XIcon size={16} />
            </button>
          )}
        </div>

        {/* Mismo botón "Filtros" + panel que La Barra (BeerFilters.js),
            extraído a components/ui/FilterButton.jsx — reemplaza a los
            tres desplegables sueltos que había acá. */}
        <FilterButton active={rarezaFilter !== "all" || familiaFilter !== "all" || showFilter !== "all"}>
          <PickerSheet
            label={t("coleccion.filterAllRareza")}
            value={rarezaFilter}
            onChange={setRarezaFilter}
            options={[
              { value: "all", label: t("coleccion.filterAllRareza") },
              ...RAREZA_ORDER.filter((r) => items.some((b) => b.rareza === r)).map((r) => ({ value: r, label: t(`rareza.${r}`) })),
            ]}
          />
          {families.length > 0 && (
            <PickerSheet
              label={t("coleccion.filterAllFamilia")}
              value={familiaFilter}
              onChange={setFamiliaFilter}
              options={[
                { value: "all", label: t("coleccion.filterAllFamilia") },
                ...families.map((f) => ({ value: f, label: f })),
              ]}
            />
          )}
          <PickerSheet
            label={t("coleccion.filterAllShow")}
            value={showFilter}
            onChange={setShowFilter}
            options={[
              { value: "all", label: t("coleccion.filterAllShow") },
              { value: "owned", label: t("coleccion.filterOwned") },
              { value: "locked", label: t("coleccion.filterLocked") },
            ]}
          />
        </FilterButton>
      </div>

      {/* paddingBottom ~80px — el FAB de Registro Rápido flota fijo sobre
          esta pantalla (ver FAB_VISIBLE_PATHS en NativeShell.js, incluye
          "/cuaderno" entero) y tapaba las últimas tarjetas al hacer
          scroll hasta el final. */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))",
        gap: 14, paddingBottom: 80,
      }}>
        {visible.map((beer) =>
          beer.owned ? (
            <CollectionCard key={beer.id} beer={beer} />
          ) : (
            <LockedCard key={beer.id} beer={beer} onClick={(b) => setLockedModal(b)} />
          )
        )}
      </div>

      {visible.length === 0 && (
        <div style={{ textAlign: "center", padding: "40px 0", color: "#9a7d62" }}>
          <p>{t("coleccion.emptyFilterBeers")}</p>
        </div>
      )}

      {lockedModal && <LockedInfoModal beer={lockedModal} onClose={() => setLockedModal(null)} />}
    </div>
    </NativePullToRefresh>
  );
};


// ── ColeccionTab (wrapper) — desplegable Cervezas/Copas en vez de tabs
// separadas, ambas Pokédex viven bajo la misma tab "Colección". ──────────────
// G2: recibe el `header` de MiCuaderno (pestañas Cuaderno/Colección) y le
// suma su propio selector Cervezas/Copas — el conjunto baja entero a
// BeerColeccionTab/GlassesTab para que los dos viajen juntos dentro del
// mismo NativePullToRefresh, nunca sueltos fuera de él.
const ColeccionTab = ({ header }) => {
  const { t } = useTranslation();
  const [collectionType, setCollectionType] = useState("cervezas");

  const combinedHeader = (
    <>
      {header}
      <SegmentedTabs
        variant="compact"
        style={{ marginBottom: 16 }}
        value={collectionType}
        onChange={setCollectionType}
        items={[
          { id: "cervezas", label: t("coleccion.optionBeers"), Icon: BeakerIcon },
          { id: "copas",    label: t("coleccion.optionGlasses"), Icon: ContainerIcon },
        ]}
      />
    </>
  );

  return collectionType === "cervezas"
    ? <BeerColeccionTab header={combinedHeader} />
    : <GlassesTab header={combinedHeader} />;
};

// ── NotebookCard — accordion card for Mi Cuaderno ─────────────────────────────
const NotebookCard = ({ beer, onChange, onSave, onQuickTasting, tastingCount, tastingPending, lastTastingAt, onDelete, onShowImage, onInfoModal, onTastingDeleted, userId }) => {
  const { t, i18n } = useTranslation();
  const [expanded,  setExpanded]  = useState(false);
  const [showHistorial, setShowHistorial] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [showGallery, setShowGallery] = useState(false);
  const [showDualVerify, setShowDualVerify] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const fileInputRef = useRef(null);
  // Atrás físico de Android cierra el formulario expandido en vez de
  // navegar — antes mandaba de vuelta a Barra con el modal todavía abierto.
  useBackClose(expanded ? () => setExpanded(false) : null);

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
      onChange(beer.id, "user_photo_url", publicUrl);
      onChange(beer.id, "photo_hash", hashToString(hash));
    } catch {
      setUploadErr(t("beerform.uploadError"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDualVerifyComplete = ({ photoUrl, photoHash, selfiePhotoUrl, selfiePhotoHash }) => {
    onChange(beer.id, "user_photo_url", photoUrl);
    onChange(beer.id, "photo_hash", photoHash);
    onChange(beer.id, "selfie_photo_url", selfiePhotoUrl);
    onChange(beer.id, "selfie_photo_hash", selfiePhotoHash);
    setShowDualVerify(false);
  };

  const displayPhoto = beer.user_photo_url?.trim() || beer.foto_url;
  const displayThumb = beer.user_photo_url?.trim() || beer.foto_thumb_url || beer.foto_url;
  const hasUserPhoto = !!beer.user_photo_url?.trim();
  const hasSelfie = !!beer.selfie_photo_url?.trim();
  const isComplete =
    beer.Rating !== "" && Number(beer.Rating) > 0 &&
    beer.comment.trim().length > 0 &&
    beer.user_photo_url.trim().length > 0;

  return (
    <div style={nbCardStyle}>
      {/* Foto — mismo lenguaje visual que BeerCard.js (La Barra). Cada zona
          táctil hace UNA sola cosa (antes la foto Y el icono "i" abrían lo
          mismo): tocar la foto abre solo el zoom a pantalla completa (con
          aviso de derechos de imagen SOLO si es la foto del catálogo, no
          si es la propia); el icono "i" es el único camino a la ficha. */}
      <div
        onClick={(e) => { e.stopPropagation(); setLightboxSrc(displayPhoto); }}
        style={{
          position: "relative", aspectRatio: "4/5", borderRadius: "8px",
          background: "#0a080e", overflow: "hidden", cursor: "zoom-in",
        }}
      >
        <img
          src={displayThumb}
          alt={beer.nombre}
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        {/* Icono "i" — único camino a la ficha. Objetivo táctil real de
            44x44 (antes 24x24), círculo visual de 28px centrado adentro. */}
        <button
          onClick={(e) => { e.stopPropagation(); onInfoModal(beer); }}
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

        {/* Verificada — arriba (el bottom-right queda solo para el
            contador de catas, para no amontonar dos objetivos táctiles
            de 44px en la misma esquina). */}
        {hasUserPhoto && (
          <span style={{
            position: "absolute", top: 6, right: 6,
            background: "rgba(0,0,0,0.7)", color: hasSelfie ? "#a366e8" : "#d4af37",
            fontSize: 12, fontWeight: 700, padding: "2px 6px", borderRadius: 5,
            pointerEvents: "none", display: "flex", alignItems: "center", gap: 3,
          }}>
            {hasSelfie ? <><ShieldCheckIcon size={11} /> {t("beerform.reinforcedVerified")}</> : <><DeviceCameraIcon size={11} /> {t("beerform.verified")}</>}
          </span>
        )}
      </div>

      {/* H2: nombre + meta + rareza + la fila de "Tomada N veces" tocan
          todas juntas al HISTORIAL de esta cerveza (el destino principal
          de la tarjeta ahora, en vez del formulario de edición de la
          reseña representativa — ese sigue existiendo, pero se llega a
          él con el lápiz de dentro del Historial, ver onEditReview más
          abajo). Se quitó el indicador visual ▼/▲, el toque ya funciona
          en toda la zona. FALLO histórico (marginTop:"auto" dejaba un
          hueco muerto arriba del grupo meta+rareza con nombres de una
          sola línea) — ya resuelto, no se toca de nuevo acá. */}
      <div onClick={() => setShowHistorial(true)} style={{ cursor: "pointer", padding: "6px 0 2px", display: "flex", flexDirection: "column", flex: 1 }}>
        <p style={{
          margin: 0, fontSize: 15, fontWeight: 700, color: "#f0e4cc",
          lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
          overflow: "hidden", overflowWrap: "break-word", wordBreak: "break-word",
        }}>
          {beer.nombre}
        </p>

        <div style={{ marginTop: 3 }}>
          {/* Meta en una sola línea (sin el grado, a pedido explícito): el
              país nunca se recorta, solo el estilo pierde texto con
              elipsis si no entra. Ver CardMeta.jsx. */}
          <CardMeta
            estilo={beer.estilo?.split(" / ")[0]}
            country={getCountryAbbrev(beer.pais)}
            style={{ marginBottom: 5, fontSize: 13, color: "#9a7d62" }}
          />
          {beer.rareza && <RarityChip rareza={beer.rareza} />}
        </div>

        {/* H2: reemplaza el recuadro "+" de antes — "Tomada N veces" en su
            propia línea (ancho completo, no compite por espacio) y debajo
            "Última: hace X" (muted) junto al botón "Otra vez" (icono
            solo — en la grilla de 2 columnas no entra con texto sin
            recortar "Tomada N veces"; el nombre completo sigue en
            title/aria-label). El botón corta la propagación: solo él
            abre el flujo de nueva cata, el resto de esta fila sigue
            abriendo el Historial igual que el nombre/meta. */}
        <div style={nbCounterRowStyle}>
          <p style={nbTimesTriedStyle}>{t("notebook.timesTriedCount", { count: tastingCount })}</p>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {formatLastTasting(lastTastingAt, t) && (
              <p style={nbLastTastingStyle}>{formatLastTasting(lastTastingAt, t)}</p>
            )}
            <button
              onClick={(e) => { e.stopPropagation(); onQuickTasting(beer); }}
              disabled={tastingPending}
              title={t("notebook.otraVezBtn")}
              aria-label={t("notebook.otraVezBtn")}
              style={{ ...nbOtraVezHitAreaStyle, opacity: tastingPending ? 0.5 : 1 }}
            >
              <span style={nbOtraVezPillStyle}><DeviceCameraIcon size={16} /></span>
            </button>
          </div>
        </div>
      </div>

      {/* Detalle: overlay flotante, no empuja el grid (Spotify/Untappd) */}
      {expanded && ReactDOM.createPortal(
        <div style={nbOverlayStyle} onClick={() => setExpanded(false)}>
        <div style={nbModalPanelStyle} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 14 }}>
            {displayPhoto && (
              <img
                src={displayPhoto}
                alt={beer.nombre}
                onClick={(e) => { e.stopPropagation(); setLightboxSrc(displayPhoto); }}
                style={{ width: 56, height: 56, borderRadius: 8, objectFit: "cover", flexShrink: 0, cursor: "zoom-in" }}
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
            <button onClick={() => setExpanded(false)} style={nbModalCloseBtnStyle}>
              <XIcon size={18} />
            </button>
          </div>

          <div style={{ ...nbFieldStyle, display: "flex" }}>
            <QuickTastingWidget count={tastingCount} pending={tastingPending} onTap={() => onQuickTasting(beer)} />
          </div>

          <div style={nbFieldStyle}>
            <label style={nbLabelStyle}>{t("beerform.ratingLabel")} <XpBadge xp={XP_VALUES.RATING} /></label>
            <RatingStars value={beer.Rating ?? ""} onChange={(v) => onChange(beer.id, "Rating", v)} />
          </div>

          <div style={nbFieldStyle}>
            <PickerSheet
              label={t("notebook.commercializedLabel")}
              value={beer.commercialized ? "yes" : "no"}
              onChange={(v) => onChange(beer.id, "commercialized", v === "yes")}
              options={[
                { value: "yes", label: t("notebook.yes") },
                { value: "no", label: t("notebook.no") },
              ]}
            />
          </div>

          <div style={nbFieldStyle}>
            <label style={nbLabelStyle}>{t("beerform.commentLabel")} <XpBadge xp={XP_VALUES.COMMENT} /></label>
            <textarea
              value={beer.comment}
              onChange={(e) => onChange(beer.id, "comment", e.target.value.slice(0, 400))}
              rows={3}
              maxLength={400}
              placeholder={t("notebook.commentPlaceholder")}
              style={{ ...nbInputStyle, resize: "none" }}
              spellCheck="true"
              autoCorrect="on"
              autoCapitalize="sentences"
            />
            <div style={{ fontSize: 12, color: beer.comment.length >= 360 ? "#e06c5a" : "#9a7d62", textAlign: "right", marginTop: 3 }}>
              {beer.comment.length}/400
            </div>
          </div>

          <div style={nbFieldStyle}>
            <label style={nbLabelStyle}>{t("beerform.photoLabel")} <XpBadge xp={XP_VALUES.PHOTO} /></label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              style={{ display: "none" }}
            />
            {uploadErr && (
              <p style={{ margin: "0 0 6px", fontSize: 12, color: "#c07a3f" }}>{uploadErr}</p>
            )}
            {beer.user_photo_url ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <img
                  src={beer.user_photo_url} alt="Tu foto"
                  style={{ width: 72, height: 72, borderRadius: 8, objectFit: "cover", cursor: "pointer", flexShrink: 0 }}
                  onClick={() => (tastingCount > 1 ? setShowGallery(true) : onShowImage(beer.user_photo_url))}
                />
                <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    style={{ ...nbPhotoBtn, opacity: uploading ? 0.6 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                  >
                    {uploading ? "⏳ Subiendo…" : (<><DeviceCameraIcon size={14} /> Cambiar foto</>)}
                  </button>
                  <button
                    onClick={() => {
                      onChange(beer.id, "user_photo_url", ""); onChange(beer.id, "photo_hash", null);
                      // Sin foto de la cerveza no tiene sentido conservar la
                      // Verificación Reforzada — se limpian juntas.
                      onChange(beer.id, "selfie_photo_url", ""); onChange(beer.id, "selfie_photo_hash", null);
                    }}
                    style={{ ...nbClearPhotoBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                  >
                    <TrashIcon size={14} /> Quitar foto
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                style={{ ...nbPhotoBtn, width: "100%", opacity: uploading ? 0.6 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                {uploading ? "⏳ Subiendo…" : (<><DeviceCameraIcon size={14} /> Subir foto</>)}
              </button>
            )}
          </div>

          <div style={nbFieldStyle}>
            {hasSelfie ? (
              <div style={nbReinforcedBadgeStyle}>
                <ShieldCheckIcon size={14} /> {t("dualVerify.badgeActive")}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDualVerify(true)}
                style={nbReinforcedBtnStyle}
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

          <LocationPicker value={beer.location} onChange={(loc) => onChange(beer.id, "location", loc)} />

          {isComplete && (
            <div style={nbBonusBannerStyle}>
              🎯 {t("notebook.bonusComplete", { xp: XP_VALUES.COMPLETE_BONUS })}
            </div>
          )}

          <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
            <button onClick={() => onSave(beer)} style={{ ...nbSaveBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <CheckIcon size={14} /> {t("notebook.saveBtn")}
            </button>
            <button onClick={() => onDelete(beer.id)} style={{ ...nbDeleteBtn, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrashIcon size={14} />
            </button>
          </div>

          {showGallery && (
            <TastingGalleryModal
              userId={userId}
              beerId={beer.id}
              beerNombre={beer.nombre}
              onClose={() => setShowGallery(false)}
              onTastingDeleted={onTastingDeleted}
            />
          )}

          {beer.location?.name && (
            <div style={{ marginTop: 8 }}>
              {beer.place_id && beer.location.isPublic ? (
                <Link
                  to={`/lugar/${beer.place_id}`}
                  style={{ fontSize: 12, color: "#d4af37", background: "rgba(212,175,55,0.12)", border: "1px solid rgba(212,175,55,0.25)", borderRadius: 5, padding: "2px 7px", textDecoration: "none" }}
                >
                  📍 {beer.location.name}
                </Link>
              ) : (
                <span style={{ fontSize: 12, color: "#d4af37", background: "rgba(212,175,55,0.12)", border: "1px solid rgba(212,175,55,0.25)", borderRadius: 5, padding: "2px 7px" }}>
                  📍 {beer.location.name}{!beer.location.isPublic && ` · ${t("location.private")}`}
                </span>
              )}
            </div>
          )}
        </div>
        </div>,
        document.body
      )}

      <Lightbox
        src={lightboxSrc}
        alt={beer.nombre}
        caption={hasUserPhoto ? null : t("beerInfo.imageRights")}
        onClose={() => setLightboxSrc(null)}
      />

      {showHistorial && (
        <TastingHistorial
          beer={beer}
          userId={userId}
          onClose={() => setShowHistorial(false)}
          onQuickTasting={onQuickTasting}
          onTastingDeleted={onTastingDeleted}
          onEditReview={() => { setShowHistorial(false); setExpanded(true); }}
        />
      )}
    </div>
  );
};

// ── MiCuaderno (main) ─────────────────────────────────────────────────────────
const MiCuaderno = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const isMobile = useIsMobile();
  const { beers, loading, refetch: refetchMyBeers } = useMyBeers();
  const { refetch: refetchStats } = useUserStats();
  const [editableBeers, setEditableBeers] = useState([]);
  const [showImage, setShowImage]         = useState(null);
  const [infoModal, setInfoModal]         = useState(null);
  const [deleteTarget, setDeleteTarget]   = useState(null);
  const [activeTab, setActiveTab]         = useState("cuaderno");

  // NativeSwipeTabs (el pager de las 4 pestañas principales en
  // NativeShell.js) mantiene montada esta pantalla como "vecino
  // precargado" incluso cuando no está visible, así que `activeTab`
  // puede seguir vivo en segundo plano — igual que le pasaba a La Barra
  // (ver LaBarra.js): al volver a Bitácora desde otra pestaña se quedaba
  // en "Colección" en vez de volver a "Cuaderno". Mismo arreglo: solo
  // resetea en los cruces de pestaña PRINCIPAL (location.key cambia con
  // cada navigate() de nivel superior), nunca al deslizar entre
  // Cuaderno<->Colección (eso es estado local, sin tocar el router).
  useEffect(() => {
    setActiveTab("cuaderno");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // A6: tocar la pestaña "Bitácora" ya activa (mismo path, no dispara el
  // efecto de arriba) también vuelve a Cuaderno.
  useEffect(() => onActiveTabTapped((path) => {
    if (path === "/cuaderno") setActiveTab("cuaderno");
  }), []);
  const [search, setSearch]               = useState("");
  const [styleFilter, setStyleFilter]     = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [familiaFilter, setFamiliaFilter] = useState(null);
  const [alcoholFilter, setAlcoholFilter] = useState([0, 15]);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [tastingCounts, setTastingCounts] = useState({}); // { beer_id: cantidad real de catas registradas }
  const [tastingLastAt, setTastingLastAt] = useState({}); // { beer_id: created_at ISO de la cata más reciente }
  const [tastingPending, setTastingPending] = useState({}); // { beer_id: true mientras hay un guardado en curso }
  const [quickTastingTarget, setQuickTastingTarget] = useState(null); // cerveza para la que está abierto QuickTastingModal

  // H2: además del recuento, guarda la fecha de la cata MÁS RECIENTE por
  // cerveza (para "Última: hace X" en la tarjeta) — mismo query de
  // siempre, solo con una columna más, reducido en el cliente igual que
  // `counts` (el volumen por usuario es chico, no justifica una vista o
  // función SQL aparte).
  const loadTastingCounts = useCallback(async (uid) => {
    const { data } = await supabase.from("beer_tastings").select("beer_id, created_at").eq("user_id", uid);
    const counts = {};
    const lastAt  = {};
    (data || []).forEach((r) => {
      counts[r.beer_id] = (counts[r.beer_id] || 0) + 1;
      if (!lastAt[r.beer_id] || r.created_at > lastAt[r.beer_id]) lastAt[r.beer_id] = r.created_at;
    });
    setTastingCounts(counts);
    setTastingLastAt(lastAt);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      setCurrentUserId(session.user.id);
      loadTastingCounts(session.user.id);
    });
  }, [loadTastingCounts]);

  // FALLO: esta pantalla queda montada en segundo plano (NativeSwipeTabs
  // precarga la pestaña vecina en NativeShell.js), así que useMyBeers()
  // solo hacía fetch una vez al montar — una cerveza recién registrada
  // en La Barra nunca aparecía acá sin reiniciar la app. Dos disparadores:
  // (a) volver a esta pestaña (location.key cambia en cada navigate() de
  // nivel superior, mismo evento que ya resetea activeTab más arriba) y
  // (b) un registro en cualquier otra pantalla (BeerCard.js,
  // QuickRegisterModal.jsx — ambos pasan por registerFirstTasting, que
  // emite el aviso global, ver utils/beerEvents.js).
  useEffect(() => {
    if (!currentUserId) return;
    refetchMyBeers();
    loadTastingCounts(currentUserId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  useEffect(() => onBeerRegistered(() => {
    refetchMyBeers();
    if (currentUserId) loadTastingCounts(currentUserId);
  }), [refetchMyBeers, loadTastingCounts, currentUserId]);

  useEffect(() => {
    setEditableBeers(
      beers.map((beer) => ({
        ...beer,
        times:          beer.times || 0,
        comment:        beer.comment || "",
        Rating:         beer.Rating ?? "",
        XP:             beer.XP || 0,
        commercialized: beer.commercialized ?? true,
        user_photo_url: beer.user_photo_url || "",
        selfie_photo_url: beer.selfie_photo_url || "",
        location: beer.location_lat
          ? { lat: beer.location_lat, lng: beer.location_lng, name: beer.location_name, isPublic: beer.location_public ?? true, price: beer.price_paid ?? null }
          : null,
        en_coleccion:      beer.en_coleccion ?? false,
        condicion:         beer.condicion ?? null,
        fecha_adquisicion: beer.fecha_adquisicion ?? null,
        notas_coleccion:   beer.notas_coleccion ?? null,
      }))
    );
  }, [beers]);

  const handleChange = (id, field, value) => {
    setEditableBeers((prev) =>
      prev.map((beer) => (beer.id === id ? { ...beer, [field]: value } : beer))
    );
  };

  // Editar la reseña actual (representativa) — NO crea una cata nueva ni
  // otorga XP, solo corrige lo que ya está guardado (mismo criterio que
  // "arreglar un typo" en cualquier otro campo).
  const handleSave = async (beer) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    const isComplete =
      beer.Rating !== "" && Number(beer.Rating) > 0 &&
      beer.comment.trim().length > 0 &&
      beer.user_photo_url.trim().length > 0;

    // photo_hash es un bigint de 64 bits — nunca se lee de vuelta desde la
    // base (perdería precisión al pasar por JSON/Number en JS), así que
    // solo se manda cuando esta sesión lo acaba de calcular (subida nueva
    // vía handlePhotoSelect) o lo limpió explícitamente (botón quitar
    // foto). Si no cambió, se omite del payload y Postgres deja intacto
    // el valor ya guardado.
    const payload = {
      times:            beer.times,
      comment:          beer.comment,
      commercialized:   beer.commercialized,
      user_photo_url:   beer.user_photo_url || null,
      selfie_photo_url: beer.selfie_photo_url || null,
      Rating:           beer.Rating !== "" ? Number(beer.Rating) : null,
      location_lat:     beer.location?.lat    ?? null,
      location_lng:     beer.location?.lng    ?? null,
      location_name:    beer.location?.name   ?? null,
      location_public:  beer.location?.isPublic ?? true,
      price_paid:       beer.location?.price  ?? null,
    };
    if (beer.photo_hash !== undefined) payload.photo_hash = beer.photo_hash;
    if (beer.selfie_photo_hash !== undefined) payload.selfie_photo_hash = beer.selfie_photo_hash;

    const { error } = await supabase.from("user_beers").update(payload)
      .eq("user_id", session.user.id).eq("beer_id", beer.id);

    if (error) return;

    await updateLatestTasting(supabase, session.user.id, beer.id, {
      rating: payload.Rating, comment: payload.comment || null, user_photo_url: payload.user_photo_url,
      selfie_photo_url: payload.selfie_photo_url,
      location_lat: payload.location_lat, location_lng: payload.location_lng, location_name: payload.location_name,
      location_public: payload.location_public, price_paid: payload.price_paid,
      ...(beer.photo_hash !== undefined ? { photo_hash: beer.photo_hash } : {}),
      ...(beer.selfie_photo_hash !== undefined ? { selfie_photo_hash: beer.selfie_photo_hash } : {}),
    });

    await logActivity(session.user.id, beer.id, { rating: beer.Rating, comment: beer.comment, photo: beer.user_photo_url });

    const [newStreak, achStats] = await Promise.all([
      updateStreak(),
      fetchAchievementStats(session.user.id),
    ]);
    const [ordinaryAchievements, newBadges, seriesAchievements] = await Promise.all([
      achStats ? checkAndAwardAchievements(session.user.id, achStats, newStreak) : Promise.resolve([]),
      achStats ? checkAndAwardBadges(session.user.id, achStats)                  : Promise.resolve([]),
      checkSeriesAchievements(session.user.id),
    ]);
    const newAchievements = [...ordinaryAchievements, ...seriesAchievements];
    // fire-and-forget, el banner del Dashboard refleja el resultado — puede
    // haber hasta 2 retos activos (diario + semanal) para chequear
    fetchWeeklyChallengeProgress().then((list) => list.forEach(checkAndAwardWeeklyChallenge));

    refetchStats();
    soundClink();
    toastSave(0, isComplete);
    if (newAchievements.length) { celebrateAchievement(); soundAchievement(); toastAchievements(newAchievements); }
    if (newBadges.length)       { toastBadges(newBadges); }
  };

  // Registrar que volviste a probar esta cerveza: abre QuickTastingModal a
  // pedir foto (obligatoria) + comentario/volumen (opcionales). La
  // Puntuación no se pide acá, es un campo a nivel de la cerveza (ver
  // migración 20260810000000, que blindó el trigger de sync para que la
  // cata rápida no la pise). El insert real y el resto del pipeline
  // (XP +3, streak, logros, retos) corren en handleQuickTastingSaved, una
  // vez que el modal subió la foto y confirmó.
  const handleQuickTasting = (beer) => {
    setQuickTastingTarget(beer);
  };

  const handleQuickTastingSaved = async ({
    user_photo_url, photo_hash, rating, comment, cantidad_ml,
    location_lat, location_lng, location_name, location_public, price_paid, created_at,
  }) => {
    const beer = quickTastingTarget;
    if (!beer) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;

    setTastingPending((prev) => ({ ...prev, [beer.id]: true }));

    const { error } = await insertTasting(supabase, session.user.id, beer.id, {
      user_photo_url, photo_hash, rating, comment, cantidad_ml,
      location_lat, location_lng, location_name, location_public, price_paid,
      ...(created_at ? { created_at } : {}),
    });

    setTastingPending((prev) => ({ ...prev, [beer.id]: false }));

    if (error) throw error;

    setQuickTastingTarget(null);
    setTastingCounts((prev) => ({ ...prev, [beer.id]: (prev[beer.id] || 0) + 1 }));
    // H2: la tarjeta actualiza "Última: hoy" en el momento, sin esperar a
    // un refetch completo — created_at explícito (fecha pasada elegida a
    // mano) respeta esa fecha en vez de asumir "ahora".
    setTastingLastAt((prev) => ({ ...prev, [beer.id]: created_at || new Date().toISOString() }));

    const { data: xpRows } = await supabase
      .from("user_beers").select('"XP"').eq("user_id", session.user.id);
    const prevTotal  = xpRows?.reduce((s, b) => s + (b.XP || 0), 0) ?? 0;
    const newTotal   = prevTotal + 3;
    const didLevelUp = getLevelInfo(newTotal).level > getLevelInfo(prevTotal).level;
    const newLevel   = getLevelInfo(newTotal).level;

    await logActivity(session.user.id, beer.id, { rating: beer.Rating, comment, photo: user_photo_url });

    const [newStreak, achStats] = await Promise.all([
      updateStreak(),
      fetchAchievementStats(session.user.id),
    ]);
    const [ordinaryAchievements, newBadges, seriesAchievements] = await Promise.all([
      achStats ? checkAndAwardAchievements(session.user.id, achStats, newStreak) : Promise.resolve([]),
      achStats ? checkAndAwardBadges(session.user.id, achStats)                  : Promise.resolve([]),
      checkSeriesAchievements(session.user.id),
    ]);
    const newAchievements = [...ordinaryAchievements, ...seriesAchievements];
    fetchWeeklyChallengeProgress().then((list) => list.forEach(checkAndAwardWeeklyChallenge));

    refetchStats();
    soundClink();
    if (didLevelUp)             { celebrateLevel();       soundLevelUp();      toastLevelUp(newLevel); }
    if (newAchievements.length) { celebrateAchievement(); soundAchievement(); toastAchievements(newAchievements); }
    if (newBadges.length)       { toastBadges(newBadges); }
  };

  const handleDelete = (beerId) => setDeleteTarget(beerId);

  const confirmDelete = async () => {
    const beerId = deleteTarget;
    setDeleteTarget(null);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    await supabase.from("user_beers").delete().eq("user_id", session.user.id).eq("beer_id", beerId);
    setEditableBeers((prev) => prev.filter((b) => b.id !== beerId));
    refetchStats();
  };

  // Tras borrar una cata repetida desde TastingGalleryModal: el trigger
  // AFTER DELETE ya recalculó XP y la representativa en user_beers (ver
  // 20261216000000_delete_tasting_restores_xp.sql), solo hace falta
  // refrescar lo que el cliente tiene cacheado.
  const handleTastingDeleted = () => {
    refetchMyBeers();
    if (currentUserId) loadTastingCounts(currentUserId);
    refetchStats();
  };

  // Tirar para actualizar (ver NativePullToRefresh, reutilizado acá igual
  // que en Dashboard.js/Feed.js) — mismo refresco que ya corre solo al
  // volver a esta pestaña, pero a pedido explícito del usuario.
  const handleCuadernoRefresh = () => {
    refetchMyBeers();
    if (currentUserId) loadTastingCounts(currentUserId);
  };

  // Mismo patrón que Dashboard.js — derivados de TUS cervezas, no de todo el
  // catálogo, para que los chips de estilo/país solo muestren lo relevante.
  const countries = useMemo(() => {
    if (!editableBeers.length) return [];
    const paises = [...new Set(editableBeers.map((b) => b.pais).filter(Boolean))];
    const roots = new Set();
    for (const p of paises) {
      const parent = paises.find((other) => other !== p && p.includes(other));
      roots.add(parent !== undefined ? parent : p.split("(")[0].trim() || p);
    }
    return [...roots].sort();
  }, [editableBeers]);

  const styles = useMemo(
    () => [...new Set(editableBeers.map((b) => b.estilo).filter(Boolean))].sort(),
    [editableBeers]
  );

  const familias = useMemo(
    () => [...new Set(editableBeers.map((b) => b.familia).filter(Boolean))].sort(),
    [editableBeers]
  );

  if (loading) return <p style={{ color: "#9a7d62" }}>{t("notebook.loading")}</p>;

  const [minAlc, maxAlc] = alcoholFilter;
  const visibleBeers = editableBeers
    .filter((b) => !search || normalizeStr(b.nombre).includes(normalizeStr(search)))
    .filter((b) => !styleFilter || normalizeStr(b.estilo).includes(normalizeStr(styleFilter)))
    .filter((b) => !countryFilter || b.pais?.includes(countryFilter))
    .filter((b) => !familiaFilter || b.familia === familiaFilter)
    .filter((b) => {
      if (minAlc === 0 && maxAlc === 15) return true;
      const alc = Number(b.alcohol) || 0;
      return alc >= minAlc && alc <= maxAlc;
    });

  // G2: esta fila viaja DENTRO del NativePullToRefresh de cada sub-pestaña
  // (antes vivía fuera de los dos, fija mientras el resto sí se
  // desplazaba al tirar hacia abajo) — ver mismo patrón en
  // BeerColeccionTab/GlassesTab/ColeccionTab más arriba.
  const cuadernoColeccionTabs = (
    <SegmentedTabs
      style={{ marginBottom: 20 }}
      value={activeTab}
      onChange={setActiveTab}
      items={[
        { id: "cuaderno",  label: t("notebook.tabCuaderno"), Icon: BookIcon },
        { id: "coleccion", label: t("coleccion.titleBeers"), Icon: DiamondIcon },
      ]}
    />
  );

  return (
    <div>
      {/* D6: el título de contenido ahora vive en la cabecera fija
          (SectionHeader, NativeShell.js) — tocarla hace el mismo reset
          (ver onActiveTabTapped más abajo), ya no hace falta este botón
          duplicado adentro del scroll. */}

      {/* ── CUADERNO TAB ── */}
      {activeTab === "cuaderno" && (
        <NativePullToRefresh onRefresh={handleCuadernoRefresh}>
        {editableBeers.length === 0 ? (
          <>
            {cuadernoColeccionTabs}
            <p style={{ color: "#9a7d62" }}>{t("notebook.empty")}</p>
          </>
        ) : (
        <>
          {cuadernoColeccionTabs}
          {/* Mismo buscador+filtros que el Catálogo — sin Trending, no
              aplica a "mis" cervezas (es un ranking global de actividad).
              BeerFilters trae su propio marginBottom:20 pensado para La
              Barra (ahí sigue el contador+iconos) — acá, sin nada pegado
              debajo, se veía como un hueco vacío; se recorta con un
              margen negativo en el envoltorio. */}
          <div style={{ marginBottom: -10 }}>
            <BeerFilters
              search={search}
              setSearch={setSearch}
              styleFilter={styleFilter}
              setStyleFilter={setStyleFilter}
              countryFilter={countryFilter}
              setCountryFilter={setCountryFilter}
              familiaFilter={familiaFilter}
              setFamiliaFilter={setFamiliaFilter}
              alcoholFilter={alcoholFilter}
              setAlcoholFilter={setAlcoholFilter}
              trendingFilter={false}
              setTrendingFilter={() => {}}
              showTrending={false}
              styles={styles}
              countries={countries}
              familias={familias}
            />
          </div>

          {search && (
            <p style={{ fontSize: 12, color: "#9a7d62", margin: "-8px 0 14px" }}>
              {visibleBeers.length} resultado{visibleBeers.length !== 1 ? "s" : ""} para &ldquo;{search.trim()}&rdquo;
            </p>
          )}

          {/* Grilla uniforme — el detalle de NotebookCard se abre como
              overlay flotante (ver nbOverlayStyle), no empuja el layout,
              así que no hace falta multi-columna acá. */}
          <div style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(auto-fill, minmax(180px, 1fr))",
            gap: "10px",
          }}>
            {visibleBeers.map((beer) => (
              <NotebookCard
                key={beer.id}
                beer={beer}
                onChange={handleChange}
                onSave={handleSave}
                onQuickTasting={handleQuickTasting}
                tastingCount={tastingCounts[beer.id] ?? 1}
                tastingPending={!!tastingPending[beer.id]}
                lastTastingAt={tastingLastAt[beer.id]}
                onDelete={handleDelete}
                onShowImage={setShowImage}
                onInfoModal={setInfoModal}
                onTastingDeleted={handleTastingDeleted}
                userId={currentUserId}
              />
            ))}
          </div>
        </>
        )}
        </NativePullToRefresh>
      )}

      {/* ── COLECCIÓN TAB (Pokédex de cervezas o copas, según el desplegable) ── */}
      {activeTab === "coleccion" && <ColeccionTab header={cuadernoColeccionTabs} />}

      <Lightbox src={showImage} onClose={() => setShowImage(null)} />
      {infoModal && <BeerInfoModal beer={infoModal} onClose={() => setInfoModal(null)} />}
      {quickTastingTarget && (
        <QuickTastingModal
          beer={quickTastingTarget}
          onClose={() => setQuickTastingTarget(null)}
          onSaved={handleQuickTastingSaved}
        />
      )}
      {deleteTarget && (
        <ConfirmModal
          title={t("notebook.deleteBtn")}
          message={t("notebook.confirmDelete")}
          confirmLabel={t("notebook.deleteBtn")}
          cancelLabel={t("perfilHub.cancel")}
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};

const XpBadge = ({ xp }) => (
  <span style={{ fontSize: "12px", color: "#d4af37", fontWeight: 700, marginLeft: "4px" }}>+{xp} XP</span>
);

const nbCardStyle       = { border: "1px solid #2e2215", borderRadius: "10px", padding: "6px", background: "#1c1409", display: "flex", flexDirection: "column", minWidth: 0 };
// H2 — fila inferior de la tarjeta (reemplaza el recuadro "+" de antes).
// Dos líneas, no una fila sola: con 2 tarjetas por fila (grid móvil) no
// entraba "Tomada N veces" + la pastilla "Otra vez" con texto sin
// recortar ninguno de los dos — confirmado en el dispositivo, quedaba
// "Tomad…"/"Última: h…". Ahora "Tomada N veces" tiene su línea entera
// para sí misma.
const nbCounterRowStyle = { marginTop: "auto", paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 };
const nbTimesTriedStyle = { margin: 0, fontSize: 12, fontWeight: 600, color: "#f0e4cc", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const nbLastTastingStyle = { margin: 0, fontSize: 10, color: "#9a7d62", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 };
// Objetivo táctil real de 44x44 (botón) con el círculo visual más chico
// (36px) centrado adentro — mismo patrón que el icono "i" de la foto, más
// arriba en esta misma tarjeta.
const nbOtraVezHitAreaStyle = {
  display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  width: 44, height: 44, margin: "-4px -4px -4px 0", background: "none", border: "none", cursor: "pointer", padding: 0,
};
const nbOtraVezPillStyle = {
  display: "flex", alignItems: "center", justifyContent: "center",
  width: 36, height: 36, borderRadius: "50%",
  border: "1.5px solid #d4af37", background: "rgba(212,175,55,0.1)",
  color: "#d4af37",
};
const nbFieldStyle      = { marginBottom: "8px" };
const nbLabelStyle      = { display: "block", fontSize: "12px", fontWeight: "600", color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: "3px" };
const nbInputStyle      = { width: "100%", padding: "6px 8px", border: "1px solid #2e2215", borderRadius: "6px", fontSize: "13px", boxSizing: "border-box", background: "#2a1e0f", color: "#f0e4cc" };
const nbBonusBannerStyle = { background: "rgba(212,175,55,0.10)", border: "1px solid rgba(212,175,55,0.3)", borderRadius: "6px", padding: "6px 10px", fontSize: "12px", color: "#d4af37", fontWeight: "600", marginBottom: "8px" };
const nbSaveBtn         = { flex: 1, padding: "8px 10px", background: "#d4af37", color: "#0d0a06", border: "none", borderRadius: "6px", fontWeight: "700", cursor: "pointer", fontSize: "12px" };
const nbDeleteBtn       = { padding: "8px 10px", background: "#2a0a0a", color: "#c07a3f", border: "1px solid #8b2020", borderRadius: "6px", fontWeight: "600", cursor: "pointer", fontSize: "12px" };
const nbPhotoBtn        = { padding: "8px 12px", background: "#1c1409", border: "1.5px dashed #3a2e20", borderRadius: 8, fontSize: 13, color: "#9a7d62", cursor: "pointer", fontWeight: 600, textAlign: "center" };
const nbClearPhotoBtn   = { padding: "6px 10px", background: "#2a0a0a", border: "1px solid #8b2020", borderRadius: 6, color: "#c07a3f", cursor: "pointer", fontSize: 12 };
const nbReinforcedBtnStyle   = { width: "100%", padding: "9px 12px", background: "rgba(163,102,232,0.08)", border: "1.5px dashed rgba(163,102,232,0.4)", borderRadius: 8, fontSize: 12, color: "#a366e8", cursor: "pointer", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 };
const nbReinforcedBadgeStyle = { padding: "9px 12px", background: "rgba(163,102,232,0.1)", border: "1px solid rgba(163,102,232,0.3)", borderRadius: 8, fontSize: 12, color: "#a366e8", fontWeight: 700, display: "flex", alignItems: "center", gap: 6 };

// Detalle como overlay flotante (portal a document.body) en vez de acordeón
// inline — mismo motivo y patrón que BeerCard.js.
const nbOverlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.72)",
  zIndex: 9998, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px",
};
const nbModalPanelStyle = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
  padding: "20px 18px 22px", width: "100%", maxWidth: 420, maxHeight: "85dvh",
  overflowY: "auto", boxShadow: "0 8px 40px rgba(0,0,0,0.6)",
};
const nbModalCloseBtnStyle = {
  background: "none", border: "none", color: "rgba(240,228,204,0.5)",
  cursor: "pointer", padding: "2px 4px", lineHeight: 1, flexShrink: 0, display: "flex",
};

export default MiCuaderno;
