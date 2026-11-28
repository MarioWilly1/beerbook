import { useEffect, useState, useCallback } from "react";
import { supabase } from "../services/supabase";

export const useFeed = () => {
  const [feed, setFeed]     = useState([]);
  const [loading, setLoading] = useState(true);
  // Si falla la consulta se conserva el `feed` que ya había (en vez de
  // vaciarlo), y se expone `error` para que la UI distinga "sin amigos
  // activos" (feed vacío real) de "no se pudo consultar" (error de red/RLS).
  const [error, setError] = useState(null);

  // `silent` — usado por el pull-to-refresh nativo: refresca sin tocar
  // `loading`, así el feed actual queda visible en vez de tapado por el
  // estado de carga inicial.
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const { data, error: err } = await supabase.rpc("get_friend_feed");
    if (err) {
      setError(err);
    } else {
      setError(null);
      setFeed(data || []);
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return { feed, loading, error, refetch: load };
};
