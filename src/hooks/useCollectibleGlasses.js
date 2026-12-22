import { useEffect, useState, useCallback } from "react";
import { supabase } from "../services/supabase";

// Mismo patrón que useCollectibleBeers.js, pero acá TODO el catálogo de
// copas es "coleccionable" (no hay filtro por rareza como en cervezas —
// el catálogo de copas es chico y cada una vale la pena mostrarla).
// "owned" requiere una fila en user_glasses, que solo se crea junto con
// la foto de verificación (no existe un "logueo sin foto" como en
// cervezas — coleccionar una copa ES subir la foto).
export const useCollectibleGlasses = () => {
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(true);
  // Conserva el catálogo ya mostrado si falla el fetch, en vez de vaciarlo.
  const [error, setError]     = useState(null);

  // `silent` — usado por el pull-to-refresh nativo (ver NativePullToRefresh):
  // refresca sin pasar por el estado de loading, que reemplaza toda la
  // pantalla por el placeholder y cortaría la animación a la mitad.
  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { if (!silent) setLoading(false); return; }

    const [catalogRes, userGlassesRes] = await Promise.all([
      supabase
        .from("glasses")
        .select("id, nombre, marca, descripcion, foto_url, rareza, beer_id"),
      supabase
        .from("user_glasses")
        .select("glass_id, user_photo_url")
        .eq("user_id", session.user.id),
    ]);

    if (catalogRes.error || userGlassesRes.error) {
      setError(catalogRes.error || userGlassesRes.error);
      if (!silent) setLoading(false);
      return;
    }

    const ownedMap = new Map((userGlassesRes.data || []).map((r) => [r.glass_id, r.user_photo_url]));
    const merged = (catalogRes.data || []).map((glass) => ({
      ...glass,
      owned: ownedMap.has(glass.id),
      userPhotoUrl: ownedMap.get(glass.id) || null,
    }));

    setError(null);
    setItems(merged);
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { items, loading, error, refetch: fetchData };
};
