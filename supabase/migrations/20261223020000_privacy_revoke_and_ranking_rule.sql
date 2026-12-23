-- 1) Cierra la fuga: bio, país y rachas de perfiles ajenos solo se leen con
--    get_visible_profile_extra() (propio / público / amigo). Las funciones de
--    ranking y demás son SECURITY DEFINER, así que no se ven afectadas.
REVOKE SELECT (bio, pais_origen, current_streak, longest_streak) ON public.profiles FROM authenticated, anon;

-- 2) Regla de producto: solo aparece en el ranking global quien tiene el perfil público.
CREATE OR REPLACE FUNCTION public.enforce_private_not_in_ranking()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.perfil_publico IS FALSE THEN
    NEW.aparecer_en_ranking := FALSE;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_private_not_in_ranking ON public.profiles;
CREATE TRIGGER trg_private_not_in_ranking
  BEFORE INSERT OR UPDATE OF perfil_publico, aparecer_en_ranking ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_private_not_in_ranking();

UPDATE public.profiles SET aparecer_en_ranking = FALSE
WHERE perfil_publico IS FALSE AND aparecer_en_ranking IS DISTINCT FROM FALSE;
