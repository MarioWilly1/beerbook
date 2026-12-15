BEGIN;

-- ============================================================
-- Cata rápida sin foto (un toque en el contador "+"): pasa a ser
-- opcional pedir foto/comentario en QuickTastingModal. Decisión de
-- producto: una cata sin foto cuenta para el contador de "veces
-- probada", pero NO da XP (ni logros/retos — eso ya se gestiona desde
-- el cliente, sin llamar a checkAndAward* cuando no hay foto). Acá van
-- los dos únicos cambios de servidor que hacen falta para sostener esa
-- regla sin romper nada de lo que ya había.
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. compute_tasting_xp(): la cata REPETIDA (v_prior_count > 0) daba
-- siempre +3 fijo, sin mirar si traía foto. Ahora: +3 solo si trae
-- foto, 0 si no. La rama de la PRIMERA cata (fórmula completa: base +
-- bonus por rating/comentario/foto/combo + bonus de rareza) y la
-- lógica de niveles (en otro lado, calculada sobre el total de XP) NO
-- se tocan.
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.compute_tasting_xp()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  base_xp       int := 10;
  bonus_xp      int := 0;
  has_rating    boolean;
  has_comment   boolean;
  has_photo     boolean;
  beer_rareza   text;
  beer_especial boolean;
  v_prior_count int;
BEGIN
  SELECT count(*) INTO v_prior_count
  FROM public.beer_tastings
  WHERE user_id = NEW.user_id AND beer_id = NEW.beer_id;

  has_photo := NEW.user_photo_url IS NOT NULL AND length(trim(NEW.user_photo_url)) > 0;

  IF v_prior_count = 0 THEN
    has_rating  := NEW.rating IS NOT NULL AND NEW.rating > 0;
    has_comment := NEW.comment IS NOT NULL AND length(trim(NEW.comment)) > 0;

    IF has_rating  THEN base_xp := base_xp + 15; END IF;
    IF has_comment THEN base_xp := base_xp + 20; END IF;
    IF has_photo   THEN base_xp := base_xp + 25; END IF;
    IF has_rating AND has_comment AND has_photo THEN base_xp := base_xp + 10; END IF;

    SELECT rareza, es_edicion_especial INTO beer_rareza, beer_especial
    FROM public.beers_new WHERE id = NEW.beer_id;

    IF beer_especial IS TRUE OR beer_rareza IN ('rara', 'epica', 'legendaria', 'mitica') THEN
      bonus_xp := 20;
    END IF;

    NEW.xp_earned := base_xp + bonus_xp;
  ELSE
    -- Antes: NEW.xp_earned := 3 (fijo, sin mirar foto). Ahora: cata
    -- repetida sin foto no da XP — mantiene el incentivo de subir foto
    -- (decisión explícita de producto).
    NEW.xp_earned := CASE WHEN has_photo THEN 3 ELSE 0 END;
  END IF;

  RETURN NEW;
END;
$$;

-- ────────────────────────────────────────────────────────────
-- 2. sync_user_beers_from_tasting(): mismo bug que ya se arregló para
-- "Rating" (20260810000000) y comment (20260812000000) pero nunca se
-- aplicó a la foto NI a ubicación/precio — cada INSERT pisaba
-- user_photo_url/photo_hash/selfie_photo_url/selfie_photo_hash/
-- location_lat/location_lng/location_name/location_public/price_paid
-- con lo que trajera la cata nueva, aunque fuera NULL. Con la cata
-- rápida sin foto/ubicación ya habilitada, esto habría borrado la foto
-- Y la ubicación/precio representativos de la tarjeta en cuanto alguien
-- tocara "+" una vez. Mismo criterio que Rating/comment: COALESCE(NEW.
-- columna, columna) SOLO en la rama INSERT — la rama UPDATE (edición de
-- la reseña actual desde el formulario completo) queda intacta a
-- propósito, ahí sí tiene que poder borrarse a propósito si el usuario
-- quita la foto o la ubicación.
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sync_user_beers_from_tasting()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.user_beers SET
      "XP"               = "XP" + NEW.xp_earned,
      "Rating"           = COALESCE(NEW.rating, "Rating"),
      comment            = COALESCE(NEW.comment, comment),
      user_photo_url     = COALESCE(NEW.user_photo_url, user_photo_url),
      photo_hash         = COALESCE(NEW.photo_hash, photo_hash),
      selfie_photo_url   = COALESCE(NEW.selfie_photo_url, selfie_photo_url),
      selfie_photo_hash  = COALESCE(NEW.selfie_photo_hash, selfie_photo_hash),
      location_lat       = COALESCE(NEW.location_lat, location_lat),
      location_lng       = COALESCE(NEW.location_lng, location_lng),
      location_name      = COALESCE(NEW.location_name, location_name),
      location_public    = COALESCE(NEW.location_public, location_public),
      price_paid         = COALESCE(NEW.price_paid, price_paid)
    WHERE user_id = NEW.user_id AND beer_id = NEW.beer_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.id = (
      SELECT MAX(id) FROM public.beer_tastings
      WHERE user_id = NEW.user_id AND beer_id = NEW.beer_id
    ) THEN
      UPDATE public.user_beers SET
        "Rating"           = NEW.rating,
        comment            = COALESCE(NEW.comment, ''),
        user_photo_url     = NEW.user_photo_url,
        photo_hash         = NEW.photo_hash,
        selfie_photo_url   = NEW.selfie_photo_url,
        selfie_photo_hash  = NEW.selfie_photo_hash,
        location_lat       = NEW.location_lat,
        location_lng       = NEW.location_lng,
        location_name      = NEW.location_name,
        location_public    = NEW.location_public,
        price_paid         = NEW.price_paid
      WHERE user_id = NEW.user_id AND beer_id = NEW.beer_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
