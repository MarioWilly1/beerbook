-- Borrar mi cuenta (RGPD / Google Play). La app primero borra los archivos del usuario en Storage
-- (las politicas *_own_delete lo permiten) y despues llama a esta funcion.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado' USING ERRCODE = '28000';
  END IF;

  -- Tablas sin clave foranea: se borran a mano (catas primero, luego cervezas del usuario).
  DELETE FROM public.feed_reactions   WHERE activity_user_id = uid;
  DELETE FROM public.beer_tastings    WHERE user_id = uid;
  DELETE FROM public.user_beers       WHERE user_id = uid;
  DELETE FROM public.user_achievements WHERE user_id = uid;

  -- Mensajes enviados (NOT NULL, bloquearian el borrado del perfil).
  DELETE FROM public.messages WHERE sender_id = uid;

  -- Referencias administrativas/anonimizables: se desvinculan, el contenido comunitario se conserva sin autor.
  UPDATE public.beer_suggestions  SET reviewed_by = NULL WHERE reviewed_by = uid;
  UPDATE public.glass_suggestions SET reviewed_by = NULL WHERE reviewed_by = uid;
  UPDATE public.entry_flags       SET reviewed_by = NULL WHERE reviewed_by = uid;
  UPDATE public.entry_flags       SET reporter_id = NULL WHERE reporter_id = uid;
  UPDATE public.beers_new         SET sugerida_por_user_id = NULL WHERE sugerida_por_user_id = uid;
  UPDATE public.glasses           SET sugerida_por_user_id = NULL WHERE sugerida_por_user_id = uid;
  UPDATE public.places            SET created_by = NULL WHERE created_by = uid;
  UPDATE public.places            SET claimed_by_business = NULL WHERE claimed_by_business = uid;
  UPDATE public.weekly_challenges SET created_by = NULL WHERE created_by = uid;
  UPDATE public.news              SET created_by = NULL WHERE created_by = uid;

  -- Perfil (el resto de tablas con CASCADE caen solas) y cuenta de acceso.
  DELETE FROM public.profiles WHERE id = uid;
  DELETE FROM auth.users WHERE id = uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
