import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { fetchTastingHistory, deleteTasting } from "../utils/tastings";
import { toastError } from "../utils/toast";
import { getCountryAbbrev } from "../utils/countryDisplay";
import { useBackClose } from "../hooks/useBackClose";
import RarityChip from "./ui/RarityChip";
import CardMeta from "./ui/CardMeta";
import Lightbox from "./Lightbox";
import { SkeletonRow } from "./ui/Skeleton";
import {
  ChevronLeftIcon, StarFillIcon, LocationIcon, KebabHorizontalIcon, PencilIcon, DeviceCameraIcon,
} from "@primer/octicons-react";

// H2 — pantalla completa (portal a body, botón atrás físico la cierra)
// con el histórico REAL de catas de una cerveza: reemplaza el acceso
// anterior (TastingGalleryModal, un modal centrado más chico) como
// destino principal al tocar la tarjeta del Cuaderno — TastingGalleryModal
// se deja intacto para quien lo siga usando desde otro punto, esta
// pantalla reutiliza las mismas utilidades de datos (fetchTastingHistory/
// deleteTasting, utils/tastings.js) así que ambas quedan consistentes
// entre sí sin duplicar lógica de servidor.
const TastingHistorial = ({ beer, userId, onClose, onQuickTasting, onTastingDeleted, onEditReview }) => {
  const { t, i18n } = useTranslation();
  const [tastings, setTastings] = useState(null); // null = cargando
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useBackClose(() => onClose());

  useEffect(() => {
    let cancelled = false;
    fetchTastingHistory(supabase, userId, beer.id).then(({ data }) => {
      if (!cancelled) setTastings(data || []);
    });
    return () => { cancelled = true; };
  }, [userId, beer.id]);

  const handleDelete = async (tasting) => {
    setMenuOpenId(null);
    if (!window.confirm(t("tastingGallery.confirmDelete"))) return;
    setDeletingId(tasting.id);
    const { data, error } = await deleteTasting(supabase, tasting.id);
    setDeletingId(null);
    if (error || !data?.length) {
      toastError(t("tastingGallery.deleteError"));
      return;
    }
    setTastings((prev) => prev.filter((x) => x.id !== tasting.id));
    onTastingDeleted?.();
  };

  const loading = tastings === null;
  const ratedTastings = !loading ? tastings.filter((x) => x.rating != null) : [];
  const avgRating = ratedTastings.length
    ? (ratedTastings.reduce((s, x) => s + Number(x.rating), 0) / ratedTastings.length)
    : null;
  const totalXp = !loading ? tastings.reduce((s, x) => s + (x.xp_earned || 0), 0) : 0;
  const firstTasting = !loading && tastings.length ? tastings[tastings.length - 1] : null;
  const lastTasting  = !loading && tastings.length ? tastings[0] : null;

  return ReactDOM.createPortal(
    <div style={screenStyle}>
      <div style={headerStyle}>
        <button onClick={onClose} aria-label={t("common.back", { defaultValue: "Atrás" })} style={backBtnStyle}>
          <ChevronLeftIcon size={20} />
        </button>
        {beer.foto_url && (
          <img
            src={beer.foto_url}
            alt={beer.nombre}
            onClick={() => setLightboxSrc(beer.foto_url)}
            style={headerPhotoStyle}
          />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={headerNameStyle}>{beer.nombre}</p>
          <CardMeta
            estilo={beer.estilo?.split(" / ")[0]}
            country={getCountryAbbrev(beer.pais)}
            style={{ fontSize: 12, color: "#9a7d62" }}
          />
          {beer.rareza && <div style={{ marginTop: 4 }}><RarityChip rareza={beer.rareza} /></div>}
        </div>
        <button onClick={onEditReview} aria-label={t("notebook.editReviewBtn")} title={t("notebook.editReviewBtn")} style={editBtnStyle}>
          <PencilIcon size={16} />
        </button>
      </div>

      <div style={scrollStyle}>
        {/* Fila de estadísticas */}
        <div style={statsRowStyle}>
          <Stat label={t("tastingGallery.statsVeces")} value={loading ? "…" : tastings.length} />
          <Stat label={t("tastingGallery.statsFirst")} value={loading ? "…" : formatDate(firstTasting?.created_at, i18n.language)} />
          <Stat label={t("tastingGallery.statsLast")} value={loading ? "…" : formatDate(lastTasting?.created_at, i18n.language)} />
          <Stat label={t("tastingGallery.statsAvgRating")} value={loading ? "…" : (avgRating != null ? avgRating.toFixed(1) : t("tastingGallery.noRating"))} />
          <Stat label={t("tastingGallery.statsXp")} value={loading ? "…" : `+${totalXp}`} />
        </div>

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <SkeletonRow /><SkeletonRow /><SkeletonRow />
          </div>
        ) : tastings.length <= 1 ? (
          <div style={emptyStyle}>
            <DeviceCameraIcon size={32} style={{ color: "#6b4f32" }} />
            <p style={{ margin: "10px 0 0", fontSize: 13, color: "#9a7d62" }}>{t("tastingGallery.onlyOneEmpty")}</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {tastings.map((tasting, i) => {
              const isFirst = i === tastings.length - 1;
              return (
                <div key={tasting.id} style={timelineCardStyle}>
                  <div style={timelineHeaderStyle}>
                    <span style={timelineDateStyle}>
                      {new Date(tasting.created_at).toLocaleString(i18n.language, {
                        day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
                      })}
                    </span>
                    {isFirst ? (
                      <span style={firstTagStyle}>{t("tastingGallery.firstTastingTag")}</span>
                    ) : (
                      <div style={{ position: "relative" }}>
                        <button
                          onClick={() => setMenuOpenId((v) => (v === tasting.id ? null : tasting.id))}
                          aria-label={t("tastingGallery.deleteBtn")}
                          style={kebabBtnStyle}
                        >
                          <KebabHorizontalIcon size={14} />
                        </button>
                        {menuOpenId === tasting.id && (
                          <button
                            onClick={() => handleDelete(tasting)}
                            disabled={deletingId === tasting.id}
                            style={menuDeleteStyle}
                          >
                            {t("tastingGallery.deleteBtn")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {tasting.user_photo_url && (
                    <img
                      src={tasting.user_photo_url}
                      alt=""
                      onClick={() => setLightboxSrc(tasting.user_photo_url)}
                      style={timelinePhotoStyle}
                    />
                  )}

                  {tasting.rating != null && (
                    <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <StarFillIcon key={n} size={14} fill={n <= Math.round(tasting.rating) ? "#d4af37" : "#3a2e20"} />
                      ))}
                      <span style={{ fontSize: 12, color: "#9a7d62", marginLeft: 4 }}>{Number(tasting.rating).toFixed(1)}</span>
                    </div>
                  )}

                  {tasting.comment && (
                    <p style={timelineCommentStyle}>{tasting.comment}</p>
                  )}

                  {tasting.location_name && (
                    <p style={timelineLocationStyle}><LocationIcon size={11} /> {tasting.location_name}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div style={fixedFooterStyle}>
        <button onClick={() => onQuickTasting(beer)} style={otraVezFooterBtnStyle}>
          <DeviceCameraIcon size={16} /> {t("notebook.otraVezBtn")}
        </button>
      </div>

      <Lightbox src={lightboxSrc} alt={beer.nombre} onClose={() => setLightboxSrc(null)} />
    </div>,
    document.body
  );
};

const Stat = ({ label, value }) => (
  <div style={statCellStyle}>
    <p style={statValueStyle}>{value}</p>
    <p style={statLabelStyle}>{label}</p>
  </div>
);

function formatDate(iso, lang) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(lang, { day: "numeric", month: "short" });
}

const screenStyle = {
  position: "fixed", inset: 0, zIndex: 4000, background: "#0d0a06",
  display: "flex", flexDirection: "column",
};
const headerStyle = {
  display: "flex", alignItems: "flex-start", gap: 10, padding: "calc(10px + env(safe-area-inset-top, 0px)) 14px 12px",
  borderBottom: "1px solid #2e2215", flexShrink: 0,
};
const backBtnStyle = {
  background: "none", border: "none", color: "#f0e4cc", cursor: "pointer",
  display: "flex", padding: 6, flexShrink: 0, marginTop: 2,
};
const editBtnStyle = {
  background: "none", border: "none", color: "#9a7d62", cursor: "pointer",
  display: "flex", padding: 6, flexShrink: 0, marginTop: 2,
};
const headerPhotoStyle = {
  width: 56, height: 56, borderRadius: 8, objectFit: "cover", flexShrink: 0, cursor: "zoom-in",
};
const headerNameStyle = {
  margin: 0, fontSize: 16, fontWeight: 700, color: "#f0e4cc", lineHeight: 1.3,
};
const scrollStyle = { flex: 1, overflowY: "auto", padding: "14px 14px calc(90px + env(safe-area-inset-bottom, 0px))" };
const statsRowStyle = {
  display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6,
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12,
  padding: "10px 4px", marginBottom: 16,
};
const statCellStyle = { textAlign: "center" };
const statValueStyle = { margin: 0, fontSize: 14, fontWeight: 700, color: "#d4af37" };
const statLabelStyle = { margin: "2px 0 0", fontSize: 9, color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.3px" };
const emptyStyle = {
  textAlign: "center", padding: "40px 20px", background: "#1c1409",
  border: "1px solid #2e2215", borderRadius: 12,
};
const timelineCardStyle = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: 12,
};
const timelineHeaderStyle = { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 };
const timelineDateStyle = { fontSize: 12, color: "#9a7d62", fontWeight: 600 };
const firstTagStyle = {
  fontSize: 10, fontWeight: 700, color: "#0d0a06", background: "#d4af37",
  padding: "2px 7px", borderRadius: 999,
};
const kebabBtnStyle = {
  background: "none", border: "none", color: "#9a7d62", cursor: "pointer",
  display: "flex", padding: 6, minWidth: 32, minHeight: 32, alignItems: "center", justifyContent: "center",
};
const menuDeleteStyle = {
  position: "absolute", right: 0, top: "100%", zIndex: 2,
  background: "#241a0e", border: "1px solid #2e2215", borderRadius: 8,
  color: "#e5654f", fontSize: 12, fontWeight: 600, padding: "8px 14px",
  whiteSpace: "nowrap", cursor: "pointer",
};
const timelinePhotoStyle = {
  width: "100%", maxHeight: 260, objectFit: "cover", borderRadius: 10, cursor: "zoom-in", display: "block",
};
const timelineCommentStyle = { margin: "8px 0 0", fontSize: 13, color: "#f0e4cc", lineHeight: 1.4, overflowWrap: "break-word" };
const timelineLocationStyle = {
  margin: "6px 0 0", fontSize: 11, color: "#8b6b2e", display: "flex", alignItems: "center", gap: 4,
};
const fixedFooterStyle = {
  position: "fixed", left: 0, right: 0, bottom: 0, padding: "10px 14px calc(14px + env(safe-area-inset-bottom, 0px))",
  background: "rgba(13,10,6,0.96)", borderTop: "1px solid #2e2215",
};
const otraVezFooterBtnStyle = {
  width: "100%", minHeight: 48, borderRadius: 12, border: "1.5px solid #d4af37",
  background: "rgba(212,175,55,0.1)", color: "#d4af37", fontWeight: 700, fontSize: 14,
  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
};

export default TastingHistorial;
