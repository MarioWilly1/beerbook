-- ============================================================
-- PRESTIGIO ESCALADO POR EL TAMAÑO DEL CATÁLOGO (N = filas de beers_new)
--
-- Objetivo (Mario): el Prestigio máximo (copa de gemas, nº 6) solo se
-- consigue con TODAS las cervezas de la app registradas completas
-- (foto + puntuación + comentario) y además más de ~10.000 cervezas
-- tomadas en total (las repeticiones cuentan). Nunca se "pasa" el juego:
-- cada vez que el catálogo crece, todos los baremos suben solos.
--
-- Por Prestigio k (1..6; del 7 en adelante se repite el 6 multiplicando
-- las puertas por (k-5)):
--   cervezas distintas registradas  = ceil(N * [0.10, 0.25, 0.40, 0.60, 0.80, 1.00])
--   entradas completas              = ceil(N * [0,    0,    0.10, 0.25, 0.50, 1.00])
--   cervezas tomadas en total       = ceil(N * [0.5,  2,    6,    14,   26,   40  ])
--   nivel (XP desde el último Prestigio): reparto del XP máximo teórico
--     X = N * 205 * 0.95   (205 = 85 XP de primera cata completa + 40 repeticiones x 3 XP)
--     acumulado = [4 %, 10 %, 20 %, 35 %, 60 %, 100 %] de X
--
-- Del 7 en adelante, distintas y completas se quedan en el 100 % del catálogo (no puede haber más
-- cervezas distintas que N); solo escalan las tomadas (x(k-5)) y el nivel.
-- Con N = 252: distintas 26/63/101/152/202/252; completas 0/0/26/63/126/252;
-- tomadas 126/504/1.512/3.528/6.552/10.080; nivel 6/7/9/11/15/19.
-- Se mantienen las misiones de diversidad de prestige_missions
-- (países, estilos, amigos, colección). Se elimina la de totalBeers (15 fijas),
-- sustituida por la puerta escalada.
-- ============================================================

DELETE FROM public.prestige_missions WHERE metric = 'totalBeers';

CREATE OR REPLACE FUNCTION public.prestige_share(k int)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT (ARRAY[0.04, 0.10, 0.20, 0.35, 0.60, 1.00])[LEAST(GREATEST(k,1),6)];
$$;

-- Nivel exigido para pasar de p_current_prestige a p_current_prestige + 1.
CREATE OR REPLACE FUNCTION public.get_prestige_threshold(p_current_prestige int DEFAULT 0)
RETURNS int LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  n        int := (SELECT COUNT(*) FROM public.beers_new);
  k        int := GREATEST(COALESCE(p_current_prestige,0), 0) + 1;
  x        numeric := n * 205 * 0.95;
  delta    numeric;
  lvl      int;
BEGIN
  IF k <= 6 THEN
    delta := (public.prestige_share(k) - CASE WHEN k = 1 THEN 0 ELSE public.prestige_share(k-1) END) * x;
  ELSE
    delta := (public.prestige_share(6) - public.prestige_share(5)) * x * (k - 5);
  END IF;
  delta := GREATEST(delta, 1);
  lvl := public.level_for_xp(floor(delta)::bigint);
  IF public.xp_for_level(lvl) < delta THEN lvl := lvl + 1; END IF;
  RETURN GREATEST(lvl, 2);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_prestige_threshold(int) TO anon, authenticated;

-- Puertas escaladas para conseguir el Prestigio p_target.
CREATE OR REPLACE FUNCTION public.get_prestige_gates(p_target int)
RETURNS TABLE(metric text, min_required int)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  n   int := (SELECT COUNT(*) FROM public.beers_new);
  k   int := GREATEST(p_target, 1);
  mul int := GREATEST(p_target - 5, 1);
  kk  int := LEAST(k, 6);
BEGIN
  RETURN QUERY VALUES
    ('prestigeUniqueBeers'::text,     LEAST(n, CEIL(n * (ARRAY[0.10,0.25,0.40,0.60,0.80,1.00])[kk]))::int),
    ('prestigeCompleteEntries'::text, LEAST(n, CEIL(n * (ARRAY[0.00,0.00,0.10,0.25,0.50,1.00])[kk]))::int),
    ('prestigeTastings'::text,        (CEIL(n * (ARRAY[0.5,2,6,14,26,40])[kk]) * mul)::int);
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_prestige_gates(int) TO authenticated;

-- Valor actual del usuario para una puerta escalada.
CREATE OR REPLACE FUNCTION public.prestige_gate_value(p_user_id uuid, p_metric text)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT CASE p_metric
    WHEN 'prestigeUniqueBeers' THEN
      (SELECT COUNT(*) FROM public.user_beers WHERE user_id = p_user_id)
    WHEN 'prestigeCompleteEntries' THEN
      (SELECT COUNT(*) FROM public.user_beers ub
        WHERE ub.user_id = p_user_id AND ub."Rating" IS NOT NULL AND ub."Rating" > 0
          AND ub.comment IS NOT NULL AND length(trim(ub.comment)) > 0
          AND ub.user_photo_url IS NOT NULL AND length(trim(ub.user_photo_url)) > 0)
    WHEN 'prestigeTastings' THEN
      (SELECT COUNT(*) FROM public.beer_tastings WHERE user_id = p_user_id)
    ELSE 0 END::int;
$$;
REVOKE ALL ON FUNCTION public.prestige_gate_value(uuid, text) FROM PUBLIC, anon, authenticated;

-- Progreso de misiones: las de diversidad (tabla) + las puertas escaladas.
CREATE OR REPLACE FUNCTION public.get_prestige_mission_progress(p_user_id uuid)
RETURNS TABLE(tier smallint, metric text, min_required integer, current_value integer, met boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_target int;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() != p_user_id THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  SELECT COALESCE(prestige, 0) + 1 INTO v_target FROM public.profiles WHERE id = p_user_id;

  RETURN QUERY
  SELECT pm.tier, pm.metric, pm.min_required,
    public.compute_metric_for_user(p_user_id, pm.metric, '1900-01-01', current_date, 'discovery') AS current_value,
    public.compute_metric_for_user(p_user_id, pm.metric, '1900-01-01', current_date, 'discovery') >= pm.min_required AS met
  FROM public.prestige_missions pm
  WHERE pm.tier = v_target
  UNION ALL
  SELECT LEAST(v_target, 32767)::smallint, g.metric, g.min_required,
    public.prestige_gate_value(p_user_id, g.metric),
    public.prestige_gate_value(p_user_id, g.metric) >= g.min_required
  FROM public.get_prestige_gates(v_target) g
  WHERE g.min_required > 0
  ORDER BY 2;
END;
$$;

-- do_prestige: igual que antes + validación de las puertas escaladas.
CREATE OR REPLACE FUNCTION public.do_prestige()
RETURNS TABLE(new_prestige int, new_baseline bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  me          uuid := auth.uid();
  v_total_xp  bigint;
  v_baseline  bigint;
  v_prestige  int;
  v_level     int;
  v_threshold int;
  v_target    int;
  req         record;
  v_current   int;
  v_chapas    int;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  SELECT
    COALESCE((SELECT SUM("XP")         FROM user_beers        WHERE user_id = me), 0) +
    COALESCE((SELECT SUM(xp_awarded)   FROM user_achievements WHERE user_id = me), 0) +
    COALESCE((SELECT SUM(xp_awarded)   FROM user_badges       WHERE user_id = me), 0)
  INTO v_total_xp;

  SELECT prestige, prestige_xp_baseline INTO v_prestige, v_baseline FROM profiles WHERE id = me;
  v_level     := public.level_for_xp(v_total_xp - COALESCE(v_baseline, 0));
  v_threshold := public.get_prestige_threshold(COALESCE(v_prestige, 0));

  IF v_level < v_threshold THEN
    RAISE EXCEPTION 'Todavía no llegaste al nivel % (estás en nivel %)', v_threshold, v_level;
  END IF;

  v_target := COALESCE(v_prestige, 0) + 1;

  FOR req IN SELECT metric, min_required FROM public.get_prestige_gates(v_target) WHERE min_required > 0 LOOP
    v_current := public.prestige_gate_value(me, req.metric);
    IF v_current < req.min_required THEN
      RAISE EXCEPTION 'Todavía no cumples el requisito de prestigio %: % (tienes %, necesitas %)',
        v_target, req.metric, v_current, req.min_required;
    END IF;
  END LOOP;

  FOR req IN SELECT metric, min_required FROM public.prestige_missions WHERE tier = v_target LOOP
    v_current := public.compute_metric_for_user(me, req.metric, '1900-01-01', current_date, 'discovery');
    IF v_current < req.min_required THEN
      RAISE EXCEPTION 'Todavía no completaste la misión de prestigio %: % (tienes %, necesitas %)',
        v_target, req.metric, v_current, req.min_required;
    END IF;
  END LOOP;

  UPDATE profiles
  SET prestige = prestige + 1,
      prestige_xp_baseline = v_total_xp
  WHERE id = me
  RETURNING prestige, prestige_xp_baseline INTO new_prestige, new_baseline;

  v_chapas := CASE
    WHEN new_prestige <= 1 THEN 300
    WHEN new_prestige = 2 THEN 400
    WHEN new_prestige = 3 THEN 550
    WHEN new_prestige = 4 THEN 750
    ELSE 1000
  END;

  INSERT INTO public.chapas_ledger (user_id, amount, source, reference)
  VALUES (me, v_chapas, 'prestige', 'prestige:' || new_prestige);

  INSERT INTO public.user_cosmetics (user_id, item_slug)
  SELECT me, slug FROM public.cosmetic_items
  WHERE unlock_min_prestige IS NOT NULL AND unlock_min_prestige <= new_prestige AND active
  ON CONFLICT DO NOTHING;

  RETURN NEXT;
END;
$$;
