import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useFeed } from "../hooks/useFeed";
import { useFeedReactions } from "../hooks/useFeedReactions";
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

const ACTION_EMOJI = {
  register: "🍺",
  rate:     "⭐",
  comment:  "✍️",
  photo:    "📸",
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
  const emoji = ACTION_EMOJI[entry.action] || "🍺";
  const label = t(`feed.action.${entry.action}`, { defaultValue: t("feed.action.default") });
  const isOwn = entry.user_id === currentUserId;

  return (
    <>
      <div style={cardStyle}>
        {/* Header: avatar + action + timestamp */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <AvatarFrame frameSlug={entry.equipped_frame_slug} avatarUrl={entry.avatar_url} nombre={entry.username} size={40} />
          <div style={{ flex: 1 }}>
            <div>
              <span style={{ fontWeight: 700, fontSize: 14, color: "#f0e4cc" }}>{entry.username}</span>
              {" "}
              <PrestigeBadge prestige={entry.prestige} size="sm" />
              {" "}
              <span style={{ fontSize: 14, color: "#9a7d62" }}>{emoji} {label}</span>
              {" "}
              <span style={{ fontWeight: 700, fontSize: 14, color: "#d4af37" }}>{entry.beer_nombre}</span>
            </div>
            {entry.equipped_tag_slug && (
              <div style={{ marginTop: 3 }}>
                <EquippedTag slug={entry.equipped_tag_slug} />
              </div>
            )}
          </div>
          <span style={{ fontSize: 12, color: "#5a4535", flexShrink: 0 }}>
            {timeAgo(entry.created_at, t)}
          </span>
          {!isOwn && (
            <button
              onClick={() => onReport(entry)}
              title={t("feed.reportBtn")}
              style={{
                background: "none", border: "none", color: "#5a4535",
                fontSize: 13, cursor: "pointer", padding: "2px 4px", flexShrink: 0,
                opacity: 0.6,
              }}
            >
              🚩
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
              <div style={{ fontSize: 13, color: "#d4af37", fontWeight: 600, marginBottom: 4 }}>
                ⭐ {Number(entry.rating).toFixed(1)} / 5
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
              <div style={{ fontSize: 12, marginTop: 6 }}>
                {entry.place_id
                  ? <Link to={`/lugar/${entry.place_id}`} style={{ color: "#8b6b2e", textDecoration: "none" }}>
                      📍 {entry.location_name}
                    </Link>
                  : <span style={{ color: "#8b6b2e" }}>📍 {entry.location_name}</span>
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

const Feed = () => {
  const { t } = useTranslation();
  const { feed, loading, error, refetch } = useFeed();
  const { reactionsMap, toggleReaction, currentUserId } = useFeedReactions(feed);
  const [reportTarget, setReportTarget] = useState(null);

  if (loading) return <p style={{ padding: 24, color: "#9a7d62" }}>{t("feed.loading")}</p>;

  return (
    <NativePullToRefresh onRefresh={() => refetch({ silent: true })}>
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {/* Barra de historias efímeras */}
      <StoryBar />

      <h2 style={{ margin: "0 0 4px" }}>📡 {t("feed.title")}</h2>
      <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 24px" }}>
        {t("feed.subtitle")}
      </p>

      {error && <InlineError onRetry={refetch} stale={feed.length > 0} />}

      {error && feed.length === 0 ? null : feed.length === 0 ? (
        <div style={emptyStyle}>
          <p style={{ fontSize: 40, margin: "0 0 12px" }}>🍺</p>
          <p style={{ margin: 0, fontWeight: 600, color: "#f0e4cc" }}>{t("feed.empty.title")}</p>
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
