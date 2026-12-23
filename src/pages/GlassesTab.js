import { useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { compressImage, uploadUserGlassPhoto } from "../utils/photoUpload";
import { hashToString } from "../utils/perceptualHash";
import { useCollectibleGlasses } from "../hooks/useCollectibleGlasses";
import NativePullToRefresh from "../components/NativePullToRefresh";
import GlassCollectionCard from "../components/GlassCollectionCard";
import InlineError from "../components/InlineError";
import RarityChip from "../components/ui/RarityChip";
import FilterButton from "../components/ui/FilterButton";
import PickerSheet from "../components/ui/PickerSheet";
import { XIcon, DeviceCameraIcon, SearchIcon, LockIcon } from "@primer/octicons-react";

// Mismo helper que Dashboard.js/MiCuaderno.js/OriginMapPanel.js.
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

const RAREZA_ORDER = ["mitica", "legendaria", "epica", "rara", "poco_comun", "comun"];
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
  padding: "24px 20px", width: "100%", maxWidth: 440, boxShadow: "0 8px 40px rgba(0,0,0,0.7)",
  maxHeight: "90dvh", overflowY: "auto", boxSizing: "border-box",
};

// ── GlassLockedCard ──────────────────────────────────────────────────────────
const GlassLockedCard = ({ glass, onClick }) => {
  const rs = RAREZA_STYLE[glass.rareza] || RAREZA_STYLE.comun;

  return (
    <div
      onClick={() => onClick(glass)}
      style={{
        borderRadius: 14, overflow: "hidden", cursor: "pointer",
        border: rs.border, background: "#1c1409", opacity: 0.7,
        transition: "opacity 0.15s, transform 0.15s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; e.currentTarget.style.transform = "scale(1.02)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.opacity = "0.7"; e.currentTarget.style.transform = "scale(1)"; }}
    >
      <div style={{ position: "relative", aspectRatio: "3/4", overflow: "hidden" }}>
        {glass.foto_url ? (
          <img
            src={glass.foto_url}
            alt={glass.nombre}
            style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) brightness(0.55)", display: "block" }}
          />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, filter: "grayscale(1) brightness(0.55)" }}>🍷</div>
        )}
        <div style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,0.25)", color: "#f0e4cc", filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.8))",
        }}>
          <LockIcon size={32} />
        </div>
        <div style={{ position: "absolute", top: 8, right: 8 }}>
          <RarityChip rareza={glass.rareza} style={{ background: "rgba(0,0,0,0.65)" }} />
        </div>
      </div>
      <div style={{ padding: "10px 12px 12px", background: "#160f07" }}>
        <p style={{
          margin: "0 0 2px", fontWeight: 700, fontSize: 12, color: "#9a7d62",
          fontFamily: "'Playfair Display', serif", lineHeight: 1.3,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
        }}>
          {glass.nombre}
        </p>
        <p style={{ margin: 0, fontSize: 12, color: "#9a7d62" }}>
          {glass.marca || "—"}
        </p>
      </div>
    </div>
  );
};

// ── CollectGlassModal — subir tu propia foto para coleccionar ────────────────
const CollectGlassModal = ({ glass, onClose, onCollected }) => {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState("");
  const fileInputRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sin sesión");
      const { blob, hash } = await compressImage(file);
      const publicUrl = await uploadUserGlassPhoto(supabase, session.user.id, glass.nombre, glass.id, blob);
      const { error: insErr } = await supabase.from("user_glasses").insert({
        user_id: session.user.id,
        glass_id: glass.id,
        user_photo_url: publicUrl,
        photo_hash: hashToString(hash),
      });
      if (insErr) throw insErr;
      onCollected();
    } catch {
      setError(t("coleccion.uploadError"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div style={overlayS} onClick={onClose}>
      <div style={{ ...panelS, textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex" }}>
            <XIcon size={18} />
          </button>
        </div>
        {glass.foto_url && (
          <img src={glass.foto_url} alt={glass.nombre}
            style={{ width: 96, height: 96, borderRadius: 12, objectFit: "cover", margin: "0 auto 14px", display: "block", filter: "grayscale(1) brightness(0.6)" }} />
        )}
        <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700, color: "#f0e4cc", fontFamily: "'Playfair Display', serif" }}>
          {glass.nombre}
        </p>
        <p style={{ margin: "0 0 20px", fontSize: 13, color: "#9a7d62" }}>
          {t(`rareza.${glass.rareza}`)}
        </p>
        <p style={{ margin: "0 0 18px", fontSize: 13, color: "#9a7d62", lineHeight: 1.6 }}>
          {t("coleccion.glassUploadHint")}
        </p>

        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} style={{ display: "none" }} />
        {error && <p style={{ color: "#c07a3f", fontSize: 12, margin: "0 0 10px" }}>{error}</p>}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          style={{
            width: "100%", padding: "11px 0", borderRadius: 8, border: "none",
            background: uploading ? "#2a1e0f" : "#d4af37",
            color: uploading ? "#9a7d62" : "#0d0a06",
            fontWeight: 700, fontSize: 14, cursor: uploading ? "not-allowed" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}
        >
          {uploading ? t("coleccion.glassUploading") : (<><DeviceCameraIcon size={16} /> {t("coleccion.glassUploadBtn")}</>)}
        </button>
      </div>
    </div>
  );
};

// ── GlassesTab (main) ──────────────────────────────────────────────────────────
// G2: `header` entra DENTRO del NativePullToRefresh (ver mismo comentario
// en MiCuaderno.js/BeerColeccionTab) para que viaje con el contenido.
const GlassesTab = ({ header }) => {
  const { t } = useTranslation();
  const { items, loading, error, refetch } = useCollectibleGlasses();
  const [nameSearch, setNameSearch]     = useState("");
  const [rarezaFilter, setRarezaFilter] = useState("all");
  const [showFilter, setShowFilter]     = useState("all");
  const [collectModal, setCollectModal] = useState(null);

  if (loading) {
    return (
      <div>
        {header}
        <div style={{ textAlign: "center", padding: "60px 20px", color: "#9a7d62" }}>
          <p style={{ fontSize: 14 }}>{t("coleccion.loadingGlasses")}</p>
        </div>
      </div>
    );
  }

  const visible = items
    .filter((g) => !nameSearch || normalizeStr(g.nombre).includes(normalizeStr(nameSearch)))
    .filter((g) => rarezaFilter === "all" || g.rareza === rarezaFilter)
    .filter((g) => showFilter === "all" || (showFilter === "owned" ? g.owned : !g.owned))
    .sort((a, b) => {
      const rd = RAREZA_ORDER.indexOf(a.rareza ?? "comun") - RAREZA_ORDER.indexOf(b.rareza ?? "comun");
      if (rd !== 0) return rd;
      if (a.owned !== b.owned) return a.owned ? -1 : 1;
      return (a.nombre || "").localeCompare(b.nombre || "");
    });

  const ownedCount = items.filter((g) => g.owned).length;
  const totalCount = items.length;
  const pct = totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0;

  return (
    <NativePullToRefresh onRefresh={() => refetch({ silent: true })}>
    <div>
      {header}
      {/* "Sugerir copa" ya no vive suelto acá arriba — mismo patrón que
          "Sugerir cerveza": entrada permanente en Configuración > Ayuda. */}
      {error && <InlineError onRetry={refetch} stale={items.length > 0} />}

      {error && totalCount === 0 ? null : totalCount === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 0", color: "#9a7d62" }}>
          <p>{t("coleccion.emptyGlasses")}</p>
        </div>
      ) : (
        <>
          {/* Un único contador — el título ya lo dice la pestaña "Copas"
              de arriba (SegmentedTabs), no hace falta repetirlo acá ni
              duplicar el recuento más abajo. */}
          <div style={{ background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: "16px 18px", marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 10 }}>
              <span style={{ fontSize: 14, color: "#9a7d62" }}>
                <strong style={{ color: "#f0e4cc", fontSize: 18 }}>{ownedCount}</strong> / {totalCount} {t("coleccion.obtainedSuffix")}
              </span>
              <span style={{ fontSize: 12, color: "#9a7d62", marginLeft: "auto" }}>{pct}%</span>
            </div>
            <div style={{ height: 6, background: "#2e2215", borderRadius: 10, overflow: "hidden" }}>
              <div style={{
                height: "100%", borderRadius: 10, width: `${pct}%`,
                background: pct === 100 ? "linear-gradient(90deg, #d4af37, #c07a3f)" : "linear-gradient(90deg, #4a90d9, #d4af37)",
                transition: "width 0.5s ease",
              }} />
            </div>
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
                placeholder={t("coleccion.searchGlassesPlaceholder")}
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

            <FilterButton active={rarezaFilter !== "all" || showFilter !== "all"}>
              <PickerSheet
                label={t("coleccion.filterAllRareza")}
                value={rarezaFilter}
                onChange={setRarezaFilter}
                options={[
                  { value: "all", label: t("coleccion.filterAllRareza") },
                  ...RAREZA_ORDER.filter((r) => items.some((g) => g.rareza === r)).map((r) => ({ value: r, label: t(`rareza.${r}`) })),
                ]}
              />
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

          {/* paddingBottom ~80px — mismo motivo que en BeerColeccionTab
              (MiCuaderno.js): el FAB flota sobre toda esta pantalla. */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))", gap: 14, paddingBottom: 80 }}>
            {visible.map((glass) =>
              glass.owned ? (
                <GlassCollectionCard key={glass.id} glass={glass} />
              ) : (
                <GlassLockedCard key={glass.id} glass={glass} onClick={setCollectModal} />
              )
            )}
          </div>

          {visible.length === 0 && !(error && items.length === 0) && (
            <div style={{ textAlign: "center", padding: "40px 0", color: "#9a7d62" }}>
              <p>{t("coleccion.emptyFilterGlasses")}</p>
            </div>
          )}
        </>
      )}

      {collectModal && (
        <CollectGlassModal
          glass={collectModal}
          onClose={() => setCollectModal(null)}
          onCollected={() => { setCollectModal(null); refetch(); }}
        />
      )}
    </div>
    </NativePullToRefresh>
  );
};

export default GlassesTab;
