import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useFeed } from "../hooks/useFeed";
import { useFeedReactions } from "../hooks/useFeedReactions";
import { useBlockedUsers } from "../hooks/useBlockedUsers";
import AvatarFrame from "../components/AvatarFrame";
import EquippedTag from "../components/EquippedTag";
import PrestigeBadge from "../components/PrestigeBadge";
import Lightbox from "../components/Lightbox";
import ReactionBar from "../components/ReactionBar";
import StoryBar from "../components/StoryBar";
import ReportEntryModal from "../components/ReportEntryModal";
import InlineError from "../components/InlineError";
import { NATIVE_CARD_SHADOW } from "../utils/nativeElevation";
import NativePullToRefresh from "../components/NativePullToRefresh";
import { SkeletonFeedCard } from "../components/ui/Skeleton";
import {
  RssIcon, BeakerIcon, StarFillIcon, CommentIcon, DeviceCameraIcon, FlagIcon, LocationIcon,
} from "@primer/octicons-react";

const ACTION_ICON = {
  register: BeakerIcon,
  rate:     StarFillIcon,
  comment:  CommentIcon,
  photo:    DeviceCameraIcon,
};

function timeAgo(dateStr, t) {
  const diff    = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60_000);
  const hours   = Math.floor(minutes / 60);
  const days    = Math.floor(hours / 24);
  if (minutes < 1)  return t("feed.timeAgo.now");
  if (minutes < 60) return t("feed.timeAgo.minutesAgo", { n: minutes });
  if (hours < 24)   return t("feed.timeAgo.hoursAgo", { n: hours });
  if (days < 7)     return t("feed.timeAgo.daysAgo", { count: days });
  return new Date(dateStr).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

const FeedEntry = ({ entry, reactionData, currentUserId, onToggle, onReport }) => {
  const { t } = useTranslation();
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const ActionIcon = ACTION_ICON[entry.action] || ACTION_ICON.register;
  const label = t(`feed.action.${entry.action}`, { defaultValue: t("feed.action.default") });
  const isOwn = entry.user_id === currentUserId;

  return (
    <>
      <div style={cardStyle}>
        {/* Header: avatar + action + timestamp */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          {/* C3: nombre y avatar tocables → perfil del autor */}
          <Link to={`/perfil/${entry.user_id}`} style={{ flexShrink: 0, display: "flex" }}>
            <AvatarFrame frameSlug={entry.equipped_frame_slug} avatarUrl={entry.avatar_url} nombre={entry.username} size={40} />
          </Link>
          <div style={{ flex: 1 }}>
            <div>
              <Link to={`/perfil/${entry.user_id}`} style={{ fontWeight: 700, fontSize: 14, color: "#f0e4cc", textDecoration: "none" }}>
                {entry.username}
              </Link>
              {" "}
              <PrestigeBadge prestige={entry.prestige} size="sm" />
              {" "}
              <span style={{ fontSize: 14, color: "#9a7d62", display: "inline-flex", alignItems: "center", gap: 4 }}>
                <ActionIcon size={13} /> {label}
              </span>
              {" "}
              <span style={{ fontWeight: 700, fontSize: 14, color: "#d4af37" }}>{entry.beer_nombre}</span>
            </div>
            {entry.equipped_tag_slug && (
              <div style={{ marginTop: 3 }}>
                <EquippedTag slug={entry.equipped_tag_slug} />
              </div>
            )}
          </div>
          <span style={{ fontSize: 12, color: "#9a7d62", flexShrink: 0 }}>
            {timeAgo(entry.created_at, t)}
          </span>
          {!isOwn && (
            <button
              onClick={() => onReport(entry)}
              title={t("feed.reportBtn")}
              style={{
                background: "none", border: "none", color: "#9a7d62",
                cursor: "pointer", padding: "2px 4px", flexShrink: 0,
                opacity: 0.6, display: "flex",
              }}
            >
              <FlagIcon size={13} />
            </button>
          )}
        </div>

        {/* Content: beer photo + rating/comment/user photo */}
        <div style={{ display: "flex", gap: 12 }}>
          {entry.beer_foto_url && (
            <img
              src={entry.beer_foto_url}
              alt={entry.beer_nombre}
              onClick={() => setLightboxSrc(entry.beer_foto_url)}
              style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, flexShrink: 0, cursor: "zoom-in" }}
            />
          )}
          <div style={{ flex: 1 }}>
            {entry.rating != null && Number(entry.rating) > 0 && (
              <div style={{ fontSize: 13, color: "#d4af37", fontWeight: 600, marginBottom: 4, display: "flex", alignItems: "center", gap: 4 }}>
                <StarFillIcon size={13} /> {Number(entry.rating).toFixed(1)} / 5
              </div>
            )}
            {entry.comment?.trim() && (
              <p style={{ margin: "0 0 6px", fontSize: 13, color: "#9a7d62", fontStyle: "italic" }}>
                "{entry.comment.trim()}"
              </p>
            )}
            {entry.user_photo_url?.trim() && (
              <img
                src={entry.user_photo_url}
                alt={t("feed.userPhotoAlt")}
                onClick={() => setLightboxSrc(entry.user_photo_url)}
                style={{ width: 80, height: 60, objectFit: "cover", borderRadius: 6, cursor: "zoom-in" }}
              />
            )}
            {entry.location_public && entry.location_name?.trim() && (
              <div style={{ fontSize: 12, marginTop: 6, display: "flex", alignItems: "center", gap: 4 }}>
                {entry.place_id
                  ? <Link to={`/lugar/${entry.place_id}`} style={{ color: "#8b6b2e", textDecoration: "none", display: "flex", alignItems: "center", gap: 4 }}>
                      <LocationIcon size={12} /> {entry.location_name}
                    </Link>
                  : <span style={{ color: "#8b6b2e", display: "flex", alignItems: "center", gap: 4 }}><LocationIcon size={12} /> {entry.location_name}</span>
                }
              </div>
            )}
          </div>
        </div>

        {/* Reaction bar */}
        <ReactionBar
          activityUserId={entry.user_id}
          activityBeerId={entry.beer_id}
          data={reactionData}
          currentUserId={currentUserId}
          onToggle={onToggle}
        />
      </div>

      <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </>
  );
};

// G2: `header` — la fila de pestañas Feed/Amigos/Chat de Social.js — entra
// DENTRO de este NativePullToRefresh (ya no vive suelta fuera de los tres)
// para que viaje con el contenido al tirar hacia abajo, igual que en
// Dashboard.js (La Barra).
const Feed = ({ header }) => {
  const { t } = useTranslation();
  const { feed: rawFeed, loading, error, refetch } = useFeed();
  const { isBlocked } = useBlockedUsers();
  // M1 — oculta actividad de usuarios que YO bloqueé. get_friend_feed ya
  // solo trae amigos (bloquear rompe la amistad server-side), esto es una
  // red de seguridad cliente para el instante entre bloquear y que el
  // feed se vuelva a pedir.
  const feed = rawFeed.filter((entry) => !isBlocked(entry.user_id));
  const { reactionsMap, toggleReaction, currentUserId } = useFeedReactions(feed);
  const [reportTarget, setReportTarget] = useState(null);

  if (loading) {
    return (
      <div style={{ maxWidth: 600, margin: "0 auto" }}>
        {header}
        <SkeletonFeedCard />
        <SkeletonFeedCard />
        <SkeletonFeedCard />
      </div>
    );
  }

  return (
    <NativePullToRefresh onRefresh={() => refetch({ silent: true })}>
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {header}
      {/* Barra de historias efímeras */}
      <StoryBar />

      <h2 style={{ margin: "0 0 4px", display: "flex", alignItems: "center", gap: 8 }}>
        <RssIcon size={20} /> {t("feed.title")}
      </h2>
      <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 24px" }}>
        {t("feed.subtitle")}
      </p>

      {error && <InlineError onRetry={refetch} stale={feed.length > 0} />}

      {error && feed.length === 0 ? null : feed.length === 0 ? (
        <div style={emptyStyle}>
          <span style={{ color: "#9a7d62" }}><RssIcon size={40} /></span>
          <p style={{ margin: "12px 0 0", fontWeight: 600, color: "#f0e4cc" }}>{t("feed.empty.title")}</p>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "#9a7d62" }}>
            {t("feed.empty.bodyPre")}
            <strong style={{ color: "#d4af37" }}>{t("feed.empty.bodyLink")}</strong>
            {t("feed.empty.bodyPost")}
          </p>
        </div>
      ) : (
        feed.map((entry, i) => {
          const key          = `${entry.user_id}_${entry.beer_id}`;
          const reactionData = reactionsMap[key];
          return (
            <FeedEntry
              key={`${entry.user_id}-${entry.beer_id}-${i}`}
              entry={entry}
              reactionData={reactionData}
              currentUserId={currentUserId}
              onToggle={toggleReaction}
              onReport={setReportTarget}
            />
          );
        })
      )}

      {reportTarget && (
        <ReportEntryModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
    </NativePullToRefresh>
  );
};

const cardStyle  = {
  background: "#1c1409",
  border: "1px solid #2e2215",
  borderRadius: 12,
  padding: 16,
  marginBottom: 16,
  boxShadow: NATIVE_CARD_SHADOW,
};
const emptyStyle = {
  textAlign: "center",
  padding: "60px 20px",
  background: "#1c1409",
  border: "1px solid #2e2215",
  borderRadius: 12,
};

export default Feed;
