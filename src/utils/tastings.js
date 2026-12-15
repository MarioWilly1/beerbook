// Inserta una cata nueva (primera vez o repetida — el server decide el XP
// vía trigger según si ya existen catas previas para ese user_id/beer_id).
export async function insertTasting(supabase, userId, beerId, fields) {
  return supabase.from("beer_tastings").insert({ user_id: userId, beer_id: beerId, ...fields });
}

// Edita la cata MÁS RECIENTE sin crear una nueva entrada de historial —
// usado cuando el usuario corrige su reseña actual, no cuando registra
// que volvió a probar la cerveza. No otorga XP (inmutable server-side).
export async function updateLatestTasting(supabase, userId, beerId, fields) {
  const { data: latest } = await supabase
    .from("beer_tastings")
    .select("id")
    .eq("user_id", userId)
    .eq("beer_id", beerId)
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latest) return { error: null };
  return supabase.from("beer_tastings").update(fields).eq("id", latest.id);
}

// Borra una cata repetida. El trigger AFTER DELETE en beer_tastings
// (ver 20261216000000_delete_tasting_restores_xp.sql) resta su XP y
// repone la representativa en user_beers — nada que hacer acá aparte
// del DELETE. El .select("id") es necesario para poder distinguir
// "borró de verdad" de "la policy de RLS bloqueó el borrado en
// silencio" (pasa con la primera cata de cada cerveza, que esa policy
// protege a propósito) — sin él, un DELETE sin permiso para ninguna
// fila vuelve con error: null igual que uno exitoso.
export async function deleteTasting(supabase, tastingId) {
  return supabase.from("beer_tastings").delete().eq("id", tastingId).select("id");
}

// Historial completo de catas de una cerveza (para la galería de Mi Cuaderno).
export async function fetchTastingHistory(supabase, userId, beerId) {
  return supabase
    .from("beer_tastings")
    .select("id, rating, comment, user_photo_url, location_name, price_paid, cantidad_ml, xp_earned, created_at")
    .eq("user_id", userId)
    .eq("beer_id", beerId)
    .order("id", { ascending: false });
}
