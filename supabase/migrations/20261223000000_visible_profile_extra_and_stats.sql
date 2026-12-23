-- Perfiles ajenos: bio/país/rachas y estadísticas de logros solo visibles si el perfil es
-- propio, público o de un amigo. Añade 2 funciones; NO quita permisos todavía
-- (el REVOKE de columnas va en una migración posterior, cuando el cliente ya use las RPC).

CREATE OR REPLACE FUNCTION public.get_visible_profile_extra(p_user_id uuid)
RETURNS TABLE(bio text, pais_origen text, current_streak integer, longest_streak integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.bio, p.pais_origen, p.current_streak, p.longest_streak
  FROM public.profiles p
  WHERE p.id = p_user_id
    AND auth.uid() IS NOT NULL
    AND (
      auth.uid() = p_user_id
      OR COALESCE(p.perfil_publico, true) IS TRUE
      OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.user_id = auth.uid() AND f.friend_id = p_user_id)
    );
$$;
REVOKE ALL ON FUNCTION public.get_visible_profile_extra(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_visible_profile_extra(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_visible_profile_stats(p_user_id uuid)
RETURNS TABLE(achievements_total bigint, achievement_xp bigint, badge_xp bigint, challenge_xp bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT
    (SELECT COUNT(*) FROM public.user_achievements WHERE user_id = p_user_id)::bigint,
    (SELECT COALESCE(SUM(xp_awarded),0) FROM public.user_achievements WHERE user_id = p_user_id)::bigint,
    (SELECT COALESCE(SUM(xp_awarded),0) FROM public.user_badges WHERE user_id = p_user_id)::bigint,
    (SELECT COALESCE(SUM(xp_awarded),0) FROM public.user_challenge_completions WHERE user_id = p_user_id)::bigint
  WHERE auth.uid() IS NOT NULL
    AND (
      auth.uid() = p_user_id
      OR COALESCE((SELECT perfil_publico FROM public.profiles WHERE id = p_user_id), true) IS TRUE
      OR EXISTS (SELECT 1 FROM public.friendships f WHERE f.user_id = auth.uid() AND f.friend_id = p_user_id)
    );
$$;
REVOKE ALL ON FUNCTION public.get_visible_profile_stats(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_visible_profile_stats(uuid) TO authenticated;
