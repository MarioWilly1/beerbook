// Genera los paths SVG del mapa mundial a partir de Natural Earth
// (ne_110m_admin_0_countries, dominio público — naturalearthdata.com)
// con una proyección equirrectangular simple (sin librerías de mapas).
import { readFileSync, writeFileSync } from "fs";

const gj = JSON.parse(readFileSync(new URL("./ne_countries.geojson", import.meta.url), "utf8"));

const W = 1000;
const H = 500;
const project = ([lon, lat]) => {
  const x = ((lon + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return `${x.toFixed(1)},${y.toFixed(1)}`;
};

const ringToPath = (ring) => "M" + ring.map(project).join("L") + "Z";

const geometryToPath = (geom) => {
  if (geom.type === "Polygon") {
    return geom.coordinates.map(ringToPath).join(" ");
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.map((poly) => poly.map(ringToPath).join(" ")).join(" ");
  }
  return "";
};

const countries = [];
for (const f of gj.features) {
  const p = f.properties;
  if (p.ADMIN === "Antarctica") continue;
  const d = geometryToPath(f.geometry);
  if (!d) continue;
  countries.push({
    iso: p.ISO_A2 && p.ISO_A2 !== "-99" ? p.ISO_A2 : p.ISO_A2_EH,
    name: p.NAME_ES || p.NAME,
    d,
  });
}

const totalBytes = countries.reduce((sum, c) => sum + c.d.length, 0);
console.log("countries:", countries.length, "path bytes:", totalBytes);

const out = `// Generado desde Natural Earth 110m Admin 0 Countries (dominio público —
// https://www.naturalearthdata.com/). Proyección equirrectangular manual,
// sin librerías de mapas en el cliente. Ver tools/mapdata/build-map.mjs.
export const WORLD_VIEWBOX = "0 0 ${W} ${H}";
export const WORLD_COUNTRIES = ${JSON.stringify(countries)};
`;
writeFileSync(new URL("../../src/web/landing/worldMap.js", import.meta.url), out);
console.log("written to src/web/landing/worldMap.js");
