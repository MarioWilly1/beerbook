// Regenera el QR estático del Hero cuando cambie DOWNLOAD_URL en
// src/web/landing/downloadTarget.js. "qrcode" es devDependency: se usa
// solo aquí, en build-time, nunca se manda al bundle del navegador.
//
//   node tools/generate-qr.mjs
//
import QRCode from "qrcode";
import { writeFileSync, readFileSync } from "fs";

const srcFile = new URL("../src/web/landing/downloadTarget.js", import.meta.url);
const src = readFileSync(srcFile, "utf8");
const url = src.match(/DOWNLOAD_URL = "([^"]+)"/)?.[1];
if (!url) throw new Error("No se encontró DOWNLOAD_URL en downloadTarget.js");

const svg = await QRCode.toString(url, {
  type: "svg",
  margin: 1,
  color: { dark: "#1c1409", light: "#f0e4cc" },
});

const out = `// Generado por tools/generate-qr.mjs a partir de DOWNLOAD_URL
// (${url}) — no editar a mano, regenerar con el script si cambia el destino.
const InstagramQr = () => (
  <div
    className="hero-qr__code"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: ${JSON.stringify(svg)} }}
  />
);

export default InstagramQr;
`;

writeFileSync(new URL("../src/web/landing/InstagramQr.jsx", import.meta.url), out);
console.log("QR generado para", url, "-> src/web/landing/InstagramQr.jsx");
