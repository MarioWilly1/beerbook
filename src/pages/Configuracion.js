import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import { useBadges } from "../hooks/useBadges";
import { TIER_META } from "../utils/badges";
import Avatar from "../components/Avatar";
import AvatarSelector from "../components/AvatarSelector";
import UsernameField from "../components/UsernameField";
import HiddenStoriesManager from "../components/HiddenStoriesManager";
import HiddenEntriesManager from "../components/HiddenEntriesManager";
import BlockedUsersManager from "../components/BlockedUsersManager";
import HideEntryPicker from "../components/HideEntryPicker";
import HideEntryModal from "../components/HideEntryModal";
import ConfirmModal from "../components/ConfirmModal";
import DeleteAccountModal from "../components/DeleteAccountModal";
import Onboarding from "../components/Onboarding";
import SuggestBeerModal from "../components/SuggestBeerModal";
import SuggestGlassModal from "../components/SuggestGlassModal";
import Button from "../components/ui/Button";
import PickerSheet from "../components/ui/PickerSheet";
import { getWorldCountries, findCountryByName } from "../utils/worldCountries";
import { fetchVisibleProfileExtra } from "../utils/profileExtra";
import { useIsMobile } from "../hooks/useIsMobile";
import { PersonIcon, LockIcon, SlidersIcon, QuestionIcon, EyeClosedIcon, LightBulbIcon, GearIcon, PencilIcon, BlockedIcon } from "@primer/octicons-react";

const TABS = [
  { key: "perfil",       Icon: PersonIcon,   tKey: "settings.tabs.profile"     },
  { key: "privacidad",   Icon: LockIcon,     tKey: "settings.tabs.privacy"     },
  { key: "preferencias", Icon: SlidersIcon,  tKey: "settings.tabs.preferences" },
  { key: "ayuda",        Icon: QuestionIcon, tKey: "settings.tabs.support"     },
];

const LANGUAGES = [
  { code: "es", label: "Español",  flag: "🇪🇸" },
  { code: "en", label: "English",  flag: "🇬🇧" },
  { code: "de", label: "Deutsch",  flag: "🇩🇪" },
];

const Toggle = ({ value, onChange, label, description, disabled }) => (
  <div style={{ display: "flex", alignItems: "flex-start", gap: 16, padding: "18px 0", borderBottom: "1px solid #2e2215", opacity: disabled ? 0.6 : 1 }}>
    <div style={{ flex: 1 }}>
      <div style={{ fontWeight: 600, color: "#f0e4cc", marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 13, color: "#9a7d62", lineHeight: 1.5 }}>{description}</div>
    </div>
    <button
      onClick={() => !disabled && onChange(!value)}
      disabled={disabled}
      style={{
        width: 48, height: 26, borderRadius: 13, border: "none",
        cursor: disabled ? "not-allowed" : "pointer", background: value ? "#2a6b3a" : "#2a1e0f",
        position: "relative", flexShrink: 0, transition: "background 0.2s",
      }}
    >
      <span style={{
        position: "absolute", top: 3,
        left: value ? 25 : 3, width: 20, height: 20,
        borderRadius: "50%", background: value ? "#f0e4cc" : "#5a4535",
        display: "block", transition: "left 0.2s",
      }} />
    </button>
  </div>
);

const VALID_TABS = TABS.map((tb) => tb.key);

const Configuracion = ({ onProfileChange }) => {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();
  // Soporta deep-link directo a una pestaña (ej. /configuracion?tab=ayuda
  // desde el footer de Atención al Cliente).
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return VALID_TABS.includes(requested) ? requested : "perfil";
  });
  const [session, setSession] = useState(null);
  const [localProfile, setLocalProfile] = useState(null);

  const [nombre, setNombre]     = useState("");
  const [nombreError, setNombreError] = useState("");
  const [username, setUsername] = useState("");
  const [usernameError, setUsernameError] = useState("");
  // Arranca en true: el propio apodo ya guardado es válido por definición
  // hasta que el usuario lo toque — evita que el botón Guardar quede
  // deshabilitado por una fracción de segundo mientras UsernameField hace
  // su primer chequeo contra la base al montar.
  const [usernameValid, setUsernameValid] = useState(true);
  const [bio, setBio]           = useState("");
  const [pais, setPais]         = useState("");
  const [featuredBadges, setFeaturedBadges] = useState([]);
  const [perfilPublico, setPerfilPublico]   = useState(true);
  const [aparecer, setAparecer]             = useState(true);
  // I2: confirmación antes de pasar a privado (sale del ranking global) —
  // el interruptor de "Aparecer en el ranking" NO se toca hasta confirmar.
  const [showPrivateConfirm, setShowPrivateConfirm] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [soundsOn, setSoundsOn]             = useState(
    localStorage.getItem("sounds_enabled") === "true"
  );

  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);
  const [showAvatarSelector, setShowAvatarSelector] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Flujo "Ocultar cerveza de amigos específicos" — antes se abría por
  // cada tarjeta de Mi Cuaderno (HideEntryModal.jsx); acá primero se elige
  // LA cerveza (HideEntryPicker.jsx) y recién después se delega en el mismo
  // modal de siempre para elegir los amigos.
  const [showHidePicker, setShowHidePicker] = useState(false);
  const [hideEntryTarget, setHideEntryTarget] = useState(null); // { id, nombre } de la cerveza elegida
  const [hiddenEntriesReloadKey, setHiddenEntriesReloadKey] = useState(0);

  const { badges } = useBadges();
  const unlockedBadges = badges.filter((b) => b.currentTier);

  const countryOptions = useMemo(() => getWorldCountries(i18n.language), [i18n.language]);
  // Si el valor ya guardado (texto libre histórico) no matchea ningún país
  // de la lista actual, se agrega como opción extra para no perderlo ni
  // mostrar el select vacío — queda seleccionada hasta que el usuario elija otra.
  const unmatchedPais = pais && !findCountryByName(pais, i18n.language) ? pais : null;

  useEffect(() => {
    const load = async () => {
      const { data: { session: s } } = await supabase.auth.getSession();
      if (!s) return;
      setSession(s);
      // nombre (el nombre real) está restringido a nivel de Postgres —
      // ni siquiera el propio dueño puede pedirlo en un SELECT directo,
      // solo vía esta función (ver
      // 20260826000000_restrict_profiles_nombre_column.sql). Se pide
      // aparte, en paralelo, y se mergea en el mismo objeto de siempre
      // para no tocar el resto de este componente.
      // I1: bio/pais_origen ya no van en este .select directo — esas
      // columnas van a perder su GRANT SELECT, hasta el propio dueño pasa
      // por fetchVisibleProfileExtra (misma función que ve el resto de la
      // app para perfiles ajenos).
      const [{ data }, { data: nombreReal }, extra] = await Promise.all([
        supabase
          .from("profiles")
          .select("username, avatar_url, featured_badges, perfil_publico, aparecer_en_ranking")
          .eq("id", s.user.id)
          .single(),
        supabase.rpc("get_my_nombre"),
        fetchVisibleProfileExtra(supabase, s.user.id),
      ]);
      if (data) {
        setLocalProfile({ ...data, ...extra, nombre: nombreReal });
        setNombre(nombreReal || "");
        setUsername(data.username || "");
        setBio(extra.bio || "");
        setPais(extra.pais_origen || "");
        setFeaturedBadges(data.featured_badges || []);
        setPerfilPublico(data.perfil_publico ?? true);
        setAparecer(data.aparecer_en_ranking ?? true);
      }
    };
    load();
  }, []);

  const handleSavePerfil = async () => {
    if (!session) return;
    const trimmedNombre = nombre.trim();
    if (!trimmedNombre) {
      setNombreError(t("settings.profile.errorEmpty"));
      return;
    }
    if (trimmedNombre.length < 2) {
      setNombreError(t("settings.profile.errorMinLength"));
      return;
    }
    if (!usernameValid) {
      setUsernameError(t("username.errors.required"));
      return;
    }
    setNombreError("");
    setUsernameError("");
    setSaving(true);
    const { error } = await supabase.from("profiles").update({
      nombre: trimmedNombre,
      username,
      bio: bio.trim() || null,
      pais_origen: pais.trim() || null,
      featured_badges: featuredBadges,
    }).eq("id", session.user.id);

    if (error) {
      setSaving(false);
      setUsernameError(error.code === "23505" ? t("username.taken") : t("username.saveError"));
      return;
    }

    setNombre(trimmedNombre);
    setLocalProfile((p) => ({ ...p, nombre: trimmedNombre, username }));
    if (onProfileChange) onProfileChange({ nombre: trimmedNombre, username });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleSoundsToggle = (v) => {
    setSoundsOn(v);
    localStorage.setItem("sounds_enabled", v ? "true" : "false");
  };

  const handleLanguageChange = async (lang) => {
    await i18n.changeLanguage(lang);
    if (session) {
      await supabase.from("profiles")
        .update({ preferred_language: lang })
        .eq("id", session.user.id);
    }
  };

  const handlePrivacyToggle = async (field, value) => {
    if (!session) return;
    await supabase.from("profiles").update({ [field]: value }).eq("id", session.user.id);
    if (field === "aparecer_en_ranking") setAparecer(value);
  };

  // I2: pasar a PÚBLICO se aplica directo; pasar a PRIVADO primero pide
  // confirmación (saleBrick del ranking global) — ver handleConfirmPrivate.
  const handleTogglePublic = (makePublic) => {
    if (!makePublic) {
      setShowPrivateConfirm(true);
      return;
    }
    applyPublicChange(true);
  };

  // Regla de Mario: solo aparece en el ranking quien tiene el perfil
  // público — al pasar a privado, perfil_publico y aparecer_en_ranking se
  // escriben JUNTOS en una sola actualización (nunca aparecer_en_ranking=true
  // con perfil_publico=false). Al volver a público, el interruptor de
  // ranking se reactiva pero queda apagado hasta que la persona lo prenda
  // ella misma (no se reenciende solo).
  const applyPublicChange = async (makePublic) => {
    if (!session) return;
    const payload = makePublic
      ? { perfil_publico: true }
      : { perfil_publico: false, aparecer_en_ranking: false };
    await supabase.from("profiles").update(payload).eq("id", session.user.id);
    setPerfilPublico(makePublic);
    if (!makePublic) setAparecer(false);
  };

  const handleConfirmPrivate = () => {
    setShowPrivateConfirm(false);
    applyPublicChange(false);
  };

  const toggleFeaturedBadge = (slug) => {
    if (featuredBadges.includes(slug)) {
      setFeaturedBadges((prev) => prev.filter((s) => s !== slug));
    } else if (featuredBadges.length < 3) {
      setFeaturedBadges((prev) => [...prev, slug]);
    }
  };

  if (!localProfile && !session) {
    return <p style={{ padding: 24, color: "#9a7d62" }}>{t("settings.loading")}</p>;
  }

  return (
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {/* E4b: en nativo el título ya vive en la cabecera fija (SectionHeader
          con flecha de atrás, ver NativeShell.js) — este h2 suelto se queda
          solo para web, que no tiene esa cabecera. */}
      {!Capacitor.isNativePlatform() && (
        <h2 style={{ margin: "0 0 24px", display: "flex", alignItems: "center", gap: 8 }}>
          <GearIcon size={20} /> {t("settings.pageTitle")}
        </h2>
      )}

      {/* Tabs — flex:1 en cada botón reparte el ancho disponible entre las 4
          pestañas para que siempre entren sin necesitar scroll horizontal
          (antes, en pantallas angostas, el ancho fijo de los botones se
          desbordaba y aparecía una barra de scroll horizontal confusa). */}
      <div style={{ display: "flex", gap: 0, marginBottom: 28, borderBottom: "2px solid #2e2215" }}>
        {TABS.map(({ key, Icon, tKey }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="config-tab"
            style={{
              flex: 1, minWidth: 0,
              display: "flex", flexDirection: isMobile ? "column" : "row",
              alignItems: "center", justifyContent: "center", gap: isMobile ? 3 : 6,
              padding: isMobile ? "8px 4px" : "10px 22px", border: "none", background: "none",
              cursor: "pointer", fontWeight: 700, fontSize: isMobile ? 10 : 14,
              color: tab === key ? "#d4af37" : "#9a7d62",
              borderBottom: tab === key ? "3px solid #d4af37" : "3px solid transparent",
              marginBottom: -2, transition: "all 0.15s",
            }}
          >
            <Icon size={isMobile ? 15 : 14} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
              {t(tKey)}
            </span>
          </button>
        ))}
      </div>

      {/* Tab: Perfil */}
      {tab === "perfil" && (
        <div>
          {/* Avatar row */}
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 28, padding: 16, background: "#1c1409", borderRadius: 12, border: "1px solid #2e2215" }}>
            <div style={{ position: "relative", cursor: "pointer" }} onClick={() => setShowAvatarSelector(true)}>
              <Avatar avatarUrl={localProfile?.avatar_url} nombre={localProfile?.username || localProfile?.nombre} size={64} />
              <span style={{ position: "absolute", bottom: 0, right: 0, background: "#d4af37", color: "#0d0a06", borderRadius: "50%", width: 20, height: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <PencilIcon size={11} />
              </span>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16, color: "#f0e4cc" }}>{localProfile?.username ? `@${localProfile.username}` : "—"}</div>
              <button
                onClick={() => setShowAvatarSelector(true)}
                style={{ fontSize: 12, color: "#d4af37", background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 4 }}
              >
                {t("settings.profile.changeAvatar")}
              </button>
            </div>
          </div>

          {/* Nombre real — privado */}
          <div style={{ marginBottom: 20 }}>
            <label style={labelStyle}>
              {t("settings.profile.realNameLabel")}
              <span style={hintInlineStyle}>{t("settings.profile.realNameHint")}</span>
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => {
                if (e.target.value.length <= 30) setNombre(e.target.value);
                if (nombreError) setNombreError("");
              }}
              placeholder={t("settings.profile.realNamePlaceholder")}
              style={{ ...inputStyle, borderColor: nombreError ? "#8b2020" : "#2e2215" }}
              autoCapitalize="words"
              spellCheck="false"
              autoCorrect="off"
            />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
              <span style={{ fontSize: 11, color: "#e06c5a" }}>{nombreError}</span>
              <span style={{ fontSize: 11, color: nombre.length >= 28 ? "#e06c5a" : "#9a7d62" }}>
                {nombre.length}/30
              </span>
            </div>
          </div>

          {/* Apodo público */}
          <div style={{ marginBottom: 20 }}>
            <label style={labelStyle}>
              {t("username.label")}
              <span style={hintInlineStyle}>{t("settings.profile.usernameFieldHint")}</span>
            </label>
            <UsernameField
              value={username}
              onChange={(v) => { setUsername(v); if (usernameError) setUsernameError(""); }}
              currentUserId={session?.user?.id}
              onValidityChange={setUsernameValid}
              dark
            />
            {usernameError && <p style={{ fontSize: 11, color: "#e06c5a", margin: "3px 0 0" }}>{usernameError}</p>}
          </div>

          {/* Bio */}
          <div style={{ marginBottom: 20 }}>
            <label style={labelStyle}>{t("settings.profile.bioLabel")}</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 400))}
              placeholder={t("settings.profile.bioPlaceholder")}
              rows={3}
              style={{ ...inputStyle, resize: "none" }}
              spellCheck="true"
              autoCorrect="on"
              autoCapitalize="sentences"
            />
            <div style={{ fontSize: 11, color: bio.length >= 360 ? "#e06c5a" : "#9a7d62", textAlign: "right", marginTop: 3 }}>
              {bio.length}/400
            </div>
          </div>

          {/* País */}
          <div style={{ marginBottom: 28 }}>
            <PickerSheet
              label={t("settings.profile.countryLabel")}
              placeholder={t("settings.profile.countryPlaceholder")}
              value={pais}
              onChange={setPais}
              options={[
                ...(unmatchedPais ? [{ value: unmatchedPais, label: unmatchedPais }] : []),
                ...countryOptions.map((c) => ({ value: c.name, label: c.name })),
              ]}
            />
          </div>

          {/* Insignias destacadas */}
          <div style={{ marginBottom: 32 }}>
            <label style={labelStyle}>
              {t("settings.profile.featuredBadgesLabel")}{" "}
              <span style={{ fontWeight: 400, color: "#9a7d62", textTransform: "none" }}>
                {t("settings.profile.featuredBadgesCount", { count: featuredBadges.length })}
              </span>
            </label>
            {unlockedBadges.length === 0 ? (
              <p style={{ color: "#9a7d62", fontSize: 13, margin: "8px 0" }}>
                {t("settings.profile.noBadgesHint")}
              </p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
                {unlockedBadges.map((badge) => {
                  const selected = featuredBadges.includes(badge.slug);
                  const disabled = !selected && featuredBadges.length >= 3;
                  const tierColor = TIER_META[badge.currentTier].color;
                  return (
                    <button
                      key={badge.slug}
                      onClick={() => !disabled && toggleFeaturedBadge(badge.slug)}
                      title={
                        disabled
                          ? t("settings.profile.maxBadgesHint")
                          : `${t(`badge.${badge.slug}.name`)} · ${t(`badge.tier.${badge.currentTier}`)}`
                      }
                      style={{
                        display: "flex", alignItems: "center", gap: 8,
                        padding: "8px 14px", borderRadius: 20,
                        border: `2px solid ${selected ? tierColor : "#2e2215"}`,
                        background: selected ? "rgba(255,255,255,0.05)" : "#2a1e0f",
                        cursor: disabled ? "not-allowed" : "pointer",
                        opacity: disabled ? 0.35 : 1,
                        fontWeight: selected ? 700 : 400,
                        fontSize: 13, transition: "all 0.15s",
                      }}
                    >
                      <span style={{ fontSize: 18 }}>{badge.icon}</span>
                      <span style={{ color: selected ? tierColor : "#9a7d62" }}>{t(`badge.${badge.slug}.name`)}</span>
                      {selected && <span style={{ fontSize: 11, color: "#2a6b3a" }}>✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Save */}
          <button
            onClick={handleSavePerfil}
            disabled={saving}
            style={{
              padding: "12px 28px", borderRadius: 10, border: "none",
              fontWeight: 700, fontSize: 14, cursor: saving ? "not-allowed" : "pointer",
              background: saved ? "#2a6b3a" : "#d4af37",
              color: saved ? "#f0e4cc" : "#0d0a06",
              opacity: saving ? 0.7 : 1,
              transition: "all 0.2s",
            }}
          >
            {saved ? t("settings.profile.savedBtn") : saving ? t("settings.profile.savingBtn") : t("settings.profile.saveBtn")}
          </button>
        </div>
      )}

      {/* Tab: Privacidad */}
      {tab === "privacidad" && (
        <div>
          <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 4px", lineHeight: 1.5 }}>
            {t("settings.privacy.intro")}
          </p>
          <Toggle
            value={perfilPublico}
            onChange={handleTogglePublic}
            label={t("settings.privacy.publicProfileLabel")}
            description={t(perfilPublico ? "settings.privacy.publicProfileOn" : "settings.privacy.publicProfileOff")}
          />
          <Toggle
            // Si llegara una fila vieja/inconsistente (aparecer_en_ranking=true
            // con perfil_publico=false, de antes de esta regla) el interruptor
            // se ve apagado igual — nunca "encendido pero deshabilitado".
            value={perfilPublico && aparecer}
            onChange={(v) => handlePrivacyToggle("aparecer_en_ranking", v)}
            disabled={!perfilPublico}
            label={t("settings.privacy.rankingLabel")}
            description={t(perfilPublico ? (aparecer ? "settings.privacy.rankingOn" : "settings.privacy.rankingOff") : "settings.privacy.rankingNeedsPublic")}
          />
          {showPrivateConfirm && (
            <ConfirmModal
              title={t("settings.privacy.goPrivateConfirmTitle")}
              message={t("settings.privacy.goPrivateConfirmBody")}
              confirmLabel={t("settings.privacy.goPrivateConfirmBtn")}
              cancelLabel={t("perfilHub.cancel")}
              danger
              onConfirm={handleConfirmPrivate}
              onCancel={() => setShowPrivateConfirm(false)}
            />
          )}
          <p style={{ fontSize: 12, color: "#9a7d62", marginTop: 20, lineHeight: 1.5 }}>
            {t("settings.privacy.note")}
          </p>

          {/* Ocultar historias de amigos específicos */}
          <div style={{ marginTop: 28, paddingTop: 24, borderTop: "1px solid #2e2215" }}>
            <div style={{ fontWeight: 700, color: "#f0e4cc", marginBottom: 4, fontSize: 15 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><EyeClosedIcon size={16} /> {t("settings.privacy.hiddenStories.title")}</span>
            </div>
            <p style={{ fontSize: 13, color: "#9a7d62", margin: "0 0 14px", lineHeight: 1.5 }}>
              {t("settings.privacy.hiddenStories.description")}
            </p>
            {session && <HiddenStoriesManager currentUserId={session.user.id} />}
          </div>

          {/* Ocultar cervezas de amigos específicos */}
          <div style={{ marginTop: 28, paddingTop: 24, borderTop: "1px solid #2e2215" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700, color: "#f0e4cc", fontSize: 15 }}>
                <EyeClosedIcon size={16} /> {t("settings.privacy.hiddenEntries.title")}
              </span>
              <button
                onClick={() => setShowHidePicker(true)}
                style={{
                  padding: "5px 12px", borderRadius: 20, border: "1px solid rgba(212,175,55,0.4)",
                  background: "rgba(212,175,55,0.1)", color: "#d4af37", fontSize: 12, fontWeight: 700,
                  cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0,
                }}
              >
                {t("settings.privacy.hiddenEntries.addBtn")}
              </button>
            </div>
            <p style={{ fontSize: 13, color: "#9a7d62", margin: "0 0 14px", lineHeight: 1.5 }}>
              {t("settings.privacy.hiddenEntries.description")}
            </p>
            {session && <HiddenEntriesManager key={hiddenEntriesReloadKey} currentUserId={session.user.id} />}
          </div>

          {/* M1.5 — Usuarios bloqueados */}
          <div style={{ marginTop: 28, paddingTop: 24, borderTop: "1px solid #2e2215" }}>
            <div style={{ fontWeight: 700, color: "#f0e4cc", marginBottom: 4, fontSize: 15 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><BlockedIcon size={16} /> {t("settings.privacy.blockedUsers.title")}</span>
            </div>
            <p style={{ fontSize: 13, color: "#9a7d62", margin: "0 0 14px", lineHeight: 1.5 }}>
              {t("settings.privacy.blockedUsers.description")}
            </p>
            {session && <BlockedUsersManager />}
          </div>
        </div>
      )}

      {showHidePicker && (
        <HideEntryPicker
          onPick={(beer) => { setHideEntryTarget(beer); setShowHidePicker(false); }}
          onClose={() => setShowHidePicker(false)}
        />
      )}
      {hideEntryTarget && session && (
        <HideEntryModal
          userId={session.user.id}
          beerId={hideEntryTarget.id}
          beerNombre={hideEntryTarget.nombre}
          onClose={() => setHideEntryTarget(null)}
          onSaved={() => { setHideEntryTarget(null); setHiddenEntriesReloadKey((k) => k + 1); }}
        />
      )}

      {/* Tab: Preferencias */}
      {tab === "preferencias" && (
        <div>
          <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 4px", lineHeight: 1.5 }}>
            {t("settings.prefs.audioNote")}
          </p>
          <Toggle
            value={soundsOn}
            onChange={handleSoundsToggle}
            label={t("settings.prefs.audioTitle")}
            description={t(soundsOn ? "settings.prefs.audioOn" : "settings.prefs.audioOff")}
          />

          {/* Selector de idioma */}
          <div style={{ paddingTop: 24 }}>
            <div style={{ fontWeight: 600, color: "#f0e4cc", marginBottom: 10 }}>
              {t("settings.prefs.languageTitle")}
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {LANGUAGES.map(({ code, label, flag }) => {
                const active = i18n.language?.startsWith(code);
                return (
                  <button
                    key={code}
                    onClick={() => handleLanguageChange(code)}
                    style={{
                      padding: "10px 18px",
                      borderRadius: 10,
                      border: `2px solid ${active ? "#d4af37" : "#2e2215"}`,
                      background: active ? "rgba(212,175,55,0.12)" : "#2a1e0f",
                      fontWeight: active ? 700 : 400,
                      color: active ? "#d4af37" : "#9a7d62",
                      cursor: "pointer",
                      fontSize: 14,
                      transition: "all 0.15s",
                    }}
                  >
                    {flag} {label}
                  </button>
                );
              })}
            </div>
            <p style={{ fontSize: 12, color: "#9a7d62", marginTop: 10 }}>
              {t("settings.prefs.languageNote")}
            </p>
          </div>

          {/* Volver a ver la introducción animada */}
          <div style={{ paddingTop: 24, marginTop: 24, borderTop: "1px solid #2e2215" }}>
            <div style={{ fontWeight: 600, color: "#f0e4cc", marginBottom: 10 }}>
              {t("settings.prefs.onboardingTitle")}
            </div>
            <button
              onClick={() => setShowOnboarding(true)}
              style={{
                padding: "10px 20px", borderRadius: 10, border: "1px solid #2e2215",
                background: "#2a1e0f", color: "#d4af37", fontWeight: 700, fontSize: 14,
                cursor: "pointer",
              }}
            >
              {t("settings.prefs.onboardingBtn")}
            </button>
          </div>
        </div>
      )}

      {/* Tab: Ayuda y Soporte */}
      {tab === "ayuda" && session && <SupportTab session={session} t={t} />}

      {/* K1 — Zona de peligro: fija al final, siempre visible sin importar
          la pestaña activa (mismo criterio que el link legal de abajo). */}
      {session && (
        <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #2e2215" }}>
          <p style={dangerSectionLabelStyle}>{t("settings.account.sectionTitle")}</p>
          <button onClick={() => setShowDeleteAccount(true)} style={deleteAccountBtnStyle}>
            {t("settings.account.deleteBtn")}
          </button>
        </div>
      )}

      {showDeleteAccount && (
        <DeleteAccountModal userId={session.user.id} onClose={() => setShowDeleteAccount(false)} />
      )}

      {/* Ítem fijo, siempre visible sin importar la pestaña activa */}
      <div style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #2e2215", textAlign: "center" }}>
        <Link to="/legal" style={{ fontSize: 12, color: "#9a7d62", textDecoration: "underline" }}>
          {t("settings.legalLink")}
        </Link>
      </div>

      {/* Avatar selector modal */}
      {showAvatarSelector && session && (
        <AvatarSelector
          profile={localProfile}
          session={session}
          onSave={(url) => {
            setLocalProfile((p) => ({ ...p, avatar_url: url }));
            setShowAvatarSelector(false);
          }}
          onClose={() => setShowAvatarSelector(false)}
        />
      )}

      {showOnboarding && session && (
        <Onboarding
          userId={session.user.id}
          onFinish={() => {
            setShowOnboarding(false);
            if (onProfileChange) onProfileChange({ onboarding_visto: true });
          }}
        />
      )}
    </div>
  );
};

const labelStyle = {
  display: "block", fontSize: 12, fontWeight: 700, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 6,
};
// K1 — "Borrar mi cuenta": rojo suave, no llamativo (a pedido explícito),
// nunca el tono de alarma fuerte que sí usa el botón final del modal.
const dangerSectionLabelStyle = {
  fontSize: 12, fontWeight: 700, color: "#9a7d62",
  textTransform: "uppercase", letterSpacing: "0.4px", margin: "0 0 10px",
};
const deleteAccountBtnStyle = {
  minHeight: 44, padding: "0 18px", borderRadius: 10,
  border: "1px solid rgba(192,57,43,0.3)", background: "rgba(192,57,43,0.08)",
  color: "#c08177", fontWeight: 600, fontSize: 14, cursor: "pointer",
};
const hintInlineStyle = {
  fontWeight: 400, textTransform: "none", letterSpacing: 0,
  color: "#9a7d62", marginLeft: 8, fontSize: 11,
};
const inputStyle = {
  width: "100%", padding: "10px 12px", border: "1px solid #2e2215",
  borderRadius: 8, fontSize: 14, boxSizing: "border-box", background: "#2a1e0f", color: "#f0e4cc",
};

// ── Tab Ayuda y Soporte ───────────────────────────────────────────────────────
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" });
}

const SupportTab = ({ session, t }) => {
  const [subject, setSubject]     = useState("");
  const [message, setMessage]     = useState("");
  const [sending, setSending]     = useState(false);
  const [sent, setSent]           = useState(false);
  const [tickets, setTickets]     = useState([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [showSuggest, setShowSuggest] = useState(false);
  const [showSuggestGlass, setShowSuggestGlass] = useState(false);

  const loadTickets = useCallback(async () => {
    setTicketsLoading(true);
    const { data } = await supabase
      .from("support_tickets")
      .select("id, subject, status, created_at")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false });
    setTickets(data || []);
    setTicketsLoading(false);
  }, [session.user.id]);

  useEffect(() => { loadTickets(); }, [loadTickets]);

  const handleSend = async () => {
    if (!subject.trim() || !message.trim()) return;
    setSending(true);
    const { error } = await supabase.from("support_tickets").insert({
      user_id: session.user.id,
      subject: subject.trim(),
      message: message.trim(),
    });
    if (!error) {
      setSubject("");
      setMessage("");
      setSent(true);
      await loadTickets();
      setTimeout(() => setSent(false), 3000);
    }
    setSending(false);
  };

  return (
    <div>
      {/* Entrada a SuggestBeerModal — antes solo vivía como link suelto en
          la cabecera de La Barra (quitado, ver Dashboard.js); acá queda un
          segundo punto de entrada permanente, sin depender de estar
          buscando algo que no aparece. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: "14px 16px", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <LightBulbIcon size={18} />
          <span style={{ fontSize: 14, fontWeight: 600, color: "#f0e4cc" }}>{t("settings.suggestBeer.label")}</span>
        </div>
        <Button variant="secondary" onClick={() => setShowSuggest(true)}>
          {t("settings.suggestBeer.btn")}
        </Button>
      </div>
      {showSuggest && <SuggestBeerModal onClose={() => setShowSuggest(false)} t={t} />}

      {/* Mismo patrón que "Sugerir una cerveza" — antes vivía como botón
          suelto en la cabecera de Copas (quitado, ver GlassesTab.js). */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: "14px 16px", marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <LightBulbIcon size={18} />
          <span style={{ fontSize: 14, fontWeight: 600, color: "#f0e4cc" }}>{t("settings.suggestGlass.label")}</span>
        </div>
        <Button variant="secondary" onClick={() => setShowSuggestGlass(true)}>
          {t("settings.suggestGlass.btn")}
        </Button>
      </div>
      {showSuggestGlass && <SuggestGlassModal onClose={() => setShowSuggestGlass(false)} />}

      <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 20px", lineHeight: 1.6 }}>
        {t("settings.support.description")}
      </p>

      {/* Formulario */}
      <div style={{ background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: 20, marginBottom: 28 }}>
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>{t("settings.support.subjectLabel")}</label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value.slice(0, 120))}
            placeholder={t("settings.support.subjectPlaceholder")}
            style={inputStyle}
            disabled={sending}
          />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>{t("settings.support.messageLabel")}</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value.slice(0, 400))}
            placeholder={t("settings.support.messagePlaceholder")}
            rows={4}
            maxLength={400}
            style={{ ...inputStyle, resize: "none", fontFamily: "Inter, sans-serif" }}
            disabled={sending}
            spellCheck="true"
            autoCorrect="on"
            autoCapitalize="sentences"
          />
          <div style={{ fontSize: 11, color: message.length >= 360 ? "#e06c5a" : "#9a7d62", textAlign: "right", marginTop: 3 }}>
            {message.length}/400
          </div>
        </div>
        {sent ? (
          <p style={{ color: "#4caf50", fontWeight: 600, fontSize: 14, margin: 0 }}>
            ✓ {t("settings.support.sent")}
          </p>
        ) : (
          <button
            onClick={handleSend}
            disabled={!subject.trim() || !message.trim() || sending}
            style={{
              padding: "10px 24px", borderRadius: 8, border: "none",
              background: !subject.trim() || !message.trim() || sending ? "#2a1e0f" : "#d4af37",
              color: !subject.trim() || !message.trim() || sending ? "#9a7d62" : "#0d0a06",
              fontWeight: 700, fontSize: 14,
              cursor: !subject.trim() || !message.trim() || sending ? "not-allowed" : "pointer",
              transition: "all 0.15s",
            }}
          >
            {sending ? t("settings.support.sending") : t("settings.support.sendBtn")}
          </button>
        )}
      </div>

      {/* Historial */}
      <div>
        <h3 style={{ margin: "0 0 14px", fontSize: 15, fontWeight: 700, color: "#f0e4cc" }}>
          {t("settings.support.historyTitle")}
        </h3>
        {ticketsLoading ? (
          <p style={{ color: "#9a7d62", fontSize: 13 }}>{t("settings.loading")}</p>
        ) : tickets.length === 0 ? (
          <p style={{ color: "#9a7d62", fontSize: 13 }}>{t("settings.support.historyEmpty")}</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {tickets.map((tk) => (
              <div key={tk.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px", background: "#1c1409", border: "1px solid #2e2215", borderRadius: 10 }}>
                <span style={{
                  fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, flexShrink: 0,
                  background: tk.status === "open" ? "rgba(212,175,55,0.12)" : "rgba(42,107,58,0.18)",
                  color: tk.status === "open" ? "#d4af37" : "#4caf50",
                }}>
                  {tk.status === "open" ? t("settings.support.statusOpen") : t("settings.support.statusResolved")}
                </span>
                <span style={{ flex: 1, color: "#f0e4cc", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {tk.subject}
                </span>
                <span style={{ fontSize: 12, color: "#9a7d62", flexShrink: 0 }}>
                  {fmtDate(tk.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Configuracion;
