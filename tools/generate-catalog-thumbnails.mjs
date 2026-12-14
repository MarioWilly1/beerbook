// Genera miniaturas WebP (400px de ancho, calidad ~75) de las fotos del
// catálogo (bucket "Cervezas") y las sube a un bucket aparte
// ("cervezas-thumbs"), sin tocar ni sobrescribir ningún original.
//
// Requiere en .env.local (NUNCA se commitea, ver .gitignore):
//   SUPABASE_SERVICE_ROLE_KEY=... (Project Settings → API → service_role,
//   en el panel de Supabase; hace falta porque solo el service role puede
//   crear buckets y escribir fuera de las carpetas {user_id}/ propias)
//
// Uso:
//   node tools/generate-catalog-thumbnails.mjs             -> prueba con 10 cervezas
//   node tools/generate-catalog-thumbnails.mjs --limit=30   -> prueba con 30
//   node tools/generate-catalog-thumbnails.mjs --all        -> todo el catálogo
//   node tools/generate-catalog-thumbnails.mjs --all --update-db
//     -> además de generar y subir, rellena beers_new.foto_thumb_url
//        (requiere haber aplicado antes la migración
//        20261214000000_catalog_photo_thumbnails.sql a mano en Supabase)
//   node tools/generate-catalog-thumbnails.mjs --db-only
//     -> no descarga ni sube nada: solo lista lo que YA hay en
//        "cervezas-thumbs" y rellena beers_new.foto_thumb_url con esas
//        URLs. Pensado para después de un --all sin --update-db, una vez
//        aplicada la migración a mano. Requiere la migración aplicada.

import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

config({ path: new URL("../.env.local", import.meta.url) });

const SUPABASE_URL = "https://lgxtslabmyewqfnbhnly.supabase.co";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_ROLE_KEY) {
  console.error(
    "Falta SUPABASE_SERVICE_ROLE_KEY en .env.local. Cópiala desde " +
      "Supabase → Project Settings → API → service_role (secreta, no la subas a git)."
  );
  process.exit(1);
}

const SOURCE_BUCKET = "Cervezas";
const THUMB_BUCKET = "cervezas-thumbs";
const THUMB_WIDTH = 400;
const THUMB_QUALITY = 75;

const args = process.argv.slice(2);
const all = args.includes("--all");
const updateDb = args.includes("--update-db");
const dbOnly = args.includes("--db-only");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = all ? Infinity : limitArg ? Number(limitArg.split("=")[1]) : 10;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const formatKb = (bytes) => (bytes / 1024).toFixed(1);

async function ensureThumbBucket() {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw error;
  if (buckets.some((b) => b.name === THUMB_BUCKET)) return;
  console.log(`Creando bucket "${THUMB_BUCKET}" (público, solo miniaturas)...`);
  const { error: createErr } = await supabase.storage.createBucket(THUMB_BUCKET, {
    public: true,
    fileSizeLimit: "2MB",
  });
  if (createErr) throw createErr;
}

async function listSourcePhotos() {
  // El bucket "Cervezas" es plano (sin subcarpetas, ver AdminPanel.js),
  // así que un único listado basta.
  const { data, error } = await supabase.storage.from(SOURCE_BUCKET).list("", {
    limit: 1000,
    sortBy: { column: "name", order: "asc" },
  });
  if (error) throw error;
  // descarta entradas de carpeta y el placeholder que Supabase crea en
  // carpetas vacías (".emptyFolderPlaceholder", no es una foto real)
  return data.filter((f) => f.id && f.name !== ".emptyFolderPlaceholder");
}

function thumbPathFor(originalName) {
  // Se añade ".webp" al nombre completo (sin quitar la extensión original)
  // en vez de sustituir la extensión: en "Cervezas" hay pares como
  // "cristal.jpg"/"Cristal.jpg" o "El Aguila.jpeg"/"El Aguila.jpg" que solo
  // difieren en mayúsculas o en la extensión — si se quitara la extensión
  // antes de añadir ".webp", ambos originales generarían la misma
  // miniatura y una sobrescribiría a la otra. Conservando la extensión
  // original el nombre de la miniatura queda único (el storage de
  // Supabase distingue mayúsculas/minúsculas en los nombres de archivo).
  return `${originalName}.webp`;
}

async function processOne(file) {
  const { data: blob, error: dlErr } = await supabase.storage
    .from(SOURCE_BUCKET)
    .download(file.name);
  if (dlErr) throw dlErr;

  const originalBuffer = Buffer.from(await blob.arrayBuffer());
  const thumbBuffer = await sharp(originalBuffer)
    .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer();

  const thumbPath = thumbPathFor(file.name);
  const { error: upErr } = await supabase.storage
    .from(THUMB_BUCKET)
    .upload(thumbPath, thumbBuffer, { contentType: "image/webp", upsert: true });
  if (upErr) throw upErr;

  const { data: pub } = supabase.storage.from(THUMB_BUCKET).getPublicUrl(thumbPath);

  return {
    name: file.name,
    originalBytes: originalBuffer.length,
    thumbBytes: thumbBuffer.length,
    thumbUrl: pub.publicUrl,
  };
}

// beers_new.foto_url guarda la URL pública tal cual la genera Supabase
// Storage, que codifica el nombre de archivo (espacios -> %20, etc.).
// Comparar con LIKE contra el nombre crudo del archivo nunca casa esos
// casos, así que en vez de eso se trae foto_url una vez, se decodifica
// el nombre de archivo de cada fila y se empareja en memoria.
let beerUrlIndexPromise = null;
async function getBeerUrlIndex() {
  if (!beerUrlIndexPromise) {
    beerUrlIndexPromise = (async () => {
      const { data, error } = await supabase.from("beers_new").select("id, foto_url");
      if (error) throw error;
      const index = new Map();
      for (const row of data) {
        if (!row.foto_url) continue;
        const encodedName = row.foto_url.split("/").pop();
        const decodedName = decodeURIComponent(encodedName);
        if (!index.has(decodedName)) index.set(decodedName, []);
        index.get(decodedName).push(row.id);
      }
      return index;
    })();
  }
  return beerUrlIndexPromise;
}

async function maybeUpdateDb(result) {
  if (!updateDb && !dbOnly) return "n/a (--update-db no pasado)";
  const index = await getBeerUrlIndex();
  const ids = index.get(result.name);
  if (!ids?.length) return "sin match en beers_new (revisa manualmente)";

  const { data, error } = await supabase
    .from("beers_new")
    .update({ foto_thumb_url: result.thumbUrl })
    .in("id", ids)
    .select("id");
  if (error) return `error: ${error.message}`;
  return `ok (${data.length} fila/s)`;
}

function originalNameFromThumbPath(thumbName) {
  // Inverso de thumbPathFor: le quita el ".webp" final para recuperar el
  // nombre original tal cual está en "Cervezas" (con su extensión).
  return thumbName.replace(/\.webp$/, "");
}

async function listThumbPhotos() {
  const { data, error } = await supabase.storage.from(THUMB_BUCKET).list("", {
    limit: 1000,
    sortBy: { column: "name", order: "asc" },
  });
  if (error) throw error;
  return data.filter((f) => f.id && f.name !== ".emptyFolderPlaceholder");
}

async function runDbOnly() {
  const thumbs = await listThumbPhotos();
  console.log(
    `Bucket "${THUMB_BUCKET}": ${thumbs.length} miniaturas encontradas. ` +
      `Solo actualizando beers_new.foto_thumb_url, sin tocar Storage.\n`
  );

  const rows = [];
  for (const thumb of thumbs) {
    const originalName = originalNameFromThumbPath(thumb.name);
    const { data: pub } = supabase.storage.from(THUMB_BUCKET).getPublicUrl(thumb.name);
    const dbStatus = await maybeUpdateDb({ name: originalName, thumbUrl: pub.publicUrl });
    rows.push({ name: originalName, dbStatus });
  }

  console.log("archivo".padEnd(34), " bd");
  for (const r of rows) console.log(r.name.padEnd(34), " " + r.dbStatus);

  const okCount = rows.filter((r) => r.dbStatus.startsWith("ok")).length;
  const noMatch = rows.filter((r) => r.dbStatus.startsWith("sin match")).length;
  const errCount = rows.filter((r) => r.dbStatus.startsWith("error")).length;
  console.log(
    `\nTotal: ${rows.length} miniaturas -> ${okCount} actualizadas, ` +
      `${noMatch} sin match en beers_new, ${errCount} con error.`
  );
}

async function main() {
  if (dbOnly) {
    await runDbOnly();
    return;
  }

  await ensureThumbBucket();
  const files = await listSourcePhotos();
  const batch = files.slice(0, limit);

  console.log(
    `Bucket "${SOURCE_BUCKET}": ${files.length} fotos encontradas. Procesando ${batch.length}.\n`
  );

  const rows = [];
  for (const file of batch) {
    try {
      const result = await processOne(file);
      const dbStatus = await maybeUpdateDb(result);
      rows.push({ ...result, dbStatus, ok: true });
    } catch (err) {
      rows.push({ name: file.name, ok: false, error: err.message });
    }
  }

  const ok = rows.filter((r) => r.ok);
  const failed = rows.filter((r) => !r.ok);

  console.log("archivo".padEnd(34), "original".padStart(10), "miniatura".padStart(10), "ahorro".padStart(8), "  bd");
  for (const r of ok) {
    const saved = 100 - (r.thumbBytes / r.originalBytes) * 100;
    console.log(
      r.name.padEnd(34),
      `${formatKb(r.originalBytes)}KB`.padStart(10),
      `${formatKb(r.thumbBytes)}KB`.padStart(10),
      `${saved.toFixed(0)}%`.padStart(8),
      "  " + r.dbStatus
    );
  }
  if (failed.length) {
    console.log("\nFallos:");
    for (const r of failed) console.log(` - ${r.name}: ${r.error}`);
  }

  if (ok.length) {
    const totalOriginal = ok.reduce((s, r) => s + r.originalBytes, 0);
    const totalThumb = ok.reduce((s, r) => s + r.thumbBytes, 0);
    console.log(
      `\nTotal: ${formatKb(totalOriginal)}KB -> ${formatKb(totalThumb)}KB ` +
        `(${(100 - (totalThumb / totalOriginal) * 100).toFixed(0)}% menos) en ${ok.length} fotos.`
    );
  }
  console.log(
    "\nLos originales en el bucket \"Cervezas\" no se han tocado; las miniaturas " +
      `viven solo en "${THUMB_BUCKET}".`
  );
}

main().catch((err) => {
  console.error("Error fatal:", err);
  process.exit(1);
});
