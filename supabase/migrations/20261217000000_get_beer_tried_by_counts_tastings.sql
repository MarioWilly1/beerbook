BEGIN;

-- ============================================================
-- user_beers.times ya no se rellena (se quitó el campo "veces tomada"
-- del formulario de registro — ver BeerCard.js). get_beer_tried_by()
-- todavía lo leía para el "×N" que se ve junto a cada amigo en el mapa
-- (MapaMundial.js / OriginMapPanel.js) y para ordenar esa lista por
-- quién la probó más. Mismo nombre, mismos parámetros, misma forma de
-- respuesta (times sigue llamándose así) — solo cambia de dónde sale
-- el número: ahora cuenta filas reales de beer_tastings para esa
-- pareja (user_id, beer_id) en vez de leer la columna.
-- ============================================================

DROP FUNCTION IF EXISTS public.get_beer_tried_by(bigint);
CREATE FUNCTION public.get_beer_tried_by(p_beer_id bigint)
RETURNS TABLE (
  user_id     uuid,
  username    text,
  avatar_url  text,
  rating      numeric,
  times       int,
  prestige    int
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    ub.user_id, p.username, p.avatar_url, ub."Rating",
    (
      SELECT count(*)::int FROM public.beer_tastings bt
      WHERE bt.user_id = ub.user_id AND bt.beer_id = ub.beer_id
    ) AS times,
    p.prestige
  FROM public.user_beers ub
  JOIN public.profiles p ON p.id = ub.user_id
  WHERE ub.beer_id = p_beer_id
    AND (
      p.perfil_publico
      OR (
        auth.uid() IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.friendships f
          WHERE f.user_id = auth.uid() AND f.friend_id = ub.user_id
        )
      )
    )
  ORDER BY p.prestige DESC NULLS LAST, times DESC
  LIMIT 15;
$$;
REVOKE EXECUTE ON FUNCTION public.get_beer_tried_by(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_beer_tried_by(bigint) TO anon, authenticated;

COMMIT;
