#!/usr/bin/env node
/*
 * Regenera TODO el branding (icono Android adaptativo + legacy, splash,
 * favicons, apple-touch-icon, manifest icons, logo interno de la app y
 * logo del header web) a partir de los PNG fuente en `branding/v2/`.
 *
 * Fuente (puestos por Mario, NO tocar):
 *   branding/v2/logo-app-1024.png          — cuadrado redondeado amarillo,
 *                                             transparente fuera de esquinas.
 *   branding/v2/logo-app-512.png
 *   branding/v2/logo-app-192.png
 *   branding/v2/logo-app-fullbleed-1024.png — cuadrado COMPLETO #FEB606,
 *                                             sin transparencia (para iconos
 *                                             que el sistema recorta).
 *
 * Reejecutable: `node tools/branding/build-icons.js` desde la raíz del repo
 * regenera todo desde cero, sin pasos manuales ni editor de imágenes.
 */

const path = require("path");
const fs = require("fs");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..", "..");
const V2 = path.join(ROOT, "branding", "v2");

const SRC = {
  rounded1024: path.join(V2, "logo-app-1024.png"),
  rounded512: path.join(V2, "logo-app-512.png"),
  rounded192: path.join(V2, "logo-app-192.png"),
  fullbleed1024: path.join(V2, "logo-app-fullbleed-1024.png"),
};

const BRAND_YELLOW = "#FEB606";
const SPLASH_DARK_BG = "#0d0a06"; // mismo color que SplashScreen.backgroundColor en capacitor.config.ts

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------

async function pngMeta(file) {
  return sharp(file).metadata();
}

/** Lienzo transparente size×size con `source` centrado al `scale` (0-1). */
async function composeOnTransparent(source, size, scale) {
  const inner = Math.round(size * scale);
  const resized = await sharp(source)
    .resize(inner, inner, { fit: "contain" })
    .toBuffer();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: resized, gravity: "center" }])
    .png()
    .toBuffer();
}

/** Lienzo size×size de color sólido. */
async function solidColor(size, hex) {
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: hex,
    },
  })
    .png()
    .toBuffer();
}

/** Compone fondo sólido + foreground al `scale`, aplastado a un solo PNG. */
async function flattenIcon(size, scale, { round } = {}) {
  const bg = await solidColor(size, BRAND_YELLOW);
  const inner = Math.round(size * scale);
  const fg = await sharp(SRC.fullbleed1024)
    .resize(inner, inner, { fit: "contain" })
    .toBuffer();
  let img = sharp(bg).composite([{ input: fg, gravity: "center" }]);
  if (round) {
    const mask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${
        size / 2
      }" r="${size / 2}" fill="#fff"/></svg>`
    );
    img = img.composite([{ input: mask, blend: "dest-in" }]);
  }
  return img.png().toBuffer();
}

/** Silueta monocroma (negra sobre transparente) derivada por umbral de
 * luminosidad del trazo negro del logo redondeado — ver informe: las zonas
 * oscuras (contorno del dibujo) quedan opacas, el resto transparente. */
async function monochromeSilhouette(source) {
  const img = sharp(source);
  const { data, info } = await img
    .raw()
    .ensureAlpha()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const out = Buffer.alloc(width * height * 4, 0);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const dark = a > 10 && lum < 70;
    out[i * 4 + 3] = dark ? 255 : 0; // RGB quedan en 0 (negro)
  }
  return sharp(out, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** Construye un .ico moderno embebiendo PNGs (soportado por Windows/navegadores). */
function buildIco(pngBuffers) {
  // ICONDIR (6 bytes) + N * ICONDIRENTRY (16 bytes) + datos PNG concatenados
  const count = pngBuffers.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = icon
  header.writeUInt16LE(count, 4);

  pngBuffers.forEach(({ size, buffer }, i) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
    entry.writeUInt8(0, 2); // palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buffer.length, 8); // data size
    entry.writeUInt32LE(offset, 12); // data offset
    offset += buffer.length;
    header.set(entry, 6 + i * 16);
  });

  return Buffer.concat([header, ...pngBuffers.map((p) => p.buffer)]);
}

// ---------------------------------------------------------------------
// A) Icono Android adaptativo + legacy + monocromo
// ---------------------------------------------------------------------

const DENSITIES = [
  { dir: "mipmap-mdpi", legacy: 48, adaptive: 108 },
  { dir: "mipmap-hdpi", legacy: 72, adaptive: 162 },
  { dir: "mipmap-xhdpi", legacy: 96, adaptive: 216 },
  { dir: "mipmap-xxhdpi", legacy: 144, adaptive: 324 },
  { dir: "mipmap-xxxhdpi", legacy: 192, adaptive: 432 },
];

const FOREGROUND_SCALE = 0.66;

async function buildAndroidIcon() {
  const resDir = path.join(ROOT, "android", "app", "src", "main", "res");

  // Color de fondo del adaptive icon (el XML referencia @mipmap, pero
  // dejamos también el recurso @color coherente por si se usa en el futuro).
  const colorXmlPath = path.join(resDir, "values", "ic_launcher_background.xml");
  fs.writeFileSync(
    colorXmlPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BRAND_YELLOW}</color>\n</resources>\n`
  );

  const monoSource = await monochromeSilhouette(SRC.rounded1024);

  for (const { dir, legacy, adaptive } of DENSITIES) {
    const base = path.join(resDir, dir);

    // Background sólido (mipmap, tamaño = al que ya tenía el fichero)
    const bg = await solidColor(adaptive, BRAND_YELLOW);
    fs.writeFileSync(path.join(base, "ic_launcher_background.png"), bg);

    // Foreground: fullbleed al 66% centrado sobre transparente
    const fg = await composeOnTransparent(SRC.fullbleed1024, adaptive, FOREGROUND_SCALE);
    fs.writeFileSync(path.join(base, "ic_launcher_foreground.png"), fg);

    // Monocromo: silueta al 66% centrada sobre transparente
    const mono = await composeOnTransparent(monoSource, adaptive, FOREGROUND_SCALE);
    fs.writeFileSync(path.join(base, "ic_launcher_monochrome.png"), mono);

    // Legacy mipmaps: todo aplastado a un PNG, tamaño legacy
    const legacyIcon = await flattenIcon(legacy, FOREGROUND_SCALE);
    fs.writeFileSync(path.join(base, "ic_launcher.png"), legacyIcon);

    const legacyRound = await flattenIcon(legacy, FOREGROUND_SCALE, { round: true });
    fs.writeFileSync(path.join(base, "ic_launcher_round.png"), legacyRound);

    console.log(`[android] ${dir}: background/foreground/monochrome ${adaptive}px, legacy ${legacy}px`);
  }
}

// ---------------------------------------------------------------------
// Splash screen
// ---------------------------------------------------------------------

const SPLASH_FILES = [
  "drawable/splash.png",
  "drawable-land-hdpi/splash.png",
  "drawable-land-mdpi/splash.png",
  "drawable-land-xhdpi/splash.png",
  "drawable-land-xxhdpi/splash.png",
  "drawable-land-xxxhdpi/splash.png",
  "drawable-port-hdpi/splash.png",
  "drawable-port-mdpi/splash.png",
  "drawable-port-xhdpi/splash.png",
  "drawable-port-xxhdpi/splash.png",
  "drawable-port-xxxhdpi/splash.png",
];

async function buildSplashVariant(bgHex) {
  const resDir = path.join(ROOT, "android", "app", "src", "main", "res");
  for (const rel of SPLASH_FILES) {
    const file = path.join(resDir, ...rel.split("/"));
    const meta = await pngMeta(file);
    const { width, height } = meta;
    // Logo centrado ocupando ~42% del lado menor del lienzo.
    const logoSize = Math.round(Math.min(width, height) * 0.42);
    const logo = await sharp(SRC.rounded512)
      .resize(logoSize, logoSize, { fit: "contain" })
      .toBuffer();
    const bg = await sharp({
      create: { width, height, channels: 4, background: bgHex },
    })
      .composite([{ input: logo, gravity: "center" }])
      .png()
      .toBuffer();
    fs.writeFileSync(file, bg);
    console.log(`[splash] ${rel}: ${width}x${height} bg=${bgHex}`);
  }
}

// ---------------------------------------------------------------------
// B) Logo interno de la app (NativeShell header)
// ---------------------------------------------------------------------

async function buildInternalAppLogo() {
  const dest = path.join(ROOT, "src", "assets", "logo-192.png");
  fs.copyFileSync(SRC.rounded192, dest);
  console.log(`[app] src/assets/logo-192.png <- ${path.relative(ROOT, SRC.rounded192)}`);
}

// ---------------------------------------------------------------------
// C) Web pública: favicon, apple-touch-icon, manifest, logo del header
// ---------------------------------------------------------------------

async function buildFavicon() {
  const sizes = [16, 24, 32, 48, 64];
  const buffers = [];
  for (const size of sizes) {
    const buffer = await sharp(SRC.fullbleed1024)
      .resize(size, size, { fit: "contain" })
      .png()
      .toBuffer();
    buffers.push({ size, buffer });
  }
  const ico = buildIco(buffers);
  fs.writeFileSync(path.join(ROOT, "public", "favicon.ico"), ico);
  console.log(`[web] public/favicon.ico <- sizes ${sizes.join(",")}`);
}

async function buildAppleTouchIcon() {
  const buffer = await sharp(SRC.fullbleed1024)
    .resize(180, 180, { fit: "contain" })
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(ROOT, "public", "apple-touch-icon.png"), buffer);
  console.log("[web] public/apple-touch-icon.png <- fullbleed 180px");
}

async function buildManifestIcons() {
  const logo192 = await sharp(SRC.rounded192).resize(192, 192, { fit: "contain" }).png().toBuffer();
  const logo512 = await sharp(SRC.rounded512).resize(512, 512, { fit: "contain" }).png().toBuffer();
  fs.writeFileSync(path.join(ROOT, "public", "logo192.png"), logo192);
  fs.writeFileSync(path.join(ROOT, "public", "logo512.png"), logo512);

  // Maskable: fondo sólido + fullbleed al 66% (misma zona segura que Android)
  const maskable512 = await flattenIcon(512, FOREGROUND_SCALE);
  fs.writeFileSync(path.join(ROOT, "public", "logo512-maskable.png"), maskable512);

  const manifestPath = path.join(ROOT, "public", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.icons = [
    { src: "favicon.ico", sizes: "64x64 48x48 32x32 24x24 16x16", type: "image/x-icon" },
    { src: "logo192.png", type: "image/png", sizes: "192x192", purpose: "any" },
    { src: "logo512.png", type: "image/png", sizes: "512x512", purpose: "any" },
    { src: "logo512-maskable.png", type: "image/png", sizes: "512x512", purpose: "maskable" },
  ];
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("[web] public/logo192.png, logo512.png, logo512-maskable.png + manifest.json icons");
}

async function buildWebHeaderLogo() {
  const dest = path.join(ROOT, "src", "web", "landing", "logo-mark.png");
  const meta = await pngMeta(dest);
  const buffer = await sharp(SRC.rounded512)
    .resize(meta.width, meta.height, { fit: "contain" })
    .png()
    .toBuffer();
  fs.writeFileSync(dest, buffer);
  console.log(`[web] src/web/landing/logo-mark.png <- rounded ${meta.width}x${meta.height}`);
}

async function buildHeroLogo() {
  // Logo grande para el hero de la portada (sustituye a la chapa 3D),
  // ver Hero.jsx / landing.css (.landing-hero__logo).
  const dest = path.join(ROOT, "src", "web", "landing", "logo-hero.png");
  const buffer = await sharp(SRC.rounded1024)
    .resize(1024, 1024, { fit: "contain" })
    .png()
    .toBuffer();
  fs.writeFileSync(dest, buffer);
  console.log("[web] src/web/landing/logo-hero.png <- rounded 1024px");
}

// ---------------------------------------------------------------------

async function main() {
  for (const [name, file] of Object.entries(SRC)) {
    if (!fs.existsSync(file)) {
      throw new Error(`Falta el fichero fuente ${name}: ${file}`);
    }
  }

  await buildAndroidIcon();
  await buildSplashVariant(SPLASH_DARK_BG);
  await buildInternalAppLogo();
  await buildFavicon();
  await buildAppleTouchIcon();
  await buildManifestIcons();
  await buildWebHeaderLogo();
  await buildHeroLogo();

  console.log("\nListo. Revisa `git status` y compila con `npm run build`.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
