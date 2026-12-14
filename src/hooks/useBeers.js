import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { getPreloadedBeers } from '../services/beersPreload';

export const useBeers = () => {
  const [beers, setBeers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // `silent` — usado por el pull-to-refresh nativo: refresca los datos sin
  // tocar `loading`, así la lista actual queda visible en vez de tapada por
  // el estado de carga inicial. `usePreload` — solo el primer fetch (ver
  // abajo): reutiliza la petición que beersPreload.js ya arrancó en
  // paralelo con sesión/perfil, en vez de duplicarla.
  const fetchBeers = useCallback(async ({ silent = false, usePreload = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const data = usePreload
        ? await getPreloadedBeers()
        : await supabase
            .from('beers_new')
            .select('*')
            .order('nombre', { ascending: true })
            .then(({ data, error }) => {
              if (error) throw error;
              return data || [];
            });
      setBeers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { fetchBeers({ usePreload: true }); }, [fetchBeers]);

  return { beers, loading, error, refetch: fetchBeers };
};
