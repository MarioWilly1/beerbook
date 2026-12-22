import { useEffect, useState, useCallback } from "react";
import { supabase } from "../services/supabase";

export const useCollectibleBeers = () => {
  const [items, setItems]     = useState([]);
  const [loading, setLoading] = useState(true);

  // `silent` — usado por el pull-to-refresh nativo (ver NativePullToRefresh):
  // refresca los datos sin pasar por el estado de loading (que reemplaza
  // toda la pantalla por el placeholder "Cargando Pokédex…", cortando la
  // animación de tirar para actualizar a la mitad).
  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { if (!silent) setLoading(false); return; }

    // Owned = cualquier cerveza que el usuario tenga registrada en su cuaderno
    const [{ data: catalog, error: catalogErr }, { data: userBeers, error: userBeersErr }] = await Promise.all([
      supabase
        .from("beers_new")
        .select("id, nombre, rareza, es_edicion_especial, motivo_edicion, foto_url, foto_thumb_url, estilo, pais, familia")
        .or("rareza.in.(rara,epica,legendaria,mitica),es_edicion_especial.eq.true"),
      supabase
        .from("user_beers")
        .select("beer_id")
        .eq("user_id", session.user.id),
    ]);

    if (catalogErr || userBeersErr) {
      // Si alguna de las dos falla, mejor mostrar la Pokédex vacía que un
      // conteo mentiroso (ej. "owned" mal calculado sobre datos parciales).
      console.error("useCollectibleBeers:", catalogErr || userBeersErr);
      if (!silent) setItems([]);
      if (!silent) setLoading(false);
      return;
    }

    const ownedSet = new Set((userBeers || []).map((r) => r.beer_id));
    const merged = (catalog || []).map((beer) => ({
      ...beer,
      owned: ownedSet.has(beer.id),
      userBeer: null,
    }));

    setItems(merged);
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { items, loading, refetch: fetchData };
};
