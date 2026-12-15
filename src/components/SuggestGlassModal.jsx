import { useState, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { compressImage, uploadGlassSuggestionPhoto } from "../utils/photoUpload";
import { XIcon, DeviceCameraIcon } from "@primer/octicons-react";

// Extraído de GlassesTab.js para poder reutilizarlo también desde
// Configuración (entrada "Sugerir una copa", mismo patrón que
// SuggestBeerModal/"Sugerir una cerveza") sin duplicar el formulario ni
// dejarlo suelto en la cabecera de Copas.
const SuggestGlassModal = ({ onClose }) => {
  const { t } = useTranslation();
  const [nombre, setNombre]           = useState("");
  const [marca, setMarca]             = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [fotoFile, setFotoFile]       = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [beerQuery, setBeerQuery]     = useState("");
  const [beerResults, setBeerResults] = useState([]);
  const [beerSelected, setBeerSelected] = useState(null);
  const [sending, setSending]         = useState(false);
  const [sent, setSent]               = useState(false);
  const [error, setError]             = useState("");
  const fileInputRef = useRef(null);

  const handleFoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFotoFile(file);
    setFotoPreview(URL.createObjectURL(file));
  };

  const handleBeerSearch = async (q) => {
    setBeerQuery(q);
    setBeerSelected(null);
    if (q.trim().length < 2) { setBeerResults([]); return; }
    const { data } = await supabase
      .from("beers_new")
      .select("id, nombre, estilo")
      .ilike("nombre", `%${q.trim()}%`)
      .order("nombre")
      .limit(10);
    setBeerResults(data || []);
  };

  const handleSend = useCallback(async () => {
    if (!nombre.trim()) { setError(t("suggestGlass.errorNombre")); return; }
    if (!fotoFile) { setError(t("suggestGlass.errorFoto")); return; }
    setSending(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sin sesión");
      const { blob } = await compressImage(fotoFile);
      const fotoUrl = await uploadGlassSuggestionPhoto(supabase, session.user.id, blob);
      const { error: insErr } = await supabase.from("glass_suggestions").insert({
        user_id: session.user.id,
        nombre: nombre.trim(),
        marca: marca.trim() || null,
        descripcion: descripcion.trim() || null,
        foto_url: fotoUrl,
        beer_id: beerSelected?.id ?? null,
      });
      if (insErr) throw insErr;
      setSent(true);
    } catch {
      setError(t("suggestGlass.errorGeneric"));
    } finally {
      setSending(false);
    }
  }, [nombre, marca, descripcion, fotoFile, beerSelected, t]);

  return (
    <div style={overlayS} onClick={onClose}>
      <div style={panelS} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
          <h2 style={{ margin: 0, flex: 1, fontFamily: "'Playfair Display', serif", color: "#f0e4cc", fontSize: 20 }}>
            🍷 {t("suggestGlass.title")}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#9a7d62", cursor: "pointer", lineHeight: 1, display: "flex" }}>
            <XIcon size={20} />
          </button>
        </div>
        <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 20px", lineHeight: 1.5 }}>
          {t("suggestGlass.subtitle")}
        </p>

        {sent ? (
          <p style={{ color: "#4caf50", fontWeight: 600, fontSize: 15, textAlign: "center", padding: "20px 0" }}>
            ✓ {t("suggestGlass.sent")}
          </p>
        ) : (
          <>
            <label style={labelS}>{t("suggestGlass.nombreLabel")} *</label>
            <input value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 100))} placeholder={t("suggestGlass.nombrePlaceholder")} style={inputS} />

            <label style={labelS}>{t("suggestGlass.marcaLabel")}</label>
            <input value={marca} onChange={(e) => setMarca(e.target.value.slice(0, 100))} placeholder={t("suggestGlass.marcaPlaceholder")} style={inputS} />

            <label style={labelS}>{t("suggestGlass.descripcionLabel")}</label>
            <textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value.slice(0, 400))}
              placeholder={t("suggestGlass.descripcionPlaceholder")}
              rows={3}
              maxLength={400}
              style={{ ...inputS, resize: "none", fontFamily: "Inter, sans-serif", marginBottom: 4 }}
              spellCheck="true"
              autoCorrect="on"
              autoCapitalize="sentences"
            />
            <div style={{ fontSize: 12, color: descripcion.length >= 360 ? "#e06c5a" : "#9a7d62", textAlign: "right", marginBottom: 14 }}>
              {descripcion.length}/400
            </div>

            <label style={labelS}>{t("suggestGlass.beerLabel")}</label>
            <div style={{ position: "relative", marginBottom: 14 }}>
              <input
                value={beerSelected ? beerSelected.nombre : beerQuery}
                onChange={(e) => handleBeerSearch(e.target.value)}
                placeholder={t("suggestGlass.beerSearchPlaceholder")}
                style={{ ...inputS, marginBottom: 0 }}
              />
              {beerResults.length > 0 && !beerSelected && (
                <div style={{
                  position: "absolute", top: "100%", left: 0, right: 0, zIndex: 10,
                  background: "#0d0a06", border: "1px solid #2e2215", borderRadius: "0 0 8px 8px",
                  maxHeight: 180, overflowY: "auto",
                }}>
                  {beerResults.map((b) => (
                    <div key={b.id}
                      onClick={() => { setBeerSelected(b); setBeerResults([]); }}
                      style={{ padding: "8px 12px", cursor: "pointer", fontSize: 13, color: "#f0e4cc", borderBottom: "1px solid #2e2215" }}
                    >
                      {b.nombre} {b.estilo && <span style={{ color: "#9a7d62" }}>· {b.estilo}</span>}
                    </div>
                  ))}
                </div>
              )}
              {beerSelected && (
                <button
                  onClick={() => { setBeerSelected(null); setBeerQuery(""); }}
                  style={{ marginTop: 6, background: "none", border: "none", color: "#c07a3f", fontSize: 12, cursor: "pointer", padding: 0 }}
                >
                  {t("suggestGlass.beerRemove")}
                </button>
              )}
            </div>

            <label style={labelS}>{t("suggestGlass.fotoLabel")} *</label>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFoto} style={{ display: "none" }} />
            {fotoPreview ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
                <img src={fotoPreview} alt="preview" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover" }} />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  style={{ padding: "8px 12px", background: "#1c1409", border: "1.5px dashed #3a2e20", borderRadius: 8, fontSize: 12, color: "#9a7d62", cursor: "pointer" }}
                >
                  {t("suggestGlass.fotoChange")}
                </button>
              </div>
            ) : (
              <button
                onClick={() => fileInputRef.current?.click()}
                style={{
                  width: "100%", padding: "10px", background: "#1c1409", border: "1.5px dashed #3a2e20",
                  borderRadius: 8, fontSize: 13, color: "#9a7d62", cursor: "pointer", fontWeight: 600,
                  marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                }}
              >
                <DeviceCameraIcon size={14} /> {t("suggestGlass.fotoChoose")}
              </button>
            )}

            {error && <p style={{ color: "#c07a3f", fontSize: 12, margin: "-8px 0 12px" }}>{error}</p>}

            <button
              onClick={handleSend}
              disabled={sending}
              style={{
                width: "100%", padding: "11px 0", borderRadius: 8, border: "none",
                background: sending ? "#2a1e0f" : "#d4af37",
                color: sending ? "#9a7d62" : "#0d0a06",
                fontWeight: 700, fontSize: 15,
                cursor: sending ? "not-allowed" : "pointer",
              }}
            >
              {sending ? t("suggestGlass.sending") : t("suggestGlass.sendBtn")}
            </button>
          </>
        )}
      </div>
    </div>
  );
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
const inputS = {
  width: "100%", padding: "9px 12px", marginBottom: 14, borderRadius: 8,
  background: "#0d0a06", border: "1px solid #2e2215", color: "#f0e4cc",
  fontSize: 14, outline: "none", boxSizing: "border-box",
};
const labelS = {
  display: "block", fontSize: 12, fontWeight: 700, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 5,
};

export default SuggestGlassModal;
