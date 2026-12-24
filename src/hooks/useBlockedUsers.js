import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";

// M1 — caché en memoria COMPARTIDA entre todas las instancias de este hook
// (Feed, Amigos, Chats, Ranking, búsqueda...) — se carga una sola vez por
// sesión de la app, no una consulta por pantalla ni por fila. `cachedIds`
// en `null` significa "todavía sin cargar"; una vez resuelto queda en un
// Set (puede estar vacío, "sin bloqueos" es un resultado válido, no se
// vuelve a pedir solo por eso).
let cachedIds = null;
let inFlight = null;
let listeners = [];

function notify() {
  listeners.forEach((fn) => fn(cachedIds));
}

async function loadBlocked() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { cachedIds = new Set(); notify(); return; }
    const { data } = await supabase
      .from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", session.user.id);
    cachedIds = new Set((data || []).map((r) => r.blocked_id));
    notify();
  })();
  try { await inFlight; } finally { inFlight = null; }
}

export function useBlockedUsers() {
  const [ids, setIds] = useState(cachedIds || new Set());

  useEffect(() => {
    listeners.push(setIds);
    if (cachedIds === null) loadBlocked();
    else setIds(cachedIds);
    return () => { listeners = listeners.filter((l) => l !== setIds); };
  }, []);

  return {
    blockedIds: ids,
    isBlocked: (userId) => ids.has(userId),
    refetchBlocked: loadBlocked,
  };
}

// Borra la caché al cerrar sesión — mismo criterio que useUserStats.js, para
// que una cuenta distinta en el mismo dispositivo no vea por un instante los
// bloqueos de la anterior mientras resuelve su propio fetch.
export function clearBlockedUsersCache() {
  cachedIds = null;
  notify();
}

// `block_user` ya rompe amistad y solicitudes pendientes server-side (ver
// migración 20261223040000_user_blocks_and_reports.sql) — acá solo se llama
// y se refresca la caché compartida para que toda la app lo refleje al
// instante, sin que cada pantalla tenga que recargar por su cuenta.
export async function blockUser(userId) {
  const { error } = await supabase.rpc("block_user", { p_user_id: userId });
  if (!error) await loadBlocked();
  return { error };
}

export async function unblockUser(userId) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: new Error("No autenticado") };
  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("blocker_id", session.user.id)
    .eq("blocked_id", userId);
  if (!error) await loadBlocked();
  return { error };
}

// Para la lista "Usuarios bloqueados" de Configuración — a diferencia del
// Set de arriba (solo ids, para filtrar listas), acá sí hace falta
// avatar+nombre, pero es una pantalla dedicada que se abre a propósito,
// no una consulta que corra en cada pantalla de la app.
export async function fetchBlockedProfiles() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return [];
  const { data: blocks } = await supabase
    .from("user_blocks")
    .select("blocked_id, created_at")
    .eq("blocker_id", session.user.id)
    .order("created_at", { ascending: false });
  const ids = (blocks || []).map((b) => b.blocked_id);
  if (ids.length === 0) return [];
  const { data: profiles } = await supabase
    .from("profiles").select("id, username, avatar_url").in("id", ids);
  const map = {};
  (profiles || []).forEach((p) => { map[p.id] = p; });
  // Cuenta borrada: el bloqueo sigue existiendo pero el perfil ya no — se
  // muestra igual (con placeholder) para que se pueda desbloquear/limpiar.
  return ids.map((id) => ({
    id,
    username: map[id]?.username || null,
    avatar_url: map[id]?.avatar_url || null,
  }));
}
