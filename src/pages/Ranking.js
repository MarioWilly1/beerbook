import React, { useState, useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useRanking, useLeagues } from "../hooks/useRanking";
import { useUserStats } from "../hooks/useUserStats";
import { useBlockedUsers } from "../hooks/useBlockedUsers";
import { supabase } from "../services/supabase";
import { getLevelInfo } from "../utils/xp";
import { prestigeTierFor } from "../utils/prestigeTiers";
import AvatarFrame from "../components/AvatarFrame";
import EquippedTag from "../components/EquippedTag";
import PrestigeBadge from "../components/PrestigeBadge";
import ReportUserEntriesModal from "../components/ReportUserEntriesModal";
import InlineError from "../components/InlineError";
import { TrophyIcon, CalendarIcon, PeopleIcon, StarIcon, StarFillIcon, BeakerIcon, FlagIcon, ShieldIcon } from "@primer/octicons-react";
import { SkeletonRow } from "../components/ui/Skeleton";

// Insignia numérica oro/plata/bronce para el top 3 — mismo criterio de
// color que ya usan las medallas de Logros.js, en vez del emoji 🥇🥈🥉.
const MEDAL_COLOR = ["#d4af37", "#b0b0b0", "#cd7f32"];
const PositionBadge = ({ pos, isSelf }) => {
  if (pos > 3) {
    return <span style={{ fontSize: 14, color: isSelf ? "#5a3a10" : "#9a7d62" }}>#{pos}</span>;
  }
  // FALLO: la fila propia tiene fondo dorado pleno (ver rowStyle) — el
  // círculo oro/plata/bronce de siempre (igual color de texto y borde
  // que el fondo para el 1er puesto) quedaba invisible encima. Colores
  // oscuros (del mismo tono que el resto del texto en esa fila) en vez
  // de los de medalla cuando es la fila propia.
  const color = isSelf ? "#5a3a10" : MEDAL_COLOR[pos - 1];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      width: 26, height: 26, borderRadius: "50%",
      border: `1.5px solid ${color}`, color, fontSize: 13, fontWeight: 700,
    }}>
      {pos}
    </span>
  );
};

const SCOPE_TABS = [
  { key: "total",   Icon: TrophyIcon,   tKey: "ranking.scope.total"   },
  { key: "semanal", Icon: CalendarIcon, tKey: "ranking.scope.weekly"  },
  { key: "amigos",  Icon: PeopleIcon,   tKey: "ranking.scope.friends" },
];

// No hay ícono de gota/litro en @primer/octicons-react — mismo
// calling-convention `<Icon size={n}/>` que el resto, pero un trazo de
// línea propio (no un emoji envuelto en un span) para que de verdad sea
// un icono, no una imitación.
const DropletIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
    <path d="M8 1.5C8 1.5 3 7 3 10.2A5 5 0 0 0 13 10.2C13 7 8 1.5 8 1.5Z" strokeLinejoin="round" />
  </svg>
);

const DIM_OPTIONS = [
  { key: "xp",     Icon: StarIcon,     tKey: "ranking.dim.xp"     },
  { key: "beers",  Icon: BeakerIcon,   tKey: "ranking.dim.beers"  },
  { key: "litros", Icon: DropletIcon,  tKey: "ranking.dim.litros" },
];

const leagueLabel = (t, prestige) => (prestige === 0 ? t("ranking.leagueBase") : t("ranking.leagueN", { n: prestige }));

const LeagueIcon = ({ prestige, size }) => {
  const tier = prestige > 0 ? prestigeTierFor(prestige) : null;
  return tier
    ? <img src={tier.img} alt="" style={{ width: size, height: size, objectFit: "contain", flexShrink: 0 }} />
    : <span style={{ color: "#9a7d62", flexShrink: 0 }}><ShieldIcon size={size * 0.8} /></span>;
};

// Desplegable de liga: el botón cerrado muestra la copa + nombre de la liga
// actual; al abrirlo, lista las 7 ligas con su copa y cantidad de usuarios.
const LeagueSelect = ({ leagues, league, onChange }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const current = leagues.find((l) => l.prestige === league);

  return (
    <div ref={wrapRef} style={{ position: "relative", marginBottom: 16 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          display: "flex", alignItems: "center", gap: 8, width: "100%",
          padding: "10px 14px", borderRadius: 10,
          border: `1.5px solid ${open ? "#d4af37" : "#2e2215"}`,
          background: "#2a1e0f", color: "#f0e4cc",
          fontWeight: 700, fontSize: 14, cursor: "pointer",
        }}
      >
        <LeagueIcon prestige={league} size={22} />
        <span style={{ flex: 1, textAlign: "left" }}>{leagueLabel(t, league)}</span>
        {current != null && (
          <span style={{ fontSize: 12, color: "#9a7d62", fontWeight: 600 }}>
            {t("ranking.leagueMembers", { count: current.user_count })}
          </span>
        )}
        <span style={{ color: "#9a7d62" }}>{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 20,
          background: "#1c1409", border: "1px solid #2e2215", borderRadius: 10,
          boxShadow: "0 12px 32px rgba(0,0,0,0.5)", overflow: "hidden",
          maxHeight: 320, overflowY: "auto",
        }}>
          {leagues.map((l) => {
            const active = l.prestige === league;
            return (
              <div
                key={l.prestige}
                onClick={() => { onChange(l.prestige); setOpen(false); }}
                style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 14px", cursor: "pointer",
                  background: active ? "rgba(212,175,55,0.12)" : "transparent",
                  borderBottom: "1px solid #2e2215",
                }}
                onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}
                onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}
              >
                <LeagueIcon prestige={l.prestige} size={22} />
                <span style={{ flex: 1, fontSize: 14, fontWeight: active ? 700 : 500, color: active ? "#d4af37" : "#f0e4cc" }}>
                  {leagueLabel(t, l.prestige)}
                </span>
                <span style={{ fontSize: 12, color: "#9a7d62" }}>{t("ranking.leagueMembers", { count: l.user_count })}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ReportIcon = ({ onReport }) => (
  <button
    onClick={(e) => { e.stopPropagation(); onReport(); }}
    title="Reportar"
    style={{
      background: "none", border: "none", color: "inherit", opacity: 0.45,
      cursor: "pointer", padding: "2px 4px", flexShrink: 0, display: "flex",
    }}
  >
    <FlagIcon size={13} />
  </button>
);

const RankingRowXP = ({ entry, isSelf, onClick, selfLabel, verifiedLabel, onReport }) => {
  const pos = Number(entry.rank_pos);
  const { level } = getLevelInfo(Number(entry.total_xp));
  return (
    <div onClick={onClick} style={rowStyle(isSelf, pos, true)}>
      <span style={{ minWidth: 30, display: "flex", justifyContent: "center" }}>
        <PositionBadge pos={pos} isSelf={isSelf} />
      </span>
      <AvatarFrame frameSlug={entry.equipped_frame_slug} avatarUrl={entry.avatar_url} nombre={entry.username} size={36} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 15, color: isSelf ? "#0d0a06" : "#f0e4cc", display: "flex", alignItems: "center", gap: 6 }}>
          <PrestigeBadge prestige={entry.prestige} size="icon" cupSize={24} />
          {entry.username || "Usuario"}
          {isSelf && <span style={{ fontSize: 11, color: "#8b6b2e" }}>{selfLabel}</span>}
        </div>
        <div style={{ fontSize: 12, color: isSelf ? "#3a2a10" : "#9a7d62" }}>Nivel {level}</div>
        {entry.equipped_tag_slug && (
          <div style={{ marginTop: 2 }}>
            <EquippedTag slug={entry.equipped_tag_slug} />
          </div>
        )}
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: isSelf ? "#8b6b2e" : "#d4af37", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
          <StarFillIcon size={12} /> {Number(entry.total_xp).toLocaleString()} XP
        </div>
        <div style={{ fontSize: 11, color: isSelf ? "#5a3a10" : "#9a7d62", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
          <BeakerIcon size={11} /> {entry.total_beers} {verifiedLabel}
        </div>
      </div>
      {!isSelf && onReport && <ReportIcon onReport={onReport} />}
    </div>
  );
};

const RankingRowBeers = ({ entry, isSelf, onClick, selfLabel, verifiedLabel, onReport }) => {
  const pos = Number(entry.rank_pos);
  return (
    <div onClick={onClick} style={rowStyle(isSelf, pos, true)}>
      <span style={{ minWidth: 30, display: "flex", justifyContent: "center" }}>
        <PositionBadge pos={pos} isSelf={isSelf} />
      </span>
      <AvatarFrame frameSlug={entry.equipped_frame_slug} avatarUrl={entry.avatar_url} nombre={entry.username} size={36} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 15, color: isSelf ? "#0d0a06" : "#f0e4cc", display: "flex", alignItems: "center", gap: 6 }}>
          <PrestigeBadge prestige={entry.prestige} size="icon" cupSize={24} />
          {entry.username || "Usuario"}
          {isSelf && <span style={{ fontSize: 11, color: "#8b6b2e" }}>{selfLabel}</span>}
        </div>
        {entry.equipped_tag_slug && (
          <div style={{ marginTop: 2 }}>
            <EquippedTag slug={entry.equipped_tag_slug} />
          </div>
        )}
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#2a6b3a", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
          <BeakerIcon size={12} /> {entry.total_beers}
        </div>
        <div style={{ fontSize: 11, color: isSelf ? "#5a3a10" : "#9a7d62" }}>{verifiedLabel}</div>
      </div>
      {!isSelf && onReport && <ReportIcon onReport={onReport} />}
    </div>
  );
};

const RankingRowLitros = ({ entry, isSelf, onClick, selfLabel, onReport }) => {
  const pos = Number(entry.rank_pos);
  const liters = (Number(entry.total_beers) / 1000).toFixed(1);
  return (
    <div onClick={onClick} style={rowStyle(isSelf, pos, true)}>
      <span style={{ minWidth: 30, display: "flex", justifyContent: "center" }}>
        <PositionBadge pos={pos} isSelf={isSelf} />
      </span>
      <AvatarFrame frameSlug={entry.equipped_frame_slug} avatarUrl={entry.avatar_url} nombre={entry.username} size={36} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 15, color: isSelf ? "#0d0a06" : "#f0e4cc", display: "flex", alignItems: "center", gap: 6 }}>
          <PrestigeBadge prestige={entry.prestige} size="icon" cupSize={24} />
          {entry.username || "Usuario"}
          {isSelf && <span style={{ fontSize: 11, color: "#8b6b2e" }}>{selfLabel}</span>}
        </div>
        {entry.equipped_tag_slug && (
          <div style={{ marginTop: 2 }}>
            <EquippedTag slug={entry.equipped_tag_slug} />
          </div>
        )}
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: isSelf ? "#1a4a6b" : "#4a90d9", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
          <DropletIcon size={12} /> {liters} L
        </div>
      </div>
      {!isSelf && onReport && <ReportIcon onReport={onReport} />}
    </div>
  );
};

const Ranking = () => {
  const { t } = useTranslation();
  const { stats: myStats } = useUserStats();
  const { leagues } = useLeagues();
  const { isBlocked } = useBlockedUsers();
  const [league, setLeague] = useState(null);

  // Default: la liga del propio prestigio, una sola vez, apenas se conoce
  // (prestigeThreshold != null es la señal de "el fetch ya resolvió" — antes
  // de eso stats.prestige vale 0 por defecto y confundiría con Liga Base real).
  useEffect(() => {
    if (league === null && myStats.prestigeThreshold != null) {
      setLeague(myStats.prestige);
    }
  }, [league, myStats.prestigeThreshold, myStats.prestige]);

  const {
    rankingTotal, rankingSemanal, rankingAmigos,
    rankingTotalBeers, rankingAmigosBeers,
    rankingTotalLitros, rankingAmigosLitros, rankingSemanalLitros,
    loading, error, refetch, currentUserId,
  } = useRanking(league);

  const navigate = useNavigate();
  const [scope, setScope]           = useState("total");
  const [dim, setDim]               = useState("xp");
  const [showConsent, setShowConsent] = useState(false);
  const [consentSession, setConsentSession] = useState(null);
  const [reportUser, setReportUser] = useState(null);

  useEffect(() => {
    const checkConsent = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data } = await supabase
        .from("profiles")
        .select("ranking_consent_shown, perfil_publico")
        .eq("id", session.user.id)
        .single();
      if (!data || data.ranking_consent_shown) return;
      // I2: con el perfil privado no hay nada que consentir — no puede
      // aparecer en el ranking igual (regla server-side). Se marca
      // ranking_consent_shown sin ofrecer el botón "aparecer", así no se
      // le pregunta algo que de todas formas no puede elegir "sí".
      if (!(data.perfil_publico ?? true)) {
        await supabase.from("profiles").update({ ranking_consent_shown: true }).eq("id", session.user.id);
        return;
      }
      setConsentSession(session);
      setShowConsent(true);
    };
    checkConsent();
  }, []);

  const handleConsent = async (aparecer) => {
    if (!consentSession) return;
    await supabase.from("profiles").update({
      aparecer_en_ranking: aparecer,
      ranking_consent_shown: true,
    }).eq("id", consentSession.user.id);
    setShowConsent(false);
  };

  const handleDimChange = (newDim) => {
    setDim(newDim);
    if (newDim === "beers" && scope === "semanal") setScope("total");
  };

  const rawList =
    dim === "beers"
      ? (scope === "amigos" ? rankingAmigosBeers : rankingTotalBeers)
      : dim === "litros"
      ? (scope === "amigos" ? rankingAmigosLitros : scope === "semanal" ? rankingSemanalLitros : rankingTotalLitros)
      : scope === "total"   ? rankingTotal
      : scope === "semanal" ? rankingSemanal
      : rankingAmigos;
  // M1 — nunca mostrar en MI ranking a quien yo bloqueé (global y semanal;
  // en "amigos" ya es redundante, bloquear rompe la amistad, pero no cuesta
  // nada aplicarlo igual).
  const list = rawList.filter((e) => !isBlocked(e.id));

  const isOwnLeague     = league === myStats.prestige;
  const selfEntryXP     = rankingTotal.find((e) => e.id === currentUserId);
  const selfEntryBeers  = rankingTotalBeers.find((e) => e.id === currentUserId);
  const selfEntryLitros = rankingTotalLitros.find((e) => e.id === currentUserId);
  const selfEntry       = dim === "beers" ? selfEntryBeers : dim === "litros" ? selfEntryLitros : selfEntryXP;
  const selfInList      = list.some((e) => e.id === currentUserId);

  const subtitleKey = dim === "xp"
    ? scope === "semanal" ? "ranking.subtitles.xpWeekly"
      : scope === "amigos"  ? "ranking.subtitles.xpFriends"
      : "ranking.subtitles.xpTotal"
    : dim === "litros"
    ? scope === "semanal" ? "ranking.subtitles.litrosWeekly"
      : scope === "amigos"  ? "ranking.subtitles.litrosFriends"
      : "ranking.subtitles.litrosTotal"
    : scope === "amigos" ? "ranking.subtitles.beersFriends"
    : "ranking.subtitles.beersTotal";

  const emptyKey = dim === "xp"
    ? scope === "semanal" ? "ranking.empty.xpWeekly"
      : scope === "amigos"  ? "ranking.empty.xpFriends"
      : "ranking.empty.xpTotal"
    : dim === "litros"
    ? scope === "semanal" ? "ranking.empty.litrosWeekly"
      : scope === "amigos"  ? "ranking.empty.litrosFriends"
      : "ranking.empty.litrosTotal"
    : scope === "amigos" ? "ranking.empty.beersFriends"
    : "ranking.empty.beersTotal";

  const currentLeagueCount = leagues.find((l) => l.prestige === league)?.user_count ?? null;
  const selfLabel     = t("ranking.self");
  const verifiedLabel = t("ranking.verifiedLabel");
  const RowComp       = dim === "beers" ? RankingRowBeers : dim === "litros" ? RankingRowLitros : RankingRowXP;

  if (league === null || loading) {
    return (
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        <SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow /><SkeletonRow />
      </div>
    );
  }

  return (
    <>
      {error && <InlineError onRetry={refetch} stale={list.length > 0} />}

      {/* Consent modal */}
      {showConsent && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 999, padding: 20 }}>
          <div style={{ background: "#1c1409", border: "1px solid #2e2215", borderRadius: 18, padding: 36, maxWidth: 420, width: "100%", textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}>
            <div style={{ marginBottom: 12, color: "#d4af37" }}><TrophyIcon size={52} /></div>
            <h3 style={{ margin: "0 0 10px", fontSize: 20, color: "#f0e4cc" }}>{t("ranking.consent.title")}</h3>
            <p style={{ color: "#9a7d62", fontSize: 14, lineHeight: 1.6, margin: "0 0 28px" }}>
              {t("ranking.consent.body")}
              <br /><br />
              {t("ranking.consent.settingsHint")}{" "}
              <strong style={{ color: "#d4af37" }}>{t("ranking.consent.settingsLink")}</strong>.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
              <button
                onClick={() => handleConsent(false)}
                style={{ padding: "11px 22px", borderRadius: 10, border: "1px solid #2e2215", background: "#2a1e0f", color: "#9a7d62", fontWeight: 600, fontSize: 14, cursor: "pointer" }}
              >
                {t("ranking.consent.btnPrivate")}
              </button>
              <button
                onClick={() => handleConsent(true)}
                style={{ padding: "11px 22px", borderRadius: 10, border: "none", background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
              >
                {t("ranking.consent.btnPublic")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <div style={{ maxWidth: 640, margin: "0 auto" }}>
        {/* E4b: en nativo el título ya vive en la cabecera fija (SectionHeader
            con flecha de atrás, ver NativeShell.js) — el h2 suelto se queda
            solo para web. El subtítulo SÍ se mantiene en los dos: depende
            del modo/dimensión elegidos, no es un duplicado de la cabecera. */}
        {!Capacitor.isNativePlatform() && (
          <h2 style={{ margin: "0 0 4px", display: "flex", alignItems: "center", gap: 8 }}>
            <TrophyIcon size={20} /> {t("ranking.title")}
          </h2>
        )}
        <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 20px" }}>{t(subtitleKey)}</p>

        {/* Selector de liga */}
        <LeagueSelect leagues={leagues} league={league} onChange={setLeague} />

        {/* Dimension switcher */}
        <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
          {DIM_OPTIONS.map(({ key, Icon, tKey }) => (
            <button
              key={key}
              onClick={() => handleDimChange(key)}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "6px 14px", borderRadius: 20,
                border: dim === key ? "2px solid #d4af37" : "2px solid #2e2215",
                fontWeight: 700, fontSize: 13, cursor: "pointer",
                background: dim === key ? "rgba(212,175,55,0.15)" : "#2a1e0f",
                color:      dim === key ? "#d4af37" : "#9a7d62",
                transition: "all 0.15s",
              }}
            >
              <Icon size={14} /> {t(tKey)}
            </button>
          ))}
        </div>

        {/* Scope tabs */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
          {SCOPE_TABS.map(({ key, Icon, tKey }) => {
            const disabled = dim === "beers" && key === "semanal";
            const active   = scope === key;
            return (
              <button
                key={key}
                onClick={() => !disabled && setScope(key)}
                disabled={disabled}
                title={disabled ? t("ranking.disabledWeekly") : undefined}
                style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "8px 16px", borderRadius: 8, border: "none",
                  fontWeight: 600, fontSize: 13,
                  cursor: disabled ? "not-allowed" : "pointer",
                  background: disabled ? "#2a1e0f" : active ? "#d4af37" : "#2a1e0f",
                  color:      disabled ? "#9a7d62" : active ? "#0d0a06" : "#9a7d62",
                  opacity: disabled ? 0.4 : 1,
                  transition: "all 0.15s",
                }}
              >
                <Icon size={14} /> {t(tKey)}
              </button>
            );
          })}
        </div>

        {/* List */}
        {error && list.length === 0 ? null : list.length === 0 ? (
          <p style={{ color: "#9a7d62", textAlign: "center", padding: 40 }}>{t(emptyKey)}</p>
        ) : (
          <>
            {list.map((entry) => (
              <RowComp
                key={entry.id}
                entry={entry}
                isSelf={entry.id === currentUserId}
                onClick={() => navigate(`/perfil/${entry.id}`)}
                selfLabel={selfLabel}
                verifiedLabel={verifiedLabel}
                onReport={currentUserId ? () => setReportUser({ id: entry.id, username: entry.username }) : undefined}
              />
            ))}

            {scope === "total" && isOwnLeague && !selfInList && selfEntry && (
              <>
                <div style={{ textAlign: "center", color: "#9a7d62", margin: "8px 0", fontSize: 13 }}>· · ·</div>
                <RowComp
                  entry={selfEntry}
                  isSelf
                  onClick={() => navigate(`/perfil/${selfEntry.id}`)}
                  selfLabel={selfLabel}
                  verifiedLabel={verifiedLabel}
                />
              </>
            )}

            {scope === "total" && isOwnLeague && !selfInList && !selfEntry && (
              <p style={{ textAlign: "center", color: "#9a7d62", fontSize: 13, marginTop: 16 }}>
                {dim === "beers"
                  ? t("ranking.notInRankingBeers")
                  : dim === "litros"
                  ? t("ranking.notInRankingLitros")
                  : t("ranking.notInRankingXP")}
              </p>
            )}

            {scope === "amigos" && list.length === 1 && (
              <p style={{ textAlign: "center", color: "#9a7d62", fontSize: 13, marginTop: 16 }}>
                {t("ranking.onlyYou")}
              </p>
            )}

            {/* Liga con pocos jugadores — igual que "onlyYou" en Amigos,
                para que no parezca que falta cargar algo. */}
            {scope === "total" && currentLeagueCount != null && currentLeagueCount <= 3 && (
              <p style={{ textAlign: "center", color: "#9a7d62", fontSize: 13, marginTop: 16 }}>
                {t("ranking.smallLeague")}
              </p>
            )}
          </>
        )}
      </div>

      {reportUser && (
        <ReportUserEntriesModal user={reportUser} onClose={() => setReportUser(null)} />
      )}
    </>
  );
};

const rowStyle = (isSelf, pos, clickable) => ({
  display: "flex",
  alignItems: "center",
  gap: 12,
  padding: "12px 16px",
  marginBottom: 8,
  borderRadius: 12,
  background: isSelf ? "#d4af37" : "#1c1409",
  border: isSelf
    ? "none"
    : pos <= 3
    ? `2px solid ${["#d4af37", "#a0a0a0", "#cd7f32"][pos - 1]}`
    : "1px solid #2e2215",
  fontWeight: isSelf ? 700 : 400,
  cursor: clickable ? "pointer" : "default",
  transition: "box-shadow 0.15s",
});

export default Ranking;
