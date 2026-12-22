import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "../services/supabase";
import AvatarFrame from "../components/AvatarFrame";
import PrestigeBadge from "../components/PrestigeBadge";
import ChallengesModal from "../components/ChallengesModal";
import ConfirmModal from "../components/ConfirmModal";
import { useUserStats } from "../hooks/useUserStats";
import InlineError from "../components/InlineError";
import NativePullToRefresh from "../components/NativePullToRefresh";
import { NATIVE_CARD_SHADOW } from "../utils/nativeElevation";
import {
  TrophyIcon, ShieldIcon, TagIcon, MegaphoneIcon, InfoIcon,
  GearIcon, GiftIcon, SignOutIcon, ChevronRightIcon, PersonIcon,
} from "@primer/octicons-react";

// Pestaña "Perfil" de la app nativa (ver NativeShell.js) — todo lo que en
// web vive suelto en el sidebar (Logros, Ligas, Tienda, Noticias, Historia,
// Configuración, Retos) se agrupa acá como un menú. No duplica lógica: cada
// ítem navega a la misma ruta/página que ya existe, o abre el mismo modal.
const PerfilHub = ({ session, profile }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { stats, error: statsError, fromCache: statsFromCache, refetch: refetchStats } = useUserStats();
  const [showChallenges, setShowChallenges] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const username = profile?.username || session?.user?.email || t("perfilHub.defaultUser");

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await supabase.auth.signOut();
  };

  return (
    <>
    {/* Acá no hay título/cabecera propia antes del contenido (a diferencia
        de Bitácora/Colección/Amigos/Chat) — sin eso, la jarra flotando por
        encima no tiene sitio: el padding-top real de <main> (16px,
        NativeShell.js) por sí solo no alcanza ni para un offset chico (una
        jarra de 26px apretada en una caja de 14px quedaba recortada, se
        veía solo una rendija). Este spacer, FUERA del envoltorio de
        tirar-para-actualizar (si estuviera dentro se movería con el
        contenido al tirar, perdiendo el hueco justo cuando hace falta),
        da el resto de hueco que falta — no se ve nunca, es puro
        maquetado. */}
    <div style={{ height: 26 }} />
    <NativePullToRefresh onRefresh={refetchStats} indicatorOffset={40}>
    <div style={pageStyle}>
      {statsError && <InlineError onRetry={refetchStats} stale />}
      {!statsError && statsFromCache && (
        <p style={cacheNoticeStyle}>💾 {t("common.fromCache")}</p>
      )}

      <div
        onClick={() => navigate(`/perfil/${session?.user?.id}`)}
        style={headerStyle}
      >
        <AvatarFrame
          frameSlug={profile?.equipped_frame_slug}
          avatarUrl={profile?.avatar_url}
          nombre={username}
          size={56}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={nameStyle}>{username}</p>
          <p style={levelStyle}>{t("perfilHub.level", { level: stats.level })}</p>
        </div>
        {stats.prestige > 0 && <PrestigeBadge prestige={stats.prestige} size="row" cupSize={32} />}
        <ChevronRightIcon size={16} />
      </div>

      <div style={menuStyle}>
        <MenuRow Icon={PersonIcon} label={t("perfilHub.viewProfile")} onClick={() => navigate(`/perfil/${session?.user?.id}`)} />
        <MenuRow Icon={TrophyIcon} label={t("nav.achievements")} onClick={() => navigate("/logros")} />
        <MenuRow Icon={ShieldIcon} label={t("nav.ranking")} onClick={() => navigate("/ranking")} />
        <MenuRow Icon={TagIcon} label={t("nav.shop")} onClick={() => navigate("/tienda")} />
        <MenuRow Icon={MegaphoneIcon} label={t("nav.tabNoticias")} onClick={() => navigate("/noticias")} />
        <MenuRow Icon={GiftIcon} label={t("perfilHub.challenges")} onClick={() => setShowChallenges(true)} />
        <MenuRow Icon={InfoIcon} label={t("nav.about")} onClick={() => navigate("/sobre-nosotros")} />
        <MenuRow Icon={GearIcon} label={t("nav.settings")} onClick={() => navigate("/configuracion")} />
      </div>

      <div style={menuStyle}>
        <MenuRow Icon={SignOutIcon} label={t("nav.logout")} danger onClick={() => setShowLogoutConfirm(true)} />
      </div>

      {showChallenges && <ChallengesModal onClose={() => setShowChallenges(false)} />}

      {showLogoutConfirm && (
        <ConfirmModal
          title={t("nav.logout")}
          message={t("perfilHub.logoutConfirm")}
          confirmLabel={t("nav.logout")}
          cancelLabel={t("perfilHub.cancel")}
          danger
          onConfirm={handleLogout}
          onCancel={() => setShowLogoutConfirm(false)}
        />
      )}
    </div>
    </NativePullToRefresh>
    </>
  );
};

const MenuRow = ({ Icon, label, onClick, danger }) => (
  <button onClick={onClick} style={{ ...rowStyle, color: danger ? "#e5654f" : "#f0e4cc" }}>
    <Icon size={16} />
    <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
    <ChevronRightIcon size={14} style={{ opacity: 0.4 }} />
  </button>
);

const pageStyle = {
  maxWidth: 520,
  margin: "0 auto",
  display: "flex",
  flexDirection: "column",
  gap: 20,
};
const headerStyle = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "14px 16px",
  background: "#1c1409",
  border: "1px solid #2e2215",
  borderRadius: 14,
  cursor: "pointer",
  color: "#9a7d62",
  boxShadow: NATIVE_CARD_SHADOW,
};
const cacheNoticeStyle = {
  margin: "0 0 4px",
  fontSize: 12,
  color: "#9a7d62",
  textAlign: "center",
};
const nameStyle = {
  margin: 0,
  fontSize: 15,
  fontWeight: 700,
  color: "#f0e4cc",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};
const levelStyle = {
  margin: "2px 0 0",
  fontSize: 12,
  color: "#9a7d62",
};
const menuStyle = {
  display: "flex",
  flexDirection: "column",
  gap: 2,
  background: "#1c1409",
  border: "1px solid #2e2215",
  borderRadius: 14,
  overflow: "hidden",
  boxShadow: NATIVE_CARD_SHADOW,
};
const rowStyle = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "14px 16px",
  background: "none",
  border: "none",
  borderBottom: "1px solid #2e2215",
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  textAlign: "left",
};

export default PerfilHub;
