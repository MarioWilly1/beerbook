import React, { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { PRESET_AVATARS } from "../utils/avatarPresets";
import Avatar from "./Avatar";
import { XIcon } from "@primer/octicons-react";

function compressImage(file, maxDimension = 800, quality = 0.82) {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width  = maxDimension;
        } else {
          width  = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width  = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
    };
    img.src = objectUrl;
  });
}

const AvatarSelector = ({ profile, session, onSave, onClose }) => {
  const { t } = useTranslation();
  const fileInputRef = useRef(null);
  const [file, setFile]             = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading]   = useState(false);
  const [error, setError]           = useState("");

  const handleFileChange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      setError(t("avatar.ui.errorSize"));
      return;
    }
    setError("");
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  };

  const handleUpload = async () => {
    if (!file || !session) return;
    setUploading(true);
    setError("");

    const path = `${session.user.id}/avatar`;
    const compressed = await compressImage(file);

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(path, compressed, { upsert: true, contentType: "image/jpeg" });

    if (uploadErr) {
      setError(t("avatar.ui.errorUpload"));
      setUploading(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from("avatars")
      .getPublicUrl(path);

    const urlWithTs = `${publicUrl}?t=${Date.now()}`;

    const { error: dbErr } = await supabase
      .from("profiles")
      .update({ avatar_url: urlWithTs })
      .eq("id", session.user.id);

    if (dbErr) {
      setError(t("avatar.ui.errorSave"));
      setUploading(false);
      return;
    }

    onSave(urlWithTs);
    onClose();
  };

  const handlePreset = async (preset) => {
    if (uploading) return;
    setUploading(true);
    setError("");

    const { error: dbErr } = await supabase
      .from("profiles")
      .update({ avatar_url: preset.url })
      .eq("id", session.user.id);

    if (dbErr) {
      setError(t("avatar.ui.errorSave"));
      setUploading(false);
      return;
    }

    onSave(preset.url);
    onClose();
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div style={overlayStyle} onClick={handleOverlayClick}>
      <div style={modalStyle}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#f0e4cc" }}>{t("avatar.ui.title")}</h2>
          <button onClick={onClose} style={closeBtnStyle}><XIcon size={18} /></button>
        </div>

        {/* Current avatar preview */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <Avatar
            avatarUrl={previewUrl || profile?.avatar_url}
            nombre={profile?.username}
            size={80}
          />
        </div>

        {error && <div style={errorStyle}>{error}</div>}

        {/* Upload section */}
        <div style={sectionStyle}>
          <p style={sectionTitleStyle}>{t("avatar.ui.uploadSection")}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />

          {!file ? (
            <button
              onClick={() => fileInputRef.current.click()}
              style={uploadBtnStyle}
            >
              {t("avatar.ui.choosePhoto")}
            </button>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 13, color: "#9a7d62", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {file.name}
              </span>
              <button
                onClick={() => { setFile(null); setPreviewUrl(null); }}
                style={clearBtnStyle}
              >
                <XIcon size={14} />
              </button>
              <button
                onClick={handleUpload}
                disabled={uploading}
                style={{ ...saveBtnStyle, opacity: uploading ? 0.6 : 1 }}
              >
                {uploading ? t("avatar.ui.saving") : t("avatar.ui.savePhoto")}
              </button>
            </div>
          )}
        </div>

        {/* Preset section */}
        <div style={sectionStyle}>
          <p style={sectionTitleStyle}>{t("avatar.ui.presetSection")}</p>
          <div style={gridStyle}>
            {PRESET_AVATARS.map((preset) => {
              const isSelected = profile?.avatar_url === preset.url;
              const presetName = t(`avatar.${preset.id}.name`);
              const presetDesc = t(`avatar.${preset.id}.desc`);
              return (
                <button
                  key={preset.id}
                  onClick={() => handlePreset(preset)}
                  disabled={uploading}
                  title={`${presetName} · ${presetDesc}`}
                  style={{
                    ...presetBtnStyle,
                    border:     isSelected ? "2px solid #d4af37" : "2px solid transparent",
                    background: isSelected ? "rgba(212,175,55,0.15)" : "#2a1e0f",
                    opacity:    uploading ? 0.6 : 1,
                  }}
                >
                  <img
                    src={preset.url}
                    alt={presetName}
                    style={{ width: 52, height: 52, borderRadius: "50%" }}
                  />
                  <span style={{ fontSize: 9, color: "#f0e4cc", marginTop: 4, textAlign: "center", lineHeight: 1.2, fontWeight: 600 }}>
                    {presetName}
                  </span>
                  <span style={{ fontSize: 8, color: "#9a7d62", textAlign: "center", lineHeight: 1.2, marginTop: 1 }}>
                    {presetDesc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
};

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)",
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: 9999, padding: 20,
};
const modalStyle = {
  background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16, padding: 24,
  width: "100%", maxWidth: 460, maxHeight: "90vh", overflowY: "auto",
  boxShadow: "0 24px 64px rgba(0,0,0,0.7)",
};
const closeBtnStyle = {
  background: "none", border: "none", fontSize: 20, cursor: "pointer",
  color: "#5a4535", lineHeight: 1, padding: "2px 6px", display: "flex",
};
const sectionStyle = {
  background: "#2a1e0f", border: "1px solid #2e2215", borderRadius: 10,
  padding: "14px 16px", marginBottom: 16,
};
const sectionTitleStyle = {
  margin: "0 0 12px", fontSize: 12, fontWeight: 700, color: "#5a4535",
  textTransform: "uppercase", letterSpacing: "0.5px",
};
const uploadBtnStyle = {
  width: "100%", padding: 10, background: "#1c1409",
  border: "1.5px dashed #2e2215", borderRadius: 8,
  fontSize: 13, color: "#9a7d62", cursor: "pointer", fontWeight: 600,
};
const saveBtnStyle = {
  padding: "8px 14px", background: "#d4af37", color: "#0d0a06",
  border: "none", borderRadius: 8, fontWeight: 600, fontSize: 13,
  cursor: "pointer", whiteSpace: "nowrap",
};
const clearBtnStyle = {
  padding: "4px 8px", background: "#2a0a0a", border: "1px solid #8b2020",
  borderRadius: 6, color: "#c07a3f", cursor: "pointer", fontSize: 13, fontWeight: 600,
  display: "flex", alignItems: "center",
};
const gridStyle = {
  display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8,
};
const presetBtnStyle = {
  display: "flex", flexDirection: "column", alignItems: "center",
  padding: "8px 4px", borderRadius: 10, cursor: "pointer",
  transition: "all 0.15s",
};
const errorStyle = {
  background: "#2a0a0a", border: "1px solid #8b2020", borderRadius: 8,
  padding: "10px 14px", marginBottom: 14, fontSize: 13, color: "#c07a3f",
};

export default AvatarSelector;
