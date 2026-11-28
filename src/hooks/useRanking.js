import { useCallback, useEffect, useState } from "react";
import { supabase } from "../services/supabase";

// Ranking dentro de una liga de Prestigio (league = valor de profiles.prestige
// a mirar). Se refetchea cada vez que cambia la liga seleccionada.
export const useRanking = (league) => {
  const [rankingTotal,        setRankingTotal]        = useState([]);
  const [rankingSemanal,      setRankingSemanal]      = useState([]);
  const [rankingAmigos,       setRankingAmigos]       = useState([]);
  const [rankingTotalBeers,   setRankingTotalBeers]   = useState([]);
  const [rankingAmigosBeers,  setRankingAmigosBeers]  = useState([]);
  const [rankingTotalLitros,   setRankingTotalLitros]   = useState([]);
  const [rankingAmigosLitros,  setRankingAmigosLitros]  = useState([]);
  const [rankingSemanalLitros, setRankingSemanalLitros] = useState([]);
  const [loading,            setLoading]            = useState(true);
  const [currentUserId,      setCurrentUserId]      = useState(null);
  // Si falla alguna de las 8 consultas se conserva el ranking que ya había
  // en pantalla (en vez de pisarlo con listas vacías) y se marca `error`.
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (league == null) return;
    setLoading(true);
    const { data: { session } } = await supabase.auth.getSession();
    setCurrentUserId(session?.user?.id || null);

    const results = await Promise.all([
      supabase.rpc("get_ranking_global",         { p_prestige: league }),
      supabase.rpc("get_ranking_semanal",        { p_prestige: league }),
      supabase.rpc("get_ranking_amigos",         { p_prestige: league }),
      supabase.rpc("get_ranking_global_beers",   { p_prestige: league }),
      supabase.rpc("get_ranking_amigos_beers",   { p_prestige: league }),
      supabase.rpc("get_ranking_global_litros",  { p_prestige: league }),
      supabase.rpc("get_ranking_amigos_litros",  { p_prestige: league }),
      supabase.rpc("get_ranking_semanal_litros", { p_prestige: league }),
    ]);

    const firstError = results.find((r) => r.error)?.error;
    if (firstError) {
      setError(firstError);
      setLoading(false);
      return;
    }
    const [
      totalRes, semanalRes, amigosRes, totalBeersRes, amigosBeersRes,
      totalLitrosRes, amigosLitrosRes, semanalLitrosRes,
    ] = results;

    setError(null);
    setRankingTotal(totalRes.data             || []);
    setRankingSemanal(semanalRes.data         || []);
    setRankingAmigos(amigosRes.data           || []);
    setRankingTotalBeers(totalBeersRes.data   || []);
    setRankingAmigosBeers(amigosBeersRes.data || []);
    setRankingTotalLitros(totalLitrosRes.data     || []);
    setRankingAmigosLitros(amigosLitrosRes.data   || []);
    setRankingSemanalLitros(semanalLitrosRes.data || []);
    setLoading(false);
  }, [league]);

  useEffect(() => { load(); }, [load]);

  return {
    rankingTotal, rankingSemanal, rankingAmigos,
    rankingTotalBeers, rankingAmigosBeers,
    rankingTotalLitros, rankingAmigosLitros, rankingSemanalLitros,
    loading, error, refetch: load, currentUserId,
  };
};

// Qué ligas de Prestigio existen realmente (con gente adentro), para el
// selector — evita ofrecer una liga vacía.
export const useLeagues = () => {
  const [leagues, setLeagues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    supabase.rpc("get_active_prestige_leagues").then(({ data, error: err }) => {
      if (err) {
        setError(err);
      } else {
        setError(null);
        setLeagues(data || []);
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  return { leagues, loading, error, refetch: load };
};
