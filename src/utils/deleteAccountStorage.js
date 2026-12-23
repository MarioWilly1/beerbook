// K1 — Borrar mi cuenta: la función `delete_my_account()` (Postgres) solo
// borra filas; los archivos de Storage hay que borrarlos desde el cliente
// ANTES de llamar a la RPC (las políticas *_own_delete lo permiten mientras
// la cuenta siga existiendo — después de borrar la fila de auth.users ya no
// se podría). Mismo patrón de carpeta = userId que usan uploadUserBeerPhoto/
// uploadUserGlassPhoto (utils/photoUpload.js), AvatarSelector.jsx,
// useCreateStory.js y useChatPhoto.js — cada bucket solo tiene UNA carpeta
// por usuario, nunca subcarpetas, así que `list` + `remove` alcanza sin
// recorrer nada más.
const BUCKETS = ["avatars", "user-beers", "user-glasses", "stories", "chat-media"];
const LIST_PAGE_SIZE = 100;

// Devuelve { [bucket]: { ok: boolean, count?: number, error?: string } } —
// nunca lanza: un bucket que falla (no existe, red, permisos) se cuenta y
// se sigue con el resto, nunca bloquea el borrado de los demás ni el paso
// siguiente (la RPC delete_my_account).
export async function deleteUserStorageFiles(supabase, userId) {
  const results = {};

  for (const bucket of BUCKETS) {
    try {
      const allFiles = [];
      let offset = 0;
      let failed = null;
      // Pagina por si algún usuario llegara a tener >100 archivos en un bucket.
      for (;;) {
        const { data, error } = await supabase.storage
          .from(bucket)
          .list(userId, { limit: LIST_PAGE_SIZE, offset });
        if (error) { failed = error.message; break; }
        if (!data || data.length === 0) break;
        allFiles.push(...data);
        if (data.length < LIST_PAGE_SIZE) break;
        offset += LIST_PAGE_SIZE;
      }

      if (failed) { results[bucket] = { ok: false, error: failed }; continue; }
      if (allFiles.length === 0) { results[bucket] = { ok: true, count: 0 }; continue; }

      const paths = allFiles.map((f) => `${userId}/${f.name}`);
      const { error: removeErr } = await supabase.storage.from(bucket).remove(paths);
      results[bucket] = removeErr
        ? { ok: false, error: removeErr.message }
        : { ok: true, count: paths.length };
    } catch (e) {
      results[bucket] = { ok: false, error: e?.message || String(e) };
    }
  }

  return results;
}
