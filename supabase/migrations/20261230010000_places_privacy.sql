-- Privacidad de lugares: no crear lugares (ni guardar coordenadas) desde catas privadas,
-- redondear coordenadas nuevas (~100 m) y quitar permisos de escritura a anon.

CREATE OR REPLACE FUNCTION public.assign_place_id()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_norm text;
  v_pid  uuid;
BEGIN
  IF NEW.location_name IS NOT NULL AND trim(NEW.location_name) <> '' THEN
    v_norm := normalize_place_name(NEW.location_name);
    SELECT id INTO v_pid FROM places WHERE nombre_normalizado = v_norm;
    IF v_pid IS NULL AND COALESCE(NEW.location_public, true) THEN
      INSERT INTO places (nombre, nombre_normalizado, lat, lng)
      VALUES (
        NEW.location_name, v_norm,
        CASE WHEN NEW.location_lat IS NULL THEN NULL ELSE round(NEW.location_lat::numeric, 3)::double precision END,
        CASE WHEN NEW.location_lng IS NULL THEN NULL ELSE round(NEW.location_lng::numeric, 3)::double precision END
      )
      ON CONFLICT (nombre_normalizado) DO NOTHING;
      SELECT id INTO v_pid FROM places WHERE nombre_normalizado = v_norm;
    END IF;
    NEW.place_id := v_pid;
  ELSE
    NEW.place_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_place_id ON public.user_beers;
CREATE TRIGGER trg_assign_place_id
  BEFORE INSERT OR UPDATE OF location_name, location_lat, location_lng, location_public
  ON public.user_beers FOR EACH ROW EXECUTE FUNCTION assign_place_id();

REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.places FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.places FROM authenticated;
GRANT SELECT ON public.places TO anon;
