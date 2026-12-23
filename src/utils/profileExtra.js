// I1 (Tanda I) — `profiles.bio/pais_origen/current_streak/longest_streak`
// van a perder su GRANT SELECT directo (el chat aplica el REVOKE una vez
// el cliente esté listo): hasta el propio dueño del perfil tiene que
// pasar por estas dos funciones SECURITY DEFINER en vez de un
// `.select(...)` directo contra `profiles`. Centralizado acá porque se usa
// en useUserStats.js, useProfile.js, ProfilePage.js y Configuracion.js —
// una función Postgres que devuelve una fila puede llegar por supabase-js
// como array de 1 elemento o como objeto suelto según el camino interno
// (RPC vs PostgREST), así que se normaliza una sola vez acá.
function firstRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

// Ambas RPC devuelven 0 filas si quien pregunta no puede ver ese perfil
// (privado y no amigo) — el default cubre ese caso igual que "no hay
// dato", sin que el resto del código tenga que distinguir null de 0.
export async function fetchVisibleProfileExtra(supabase, userId) {
  const { data } = await supabase.rpc("get_visible_profile_extra", { p_user_id: userId });
  return firstRow(data) || { bio: null, pais_origen: null, current_streak: 0, longest_streak: 0 };
}

export async function fetchVisibleProfileStats(supabase, userId) {
  const { data } = await supabase.rpc("get_visible_profile_stats", { p_user_id: userId });
  return firstRow(data) || { achievements_total: 0, achievement_xp: 0, badge_xp: 0, challenge_xp: 0 };
}
