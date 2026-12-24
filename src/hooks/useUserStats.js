import { useEffect, useRef, useState } from "react";
import { supabase } from "../services/supabase";
import { getLevelInfo } from "../utils/xp";
import { isStreakActive } from "../utils/streak";
import { fetchVisibleProfileExtra } from "../utils/profileExtra";
import { clearBlockedUsersCache } from "./useBlockedUsers";

const EMPTY_STATS = {
  xp: 0, lifetimeXP: 0, level: 1, beers: 0, verifiedBeers: 0,
  currentStreak: 0, longestStreak: 0,
  prestige: 0, prestigeThreshold: null, canPrestige: false,
};

// Cada mount de este hook (ej. PerfilHub se desmonta/remonta al cambiar de
// pestaña) arranca en EMPTY_STATS — sin esta caché, un remount en modo
// avión mostraba "Nivel 1" aunque el usuario ya tuviera Nivel 4 cargado
// antes de perder la conexión. Guardamos el último dato bueno por usuario
// para que un fallo de red muestre el último dato real, no un default.
const cacheKey = (uid) => `ribeers:userStats:${uid}`;
const cacheGet = (uid) => {
  try { return JSON.parse(localStorage.getItem(cacheKey(uid))); } catch { return null; }
};
const cacheSet = (uid, data) => {
  try { localStorage.setItem(cacheKey(uid), JSON.stringify(data)); } catch { /* storage no disponible: no es crítico */ }
};
const cacheClear = (uid) => {
  try { localStorage.removeItem(cacheKey(uid)); } catch { /* storage no disponible: no es crítico */ }
};

export const useUserStats = () => {
  const [stats, setStats] = useState(EMPTY_STATS);
  // Distingue "no hay sesión" (vacío real) de "falló la consulta" (error) —
  // antes ambos casos pisaban `stats` con el mismo default en silencio, así
  // que un fallo de red parecía "perdiste tu progreso" (ej. Nivel 4 -> 1).
  // En error se conserva el último `stats` bueno tal cual estaba.
  const [error, setError] = useState(null);
  // true mientras lo que se ve en pantalla viene de la caché local y
  // todavía no lo confirmó un fetch fresco — aviso discreto distinto del
  // banner de error (acá no hay error, solo "esto es de hace un rato").
  const [fromCache, setFromCache] = useState(false);
  const lastUidRef = useRef(null);

  const fetchStats = async (session) => {
    if (!session) {
      setStats(EMPTY_STATS);
      setError(null);
      setFromCache(false);
      return;
    }

    const uid = session.user.id;
    lastUidRef.current = uid;
    const cached = cacheGet(uid);
    if (cached) {
      setStats(cached);
      setFromCache(true);
    }

    const [beersRes, achRes, badgesRes, challengesRes, profileRes, extra] = await Promise.all([
      supabase.from("user_beers").select('"XP", user_photo_url').eq("user_id", uid),
      supabase.from("user_achievements").select("xp_awarded").eq("user_id", uid),
      supabase.from("user_badges").select("xp_awarded").eq("user_id", uid),
      supabase.from("user_challenge_completions").select("xp_awarded").eq("user_id", uid),
      // I1: current_streak/longest_streak ya NO van en este .select directo
      // — esas columnas van a perder su GRANT SELECT (ver fetchVisibleProfileExtra).
      supabase.from("profiles")
        .select("last_activity_date, prestige, prestige_xp_baseline")
        .eq("id", uid)
        .single(),
      fetchVisibleProfileExtra(supabase, uid),
    ]);

    const firstError = beersRes.error || achRes.error || badgesRes.error
      || challengesRes.error || profileRes.error;
    if (firstError) {
      setError(firstError);
      return;
    }

    // El umbral depende del prestige actual del usuario (cada Prestigio
    // siguiente pide más nivel) — necesita el valor recién resuelto arriba.
    const thresholdRes = await supabase.rpc("get_prestige_threshold", {
      p_current_prestige: profileRes.data?.prestige || 0,
    });
    if (thresholdRes.error) {
      setError(thresholdRes.error);
      return;
    }

    const beerData     = beersRes.data || [];
    const beerXP       = beerData.reduce((s, b) => s + (b.XP || 0), 0);
    const achXP        = (achRes.data       || []).reduce((s, a) => s + (a.xp_awarded || 0), 0);
    const badgeXP      = (badgesRes.data    || []).reduce((s, b) => s + (b.xp_awarded || 0), 0);
    const challengeXP  = (challengesRes.data || []).reduce((s, c) => s + (c.xp_awarded || 0), 0);
    const lifetimeXP   = beerXP + achXP + badgeXP + challengeXP;
    const baseline     = profileRes.data?.prestige_xp_baseline || 0;
    const cycleXP       = Math.max(0, lifetimeXP - baseline);
    const { level }    = getLevelInfo(cycleXP);
    const verifiedBeers = beerData.filter((b) => b.user_photo_url?.trim()).length;
    const prestigeThreshold = thresholdRes.data ?? null;
    const streakActive = isStreakActive(profileRes.data?.last_activity_date);

    const newStats = {
      xp: cycleXP,
      lifetimeXP,
      beers: beerData.length,
      verifiedBeers,
      level,
      currentStreak: streakActive ? (extra.current_streak || 0) : 0,
      longestStreak: extra.longest_streak || 0,
      prestige: profileRes.data?.prestige || 0,
      prestigeThreshold,
      canPrestige: prestigeThreshold != null && level >= prestigeThreshold,
    };
    setError(null);
    setFromCache(false);
    setStats(newStats);
    cacheSet(uid, newStats);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => fetchStats(session));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Borra la caché del usuario que se va — si otra cuenta inicia sesión
      // en el mismo dispositivo, no debe ver ni un instante los datos de la
      // anterior mientras resuelve su propio fetch.
      if (event === "SIGNED_OUT" && lastUidRef.current) {
        cacheClear(lastUidRef.current);
        clearBlockedUsersCache();
        lastUidRef.current = null;
      }
      fetchStats(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const refetch = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    fetchStats(session);
  };

  return { stats, error, fromCache, refetch };
};
