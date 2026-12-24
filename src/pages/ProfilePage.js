import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "../services/supabase";
import { BADGE_DEFS, TIER_META, TIERS } from "../utils/badges";
import { ACHIEVEMENTS } from "../utils/achievements";
import { getLevelInfo } from "../utils/xp";
import AvatarFrame from "../components/AvatarFrame";
import EquippedTag from "../components/EquippedTag";
import PrestigeBadge from "../components/PrestigeBadge";
import PrestigeAscensionModal from "../components/PrestigeAscensionModal";
import PrestigeCloseupModal from "../components/PrestigeCloseupModal";
import ReportEntryModal from "../components/ReportEntryModal";
import Lightbox from "../components/Lightbox";
import TopTierSection from "../components/TopTierSection";
import PrestigeMissionStatus from "../components/PrestigeMissionStatus";
import BeerLevelBar from "../components/BeerLevelBar";
import { isStreakActive } from "../utils/streak";
import { fetchVisibleProfileExtra, fetchVisibleProfileStats } from "../utils/profileExtra";
import {
  FlagIcon, GearIcon, LocationIcon, StarFillIcon, BeakerIcon, FlameIcon, TrophyIcon, LockIcon, ArrowLeftIcon, XIcon,
  KebabHorizontalIcon, BlockedIcon,
} from "@primer/octicons-react";
import Button from "../components/ui/Button";
import { useBackClose } from "../hooks/useBackClose";
import { useBlockedUsers, unblockUser } from "../hooks/useBlockedUsers";
import BlockUserModal from "../components/BlockUserModal";
import ReportUserModal from "../components/ReportUserModal";
import { toastInfo } from "../utils/toast";

const RECENT_ACHIEVEMENTS_MAX = 6;
const RECENT_ENTRIES_MAX = 3;

const ACH_BY_SLUG = new Map(ACHIEVEMENTS.map((a) => [a.slug, a]));

const ProfilePage = () => {
  const { t } = useTranslation();
  const { userId }   = useParams();
  const navigate     = useNavigate();

  const [currentUserId, setCurrentUserId] = useState(null);
  const [profileData, setProfileData]     = useState(null);
  const [isFriend, setIsFriend]           = useState(false);
  const [hasSentReq, setHasSentReq]       = useState(false);
  const [stats, setStats]                 = useState(null);
  const [featuredDetails, setFeaturedDetails] = useState([]);
  const [achievements, setAchievements]   = useState({ total: 0, recent: [] });
  const [loading, setLoading]             = useState(true);
  const [reqLoading, setReqLoading]       = useState(false);
  const [ascension, setAscension]         = useState(null); // número de prestigio a repetir en el modal, o null
  const [prestigeCloseup, setPrestigeCloseup] = useState(null); // número de prestigio para la vista de cerca, o null
  const [verifiedEntries, setVerifiedEntries] = useState([]);
  const [lightboxSrc, setLightboxSrc]     = useState(null);
  const [reportTarget, setReportTarget]   = useState(null);
  const [hasMission, setHasMission]       = useState(true); // optimista hasta que llegue la respuesta del server
  const [friendsCount, setFriendsCount]   = useState(null);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [showAllAchievements, setShowAllAchievements] = useState(false);
  const [unlockedMap, setUnlockedMap]     = useState({}); // slug -> unlocked_at, para la vista completa de logros
  const [showMenu, setShowMenu]           = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const { isBlocked, refetchBlocked } = useBlockedUsers();

  useEffect(() => {
    const load = async () => {
      setLoading(true);

      const { data: { session } } = await supabase.auth.getSession();
      const viewerId = session?.user?.id || null;
      setCurrentUserId(viewerId);
      const isSelf = viewerId === userId;

      const { data: prof } = await supabase
        .from("profiles")
        // Sin "nombre" — columna restringida a nivel de Postgres, nadie
        // puede leer el nombre real de OTRO usuario (ver
        // 20260826000000_restrict_profiles_nombre_column.sql). Esta
        // pantalla ya solo usa username, que sí es público.
        // I1: tampoco bio/pais_origen/current_streak/longest_streak acá —
        // esas 4 van a perder su GRANT SELECT, se piden aparte vía
        // get_visible_profile_extra (abajo, solo si canSeeStats), que ya
        // aplica la regla dueño/público/amigo server-side.
        .select("id, username, avatar_url, featured_badges, perfil_publico, last_activity_date, prestige, prestige_xp_baseline, equipped_tag_slug, equipped_frame_slug")
        .eq("id", userId)
        .single();

      if (!prof) { setLoading(false); return; }
      setProfileData(prof);

      let friendStatus = false;
      let sentStatus   = false;

      if (viewerId && !isSelf) {
        const [fsRes, sentRes] = await Promise.all([
          supabase.from("friendships")
            .select("friend_id")
            .eq("user_id", viewerId)
            .eq("friend_id", userId)
            .maybeSingle(),
          supabase.from("friendship_requests")
            .select("receiver_id")
            .eq("sender_id", viewerId)
            .eq("receiver_id", userId)
            .maybeSingle(),
        ]);
        friendStatus = !!fsRes.data;
        sentStatus   = !!sentRes.data;
      }

      setIsFriend(friendStatus);
      setHasSentReq(sentStatus);

      const canSeeStats = isSelf || (prof.perfil_publico ?? true) || friendStatus;

      // Contador de amigos estilo redes sociales, al lado del nombre — se
      // muestra con la misma regla de privacidad que el resto de las
      // stats (dueño / perfil público / amigos), no depende de canSeeStats
      // para leerse (get_friends_count es pública, ver
      // 20260805000000_friends_count_rpc.sql) pero sí para mostrarse.
      if (canSeeStats) {
        supabase.rpc("get_friends_count", { p_user_id: userId }).then(({ data }) => {
          setFriendsCount(data ?? 0);
        });
      }

      if (canSeeStats) {
        // I1: bio/pais_origen/current_streak/longest_streak ya no vienen en
        // el .select directo de arriba — se piden acá, siempre que
        // canSeeStats (la propia RPC vuelve a aplicar la regla server-side,
        // esto es solo para no pedirla cuando ni hace falta mostrarla).
        const extraPromise = fetchVisibleProfileExtra(supabase, userId);

        // I1b: user_achievements/user_badges/user_challenge_completions solo
        // tienen policy de SELECT para user_id=auth.uid() — pedirlas directo
        // para OTRO usuario (isSelf=false) siempre volvía 0 filas en
        // silencio (logros/insignias de un amigo se veían vacíos aunque
        // tuviera). Para el propio perfil se sigue pidiendo el detalle
        // completo (recientes, insignias destacadas); para perfiles ajenos
        // se usa get_visible_profile_stats, que solo da los totales/XP pero
        // SÍ funciona server-side con la regla dueño/público/amigo.
        const achBadgesPromise = isSelf
          ? Promise.all([
              supabase.from("user_achievements")
                .select("slug, nombre, unlocked_at, xp_awarded")
                .eq("user_id", userId)
                .order("unlocked_at", { ascending: false }),
              supabase.from("user_badges").select("badge_slug, tier, xp_awarded").eq("user_id", userId),
              supabase.from("user_challenge_completions").select("xp_awarded").eq("user_id", userId),
            ])
          : fetchVisibleProfileStats(supabase, userId);

        const [beersRes, achBadgesRes, entriesRes, litersRes, extra] = await Promise.all([
          supabase.from("user_beers").select('"XP", user_photo_url').eq("user_id", userId),
          achBadgesPromise,
          // user_beers solo tiene policies de SELECT para user_id=auth.uid()
          // — ver el cuaderno de OTRO usuario necesita esta RPC SECURITY
          // DEFINER, que replica server-side la misma regla de canSeeStats
          // (dueño / perfil público / amigos). Ver 20260722010000_visible_user_beers.sql.
          supabase.rpc("get_visible_user_beers", { p_user_id: userId }),
          // Mismo criterio para el total de litros — beer_tastings tiene la
          // misma restricción de RLS (select_own_tastings). Ver
          // 20260816000000_tasting_volume_and_ranking_litros.sql.
          supabase.rpc("get_visible_tastings_liters", { p_user_id: userId }),
          extraPromise,
        ]);

        setProfileData((p) => ({ ...p, ...extra }));

        setVerifiedEntries(
          (entriesRes.data || []).map((row) => ({
            beer_id: row.beer_id,
            user_photo_url: row.user_photo_url,
            beers_new: { nombre: row.beer_nombre },
          }))
        );

        const beerData = beersRes.data || [];
        const beerXP   = beerData.reduce((s, b) => s + (b.XP || 0), 0);

        let achData = [], badgesData = [];
        let achXP, badgeXP, challengeXP, achievementsTotal;
        if (isSelf) {
          const [achRes, badgesRes, challengesRes] = achBadgesRes;
          achData    = achRes.data || [];
          badgesData = badgesRes.data || [];
          achXP       = achData.reduce((s, a) => s + (a.xp_awarded || 0), 0);
          badgeXP     = badgesData.reduce((s, b) => s + (b.xp_awarded || 0), 0);
          challengeXP = (challengesRes.data || []).reduce((s, c) => s + (c.xp_awarded || 0), 0);
          achievementsTotal = achData.length;
        } else {
          achXP             = achBadgesRes.achievement_xp || 0;
          badgeXP           = achBadgesRes.badge_xp || 0;
          challengeXP       = achBadgesRes.challenge_xp || 0;
          achievementsTotal = achBadgesRes.achievements_total || 0;
        }

        const lifetimeXP  = beerXP + achXP + badgeXP + challengeXP;
        const cycleXP      = Math.max(0, lifetimeXP - (prof.prestige_xp_baseline || 0));
        const totalBeers   = beerData.length;
        const verifiedBeers = beerData.filter((b) => b.user_photo_url?.trim()).length;
        const totalLiters  = litersRes.data ? Number(litersRes.data) / 1000 : 0;

        setStats({ totalXP: lifetimeXP, totalBeers, verifiedBeers, totalLiters, ...getLevelInfo(cycleXP) });

        setAchievements({
          total: achievementsTotal,
          // El detalle por logro (fecha, nombre) solo existe para el propio
          // perfil — get_visible_profile_stats da totales, no fila por
          // fila (ver nota arriba). Para un perfil ajeno, "recientes" queda
          // vacío aunque el total ya sea el real.
          recent: achData.slice(0, RECENT_ACHIEVEMENTS_MAX).map((row) => {
            const def = ACH_BY_SLUG.get(row.slug);
            return {
              slug: row.slug,
              emoji: def?.emoji || "🎖️",
              nombre: def?.nombre || row.nombre || row.slug,
              unlockedAt: row.unlocked_at,
            };
          }),
        });
        setUnlockedMap(Object.fromEntries(achData.map((row) => [row.slug, row.unlocked_at])));

        // Insignias destacadas — mismo límite: el tier exacto de cada
        // insignia solo se puede resolver con el detalle fila a fila
        // (user_badges), que solo está disponible para el propio perfil.
        const slugs = isSelf ? (prof.featured_badges || []) : [];
        if (slugs.length > 0) {
          const tierMap = {};
          for (const row of badgesData) {
            if (!tierMap[row.badge_slug]) tierMap[row.badge_slug] = new Set();
            tierMap[row.badge_slug].add(row.tier);
          }
          const details = slugs.map((slug) => {
            const def     = BADGE_DEFS.find((b) => b.slug === slug);
            const unlocked = tierMap[slug] || new Set();
            let currentTier = null;
            for (let i = TIERS.length - 1; i >= 0; i--) {
              if (unlocked.has(TIERS[i])) { currentTier = TIERS[i]; break; }
            }
            return def && currentTier ? { ...def, currentTier } : null;
          }).filter(Boolean);
          setFeaturedDetails(details);
        }
      }

      setLoading(false);
    };

    load();
  }, [userId]);

  const handleSendRequest = async () => {
    if (!currentUserId) return;
    setReqLoading(true);
    const { error } = await supabase.from("friendship_requests").insert({
      sender_id: currentUserId,
      receiver_id: userId,
    });
    setReqLoading(false);
    // M1 — el trigger de BD rompe esto entre bloqueados (P0001 "user_blocked")
    // sin decir de qué lado está el bloqueo — mensaje amable, no se revela.
    if (error) {
      toastInfo(t("block.sendFailedGeneric"));
      return;
    }
    setHasSentReq(true);
  };

  if (loading) return <p style={{ padding: 24, color: "#9a7d62" }}>{t("profile.loading")}</p>;
  if (!profileData) return <p style={{ padding: 24, color: "#9a7d62" }}>{t("profile.notFound")}</p>;

  const isSelf       = currentUserId === userId;
  const canSeeStats  = isSelf || (profileData.perfil_publico ?? true) || isFriend;

  // M1 — perfil de alguien que YO bloqueé: no se muestra su contenido (ni
  // siquiera lo que canSeeStats dejaría ver), solo un aviso + desbloquear.
  // Si quien me bloqueó a mí es él, acá no hay forma de saberlo (user_blocks
  // solo expone mis propios bloqueos) — no hace falta, el propio RLS/trigger
  // ya protege ese caso del lado del servidor.
  if (!isSelf && isBlocked(userId)) {
    return (
      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <div style={{ textAlign: "center", padding: "48px 24px", background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215" }}>
          <div style={{ marginBottom: 12, color: "#9a7d62" }}><BlockedIcon size={40} /></div>
          <p style={{ fontWeight: 700, color: "#f0e4cc", margin: "0 0 8px" }}>{t("block.blockedTitle")}</p>
          <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 20px", lineHeight: 1.5 }}>
            {t("block.blockedBody", { nombre: profileData.username })}
          </p>
          <button
            onClick={async () => { await unblockUser(userId); refetchBlocked(); }}
            style={{ padding: "10px 24px", borderRadius: 10, border: "1px solid #2e2215", background: "#2a1e0f", color: "#9a7d62", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
          >
            {t("settings.privacy.blockedUsers.unblockBtn")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 560, margin: "0 auto" }}>

      {/* Header */}
      <div style={{ marginBottom: 20, padding: 24, background: "#1c1409", borderRadius: 16, border: "1px solid #2e2215", position: "relative" }}>
        {/* M1/M2 — menú de tres puntos, solo en perfil ajeno; discreto,
            arriba a la derecha de la tarjeta de cabecera. */}
        {!isSelf && (
          <div style={{ position: "absolute", top: 12, right: 12 }}>
            <button
              onClick={() => setShowMenu((v) => !v)}
              aria-label={t("block.menuBtn")}
              style={kebabBtnStyle}
            >
              <KebabHorizontalIcon size={18} />
            </button>
            {showMenu && (
              <>
                <div onClick={() => setShowMenu(false)} style={menuBackdropStyle} />
                <div style={menuStyle}>
                  <button
                    onClick={() => { setShowMenu(false); setShowReportModal(true); }}
                    style={menuItemStyle}
                  >
                    <FlagIcon size={14} /> {t("report.menuBtn")}
                  </button>
                  <button
                    onClick={() => { setShowMenu(false); setShowBlockModal(true); }}
                    style={{ ...menuItemStyle, color: "#e5867a" }}
                  >
                    <BlockedIcon size={14} /> {t("block.menuBtn")}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <AvatarFrame frameSlug={profileData.equipped_frame_slug} avatarUrl={profileData.avatar_url} nombre={profileData.username} size={72} />
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
              <h2 style={{ margin: "0 0 4px", fontSize: 22 }}>{profileData.username}</h2>
              {canSeeStats && friendsCount != null && (
                <span
                  onClick={isSelf ? () => navigate("/amigos") : undefined}
                  style={{ fontSize: 13, color: "#9a7d62", cursor: isSelf ? "pointer" : "default" }}
                >
                  {t("friends.count", { count: friendsCount })}
                </span>
              )}
            </div>
            {profileData.equipped_tag_slug && (
              <div style={{ margin: "0 0 6px" }}>
                <EquippedTag slug={profileData.equipped_tag_slug} size="lg" />
              </div>
            )}
            {/* C3: bio y país son datos personales — antes se pintaban
                siempre, sin mirar canSeeStats (se veían de un perfil
                privado sin ser amigo). */}
            {canSeeStats && profileData.pais_origen && (
              <p style={{ margin: "0 0 6px", fontSize: 13, color: "#9a7d62", display: "flex", alignItems: "center", gap: 4 }}>
                <LocationIcon size={13} /> {profileData.pais_origen}
              </p>
            )}
            {canSeeStats && profileData.bio && (
              <p style={{ margin: 0, fontSize: 14, color: "#9a7d62", lineHeight: 1.5 }}>
                {profileData.bio}
              </p>
            )}
          </div>
        </div>

        {profileData.prestige > 0 && (
          <div style={{ marginTop: 18, paddingTop: 18, borderTop: "1px solid #2e2215" }}>
            <div
              onClick={() => setPrestigeCloseup(profileData.prestige)}
              style={{ display: "inline-block", cursor: "pointer" }}
            >
              <PrestigeBadge prestige={profileData.prestige} size="hero" cupSize={128} />
            </div>
            {isSelf && (
              <button onClick={() => setAscension(profileData.prestige)} style={replayBtnStyle}>
                {t("prestige.replay")}
              </button>
            )}
          </div>
        )}
      </div>

      {ascension != null && (
        <PrestigeAscensionModal toPrestige={ascension} onClose={() => setAscension(null)} />
      )}

      {prestigeCloseup != null && (
        <PrestigeCloseupModal prestige={prestigeCloseup} onClose={() => setPrestigeCloseup(null)} />
      )}

      <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />

      {reportTarget && (
        <ReportEntryModal target={reportTarget} onClose={() => setReportTarget(null)} />
      )}

      {showBlockModal && (
        <BlockUserModal
          userId={userId}
          username={profileData.username}
          onClose={() => setShowBlockModal(false)}
          onBlocked={() => {
            setShowBlockModal(false);
            toastInfo(t("block.blockedToast", { nombre: profileData.username }));
            navigate(-1);
          }}
        />
      )}

      {showReportModal && (
        <ReportUserModal
          reportedId={userId}
          reportedUsername={profileData.username}
          kind="perfil"
          onClose={() => setShowReportModal(false)}
        />
      )}

      {/* Nivel + barra de XP — vive solo acá, no en el uso general de la app */}
      {canSeeStats && stats && (
        <div style={{ marginBottom: 20, padding: "16px 20px", background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: "#d4af37" }}>
              Nv. {stats.level}
            </span>
            <span style={{ fontSize: 13, color: "#9a7d62", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <StarFillIcon size={12} /> {stats.totalXP.toLocaleString()} XP
            </span>
          </div>
          <div style={{ margin: "8px 0 6px" }}>
            <BeerLevelBar pct={stats.progressPct} />
          </div>
          <div style={{ fontSize: 12, color: "#9a7d62", textAlign: "right" }}>
            {t("profile.xpToNextLevel", { current: stats.xpIntoLevel, needed: stats.xpNeeded, next: stats.level + 1 })}
          </div>

          {isSelf && (
            <div style={{ marginTop: hasMission ? 14 : 0, paddingTop: hasMission ? 14 : 0, borderTop: hasMission ? "1px solid #2e2215" : "none" }}>
              <PrestigeMissionStatus userId={userId} onVisibilityChange={setHasMission} />
            </div>
          )}
        </div>
      )}

      {/* Stats */}
      {canSeeStats && stats && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 12, marginBottom: 20 }}>
            <StatCard
              icon={BeakerIcon}
              label={t("profile.statBeers")}
              value={stats.totalBeers}
              sub={t("profile.statVerified", { count: stats.verifiedBeers })}
              sub2={stats.totalLiters > 0 ? t("profile.statLiters", { count: stats.totalLiters.toFixed(1) }) : null}
            />
            <StatCard
              icon={FlameIcon}
              label={t("profile.statStreak")}
              value={profileData.longest_streak ?? 0}
              sub={
                isStreakActive(profileData.last_activity_date) && profileData.current_streak > 0
                  ? t("profile.statStreakActive", { count: profileData.current_streak })
                  : t("profile.statStreakSub")
              }
            />
            <StatCard icon={TrophyIcon} label={t("profile.statAchievements")} value={achievements.total} sub={t("profile.statAchievementsSub")} />
          </div>

          {featuredDetails.length > 0 && (
            <div style={{ background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215", padding: "18px 20px", marginBottom: 20 }}>
              <p style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.4px" }}>
                {t("profile.featuredBadgesLabel")}
              </p>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                {featuredDetails.map((b) => {
                  const meta = TIER_META[b.currentTier];
                  return (
                    <div
                      key={b.slug}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "10px 16px", borderRadius: 20,
                        border: `2px solid ${meta.color}`,
                        background: "rgba(255,255,255,0.04)",
                      }}
                    >
                      <span style={{ fontSize: 22 }}>{b.icon}</span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: meta.color }}>{t(`badge.${b.slug}.name`)}</div>
                        <div style={{ fontSize: 11, color: "#9a7d62" }}>{t(`badge.tier.${b.currentTier}`)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <TopTierSection userId={userId} isSelf={isSelf} />

          {verifiedEntries.length > 0 && (
            <div style={{ background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215", padding: "18px 20px", marginBottom: 20 }}>
              <p style={{ margin: "0 0 14px", fontSize: 12, fontWeight: 700, color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.4px" }}>
                {t(isSelf ? "profile.galleryLabelSelf" : "profile.galleryLabelOther")} ({verifiedEntries.length})
              </p>
              {/* D5a: solo las 3 últimas en una fila, + un 4.º hueco "Ver
                  más (N)" que abre la cuadrícula completa a pantalla
                  completa — antes salían TODAS en una rejilla larga que
                  alargaba mucho el perfil. */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {verifiedEntries.slice(0, RECENT_ENTRIES_MAX).map((entry) => (
                  <EntryThumb
                    key={entry.beer_id}
                    entry={entry}
                    onZoom={() => setLightboxSrc(entry.user_photo_url)}
                    onReport={!isSelf && currentUserId ? () => setReportTarget({
                      user_id: userId,
                      beer_id: entry.beer_id,
                      username: profileData.username,
                      beer_nombre: entry.beers_new?.nombre || "",
                    }) : null}
                    reportLabel={t("feed.reportBtn")}
                  />
                ))}
                {verifiedEntries.length > RECENT_ENTRIES_MAX && (
                  <button onClick={() => setShowAllEntries(true)} style={seeMoreTileStyle}>
                    {t("profile.seeMoreEntries", { count: verifiedEntries.length - RECENT_ENTRIES_MAX })}
                  </button>
                )}
              </div>
            </div>
          )}

          <div style={{ background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215", padding: "18px 20px", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.4px" }}>
                {t("profile.recentAchievementsLabel")}
              </p>
              <button onClick={() => setShowAllAchievements(true)} style={seeAllLinkStyle}>
                {t("profile.seeAllAchievements", { unlocked: achievements.total, total: ACHIEVEMENTS.length })}
              </button>
            </div>
            {achievements.recent.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "#9a7d62" }}>{t("profile.noAchievementsYet")}</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 10 }}>
                {achievements.recent.map((a) => (
                  <div key={a.slug} style={achievementTileStyle} title={a.nombre}>
                    <span style={{ fontSize: 22 }}>{a.emoji}</span>
                    <span style={achievementTileLabelStyle}>{a.nombre}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {showAllEntries && (
        <EntriesGallerySheet
          entries={verifiedEntries}
          isSelf={isSelf}
          currentUserId={currentUserId}
          username={profileData.username}
          userId={userId}
          t={t}
          onZoom={setLightboxSrc}
          onReport={setReportTarget}
          onClose={() => setShowAllEntries(false)}
        />
      )}

      {showAllAchievements && (
        <AchievementsSheet
          unlockedMap={unlockedMap}
          t={t}
          onClose={() => setShowAllAchievements(false)}
        />
      )}

      {/* Private profile */}
      {!canSeeStats && (
        <div style={{ textAlign: "center", padding: "32px 24px", background: "#1c1409", borderRadius: 14, border: "1px solid #2e2215", marginBottom: 20 }}>
          <div style={{ marginBottom: 12, color: "#9a7d62" }}><LockIcon size={40} /></div>
          <p style={{ fontWeight: 700, color: "#f0e4cc", margin: "0 0 8px" }}>{t("profile.privateTitle")}</p>
          <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 20px", lineHeight: 1.5 }}>
            {t("profile.privateBody", { nombre: profileData.username })}
          </p>
          {currentUserId && !isSelf && (
            hasSentReq ? (
              <span style={{ fontSize: 13, color: "#9a7d62", background: "#2a1e0f", padding: "8px 18px", borderRadius: 20 }}>
                {t("profile.requestSentPending")}
              </span>
            ) : (
              <button
                onClick={handleSendRequest}
                disabled={reqLoading}
                style={{ padding: "10px 24px", borderRadius: 10, border: "none", background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: reqLoading ? "not-allowed" : "pointer", opacity: reqLoading ? 0.6 : 1 }}
              >
                {reqLoading ? t("profile.sending") : t("profile.addFriend")}
              </button>
            )
          )}
          {/* C3: texto explícito pedido, bajo el bloque — "privateTitle"
              de arriba ya lo decía distinto ("Perfil privado"), esto es
              el texto literal pedido. */}
          <p style={{ margin: "14px 0 0", fontSize: 12, color: "#9a7d62", fontStyle: "italic" }}>
            {t("profile.privateLabel")}
          </p>
        </div>
      )}

      {/* Actions */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {isSelf && (
          <Button variant="secondary" onClick={() => navigate("/configuracion")} style={{ fontSize: 13 }}>
            <GearIcon size={14} /> {t("profile.editProfile")}
          </Button>
        )}
        {!isSelf && canSeeStats && !isFriend && currentUserId && (
          hasSentReq ? (
            <span style={{ fontSize: 13, color: "#9a7d62", background: "#2a1e0f", padding: "10px 18px", borderRadius: 20 }}>
              {t("profile.requestSentPending")}
            </span>
          ) : (
            <button
              onClick={handleSendRequest}
              disabled={reqLoading}
              style={{ padding: "10px 20px", borderRadius: 10, border: "none", background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 13, cursor: reqLoading ? "not-allowed" : "pointer" }}
            >
              {reqLoading ? t("profile.sending") : t("profile.addFriend")}
            </button>
          )
        )}
        {isFriend && (
          <span style={{ fontSize: 13, color: "#2a6b3a", background: "#0f2a18", padding: "10px 18px", borderRadius: 20, fontWeight: 600 }}>
            ✓ {t("profile.areFriends")}
          </span>
        )}
        <Button variant="secondary" onClick={() => navigate(-1)} style={{ fontSize: 13 }}>
          <ArrowLeftIcon size={14} /> {t("profile.back")}
        </Button>
      </div>
    </div>
  );
};

const kebabBtnStyle = {
  width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center",
  background: "none", border: "none", color: "#9a7d62", cursor: "pointer", borderRadius: 8,
};
const menuBackdropStyle = { position: "fixed", inset: 0, zIndex: 40 };
const menuStyle = {
  position: "absolute", top: 44, right: 0, zIndex: 41, minWidth: 190,
  background: "#241a0e", border: "1px solid #2e2215", borderRadius: 10,
  boxShadow: "0 8px 24px rgba(0,0,0,0.5)", overflow: "hidden",
};
const menuItemStyle = {
  width: "100%", minHeight: 44, display: "flex", alignItems: "center", gap: 8,
  padding: "0 16px", background: "none", border: "none", color: "#f0e4cc",
  fontSize: 13.5, fontWeight: 600, cursor: "pointer", textAlign: "left",
};
const replayBtnStyle = {
  display: "block",
  margin: "14px auto 0",
  padding: "6px 16px",
  borderRadius: 999,
  border: "1px solid #2e2215",
  background: "transparent",
  color: "#9a7d62",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer",
};

// ── D5a: miniatura individual de la galería compacta y de la cuadrícula completa ──
const EntryThumb = ({ entry, onZoom, onReport, reportLabel }) => (
  <div style={{ position: "relative" }}>
    <img
      src={entry.user_photo_url}
      alt={entry.beers_new?.nombre || ""}
      title={entry.beers_new?.nombre || ""}
      onClick={onZoom}
      style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8, cursor: "zoom-in", display: "block" }}
    />
    {onReport && (
      <button onClick={onReport} title={reportLabel} style={reportBtnStyle}>
        <FlagIcon size={12} />
      </button>
    )}
  </div>
);

// ── D5a: vista completa (sheet a pantalla completa) de toda la galería ──
const EntriesGallerySheet = ({ entries, isSelf, currentUserId, username, userId, t, onZoom, onReport, onClose }) => {
  useBackClose(onClose);
  return (
  <div style={fullSheetOverlayStyle} onClick={onClose}>
    <div style={fullSheetPanelStyle} onClick={(e) => e.stopPropagation()}>
      <div style={fullSheetHeaderStyle}>
        <span style={fullSheetTitleStyle}>{t(isSelf ? "profile.galleryLabelSelf" : "profile.galleryLabelOther")} ({entries.length})</span>
        <button onClick={onClose} style={fullSheetCloseBtnStyle} aria-label={t("common.close")}>
          <XIcon size={20} />
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))", gap: 10, padding: "0 18px 18px" }}>
        {entries.map((entry) => (
          <EntryThumb
            key={entry.beer_id}
            entry={entry}
            onZoom={() => onZoom(entry.user_photo_url)}
            onReport={!isSelf && currentUserId ? () => onReport({
              user_id: userId,
              beer_id: entry.beer_id,
              username,
              beer_nombre: entry.beers_new?.nombre || "",
            }) : null}
            reportLabel={t("feed.reportBtn")}
          />
        ))}
      </div>
    </div>
  </div>
  );
};

// ── D5b: vista completa de logros (catálogo entero, bloqueados atenuados) ──
const AchievementsSheet = ({ unlockedMap, t, onClose }) => {
  useBackClose(onClose);
  return (
  <div style={fullSheetOverlayStyle} onClick={onClose}>
    <div style={fullSheetPanelStyle} onClick={(e) => e.stopPropagation()}>
      <div style={fullSheetHeaderStyle}>
        <span style={fullSheetTitleStyle}>
          {t("profile.seeAllAchievements", { unlocked: Object.keys(unlockedMap).length, total: ACHIEVEMENTS.length })}
        </span>
        <button onClick={onClose} style={fullSheetCloseBtnStyle} aria-label={t("common.close")}>
          <XIcon size={20} />
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))", gap: 10, padding: "0 18px 18px" }}>
        {ACHIEVEMENTS.map((a) => {
          const unlocked = !!unlockedMap[a.slug];
          return (
            <div key={a.slug} style={{ ...achievementTileStyle, opacity: unlocked ? 1 : 0.35 }} title={a.nombre}>
              <span style={{ fontSize: 22 }}>{unlocked ? a.emoji : <LockIcon size={18} />}</span>
              <span style={achievementTileLabelStyle}>{a.nombre}</span>
            </div>
          );
        })}
      </div>
    </div>
  </div>
  );
};

const reportBtnStyle = {
  position: "absolute", top: 4, right: 4,
  background: "rgba(0,0,0,0.6)", border: "none", borderRadius: 6,
  color: "#f0e4cc", cursor: "pointer", padding: "2px 5px", lineHeight: 1, display: "flex",
};
const seeMoreTileStyle = {
  aspectRatio: "1", borderRadius: 8, border: "1px dashed #3a2e20", background: "#16110a",
  color: "#9a7d62", fontSize: 11, fontWeight: 600, cursor: "pointer",
  display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 4,
};
const seeAllLinkStyle = {
  background: "none", border: "none", color: "#d4af37", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0,
};
const achievementTileStyle = {
  display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
  background: "#16110a", border: "1px solid #2e2215", borderRadius: 10, padding: "10px 6px",
};
const achievementTileLabelStyle = {
  fontSize: 10, color: "#9a7d62", textAlign: "center", lineHeight: 1.25,
  display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
  overflow: "hidden", overflowWrap: "break-word", wordBreak: "break-word",
};
const fullSheetOverlayStyle = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 100060,
};
const fullSheetPanelStyle = {
  position: "absolute", inset: 0, background: "#0d0a06",
  display: "flex", flexDirection: "column", overflowY: "auto",
};
const fullSheetHeaderStyle = {
  position: "sticky", top: 0, zIndex: 1, background: "#0d0a06",
  display: "flex", alignItems: "center", justifyContent: "space-between",
  padding: "calc(14px + env(safe-area-inset-top, 0px)) 18px 14px",
  borderBottom: "1px solid #2e2215",
};
const fullSheetTitleStyle = { fontFamily: "'Playfair Display', serif", fontSize: 17, color: "#f0e4cc" };
const fullSheetCloseBtnStyle = { background: "none", border: "none", color: "#9a7d62", cursor: "pointer", display: "flex", padding: 4 };

const StatCard = ({ icon: Icon, label, value, sub, sub2 }) => (
  <div style={{ background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12, padding: "14px 16px", textAlign: "center" }}>
    <div style={{ fontSize: 11, fontWeight: 700, color: "#9a7d62", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: 6 }}>
      {label}
    </div>
    <div style={{ fontSize: 17, fontWeight: 700, color: "#f0e4cc", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
      {Icon && <Icon size={15} />} {value}
    </div>
    {sub && <div style={{ fontSize: 11, color: "#9a7d62", marginTop: 3 }}>{sub}</div>}
    {sub2 && <div style={{ fontSize: 10, color: "#9a7d62", marginTop: 2 }}>{sub2}</div>}
  </div>
);

export default ProfilePage;
