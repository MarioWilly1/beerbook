// Guarda el perfil de un usuario nuevo, o completa el de uno que ya tiene fila.
//
// No usa upsert a propósito: INSERT ... ON CONFLICT DO UPDATE exige permiso
// SELECT sobre las columnas que lee (EXCLUDED.nombre), y "nombre" tiene el
// SELECT revocado (migración 20260826000000_restrict_profiles_nombre_column).
// Con upsert, Postgres responde 42501 "permission denied for table profiles"
// y ningún usuario nuevo podía terminar el registro.
//
// Devuelve { data, error } como supabase-js. Un 23505 significa que otro
// usuario acaba de coger ese username.
export async function saveProfile(supabase, userId, { nombre, username }) {
  // 1) ¿Ya existe la fila? (por ejemplo, un reintento tras un fallo)
  const upd = await supabase
    .from("profiles")
    .update({ nombre, username })
    .eq("id", userId)
    .select("id, username");
  if (upd.error) return { data: null, error: upd.error };
  if (upd.data && upd.data.length > 0) return { data: upd.data[0], error: null };

  // 2) No existe: se crea. El select pide solo columnas legibles (sin nombre).
  const ins = await supabase
    .from("profiles")
    .insert({ id: userId, nombre, username })
    .select("id, username")
    .single();
  return { data: ins.data, error: ins.error };
}
