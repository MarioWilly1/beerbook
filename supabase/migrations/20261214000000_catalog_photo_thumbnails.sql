-- Columna para la miniatura WebP de la foto de catálogo. beers_new no usa
-- GRANT SELECT por columna (solo políticas RLS de fila completa, ver
-- allow_anon_read / allow_authenticated_read en 20260703000000_initial_schema.sql),
-- así que una columna nueva no necesita un GRANT aparte.
ALTER TABLE public.beers_new
  ADD COLUMN IF NOT EXISTS foto_thumb_url text;

COMMENT ON COLUMN public.beers_new.foto_thumb_url IS
  'Miniatura WebP (400px ancho, calidad ~75) generada por tools/generate-catalog-thumbnails.mjs '
  'y alojada en el bucket "cervezas-thumbs". NULL hasta que el script la rellena; el frontend '
  'hace fallback a foto_url si está vacía. El original en el bucket "Cervezas" nunca se toca.';
