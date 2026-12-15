BEGIN;

-- ============================================================
-- Borrar una cata repetida (TastingGalleryModal — botón de borrar en
-- cada cata excepto la primera). Hace falta reponer dos cosas que la
-- fila borrada dejaba en user_beers:
--   1) El XP que esa cata había sumado (xp_earned) — hay que restarlo.
--   2) Si la cata borrada era la más reciente, user_beers mostraba sus
--      datos (foto, comentario, puntuación, ubicación...) como "la
--      representativa"; hay que recuperar los de la cata que quede más
--      reciente (o vaciarlos si no queda ninguna).
--
-- Profundidad de trigger (pg_trigger_depth): el guard de
-- compute_user_beers_xp (ver 20260802010000_beer_tastings.sql, punto 4)
-- solo preserva el XP existente cuando pg_trigger_depth() <= 1, es
-- decir, un UPDATE directo del cliente a user_beers. Este trigger AFTER
-- DELETE sobre beer_tastings ya corre dentro del DELETE (depth 1); el
-- UPDATE que lanza desde dentro sube un nivel más (depth 2 al disparar
-- su propio BEFORE UPDATE), así que pg_trigger_depth() <= 1 es falso y
-- el guard lo deja pasar. Es exactamente el mismo mecanismo que ya usa
-- sync_user_beers_from_tasting() en cada INSERT/UPDATE — no es un caso
-- nuevo, es la misma cascada aplicada a DELETE.
--
-- Cascada desde "Eliminar del cuaderno" / borrado de cuenta: beer_tastings
-- tiene FOREIGN KEY (user_id, beer_id) REFERENCES user_beers(...) ON
-- DELETE CASCADE (ver 20260802010000_beer_tastings.sql). Al borrar la
-- fila de user_beers, Postgres borra en cascada sus beer_tastings, lo
-- que dispara este trigger una vez por cada fila — pero el UPDATE de
-- aquí apunta al mismo (user_id, beer_id) que ya se está borrando, así
-- que no encuentra fila y actualiza 0 filas: no es un error, solo
-- trabajo de más sin efecto. No hay hoy ninguna cascada automática
-- desde auth.users hacia user_beers (el borrado de cuenta es manual,
-- vía /eliminar-cuenta), así que este trigger tampoco cambia nada en
-- ese flujo.
-- ============================================================

-- Sin esta policy, un DELETE del cliente contra beer_tastings no borra
-- ninguna fila (RLS activa, solo había policies de insert/select/update)
-- y el trigger de abajo nunca llegaría a dispararse para un borrado real
-- hecho desde la app. También es la barrera real (no solo visual) contra
-- borrar la primera cata: aunque alguien llame a la API directo, la
-- condición "id <> MIN(id) de esa pareja user_id/beer_id" lo bloquea.
DROP POLICY IF EXISTS delete_own_repeat_tastings ON public.beer_tastings;
CREATE POLICY delete_own_repeat_tastings ON public.beer_tastings FOR DELETE USING (
  user_id = auth.uid()
  AND id <> (
    SELECT min(t.id) FROM public.beer_tastings t
    WHERE t.user_id = beer_tastings.user_id AND t.beer_id = beer_tastings.beer_id
  )
);

CREATE OR REPLACE FUNCTION public.restore_user_beers_after_tasting_delete()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  latest public.beer_tastings%ROWTYPE;
BEGIN
  SELECT * INTO latest
  FROM public.beer_tastings
  WHERE user_id = OLD.user_id AND beer_id = OLD.beer_id
  ORDER BY id DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.user_beers SET
      "XP"               = GREATEST("XP" - OLD.xp_earned, 0),
      "Rating"           = latest.rating,
      comment            = COALESCE(latest.comment, ''),
      user_photo_url     = latest.user_photo_url,
      photo_hash         = latest.photo_hash,
      selfie_photo_url   = latest.selfie_photo_url,
      selfie_photo_hash  = latest.selfie_photo_hash,
      location_lat       = latest.location_lat,
      location_lng       = latest.location_lng,
      location_name      = latest.location_name,
      location_public    = latest.location_public,
      price_paid         = latest.price_paid
    WHERE user_id = OLD.user_id AND beer_id = OLD.beer_id;
  ELSE
    -- No queda ninguna cata (se borró la única que había): vacía la
    -- representativa. En la práctica no debería ocurrir porque la
    -- policy de arriba ya bloquea borrar la primera, pero queda
    -- cubierto por si acaso.
    UPDATE public.user_beers SET
      "XP"               = GREATEST("XP" - OLD.xp_earned, 0),
      "Rating"           = NULL,
      comment            = '',
      user_photo_url     = NULL,
      photo_hash         = NULL,
      selfie_photo_url   = NULL,
      selfie_photo_hash  = NULL,
      location_lat       = NULL,
      location_lng       = NULL,
      location_name      = NULL,
      location_public    = NULL,
      price_paid         = NULL
    WHERE user_id = OLD.user_id AND beer_id = OLD.beer_id;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_restore_user_beers_after_tasting_delete ON public.beer_tastings;
CREATE TRIGGER trg_restore_user_beers_after_tasting_delete
  AFTER DELETE ON public.beer_tastings
  FOR EACH ROW EXECUTE FUNCTION public.restore_user_beers_after_tasting_delete();

COMMIT;
