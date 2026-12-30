import { matchBeerFromText, HIGH_CONFIDENCE_THRESHOLD } from "./matchBeerFromText";

// Subconjunto sintético representativo del catálogo real (mismo estilo de
// `nombre` que beers_new), con marcas que se repiten en varias variantes
// (Amstel, Estrella Galicia, San Miguel, Mahou, Augustiner) para probar que
// el matcher no confunde variantes de la misma marca entre sí.
const CATALOG = [
  { id: 1,  nombre: "Amstel Original" },
  { id: 2,  nombre: "Amstel Clásica" },
  { id: 3,  nombre: "Amstel Oro" },
  { id: 4,  nombre: "Estrella Galicia" },
  { id: 5,  nombre: "Estrella Galicia 0,0" },
  { id: 6,  nombre: "San Miguel Especial" },
  { id: 7,  nombre: "San Miguel Selecta" },
  { id: 8,  nombre: "Mahou Clásica" },
  { id: 9,  nombre: "Mahou Cinco Estrellas Sin Filtrar" },
  { id: 10, nombre: "Augustiner Dunkel" },
  { id: 11, nombre: "Augustiner Lagerbier Hell" },
  { id: 12, nombre: "Heineken" },
  { id: 13, nombre: "Cruzcampo Especial" },
  { id: 14, nombre: "Corona" },
  { id: 15, nombre: "Modelo Especial" },
];

// Casos con coincidencia clara: debe quedar EN PRIMER PUESTO y con
// confianza alta (se preseleccionaría sola en la UI).
const TOP1_CASES = [
  { ocr: "AMSTEL Cerveza Original Premium", expectedId: 1 },
  { ocr: "AMSTE1 0RIGINAL", expectedId: 1 }, // ruido OCR: 1 por L, 0 por O
  { ocr: "Amstel Clasica cerveza especial", expectedId: 2 },
  { ocr: "ESTRELL A GALICIA cerveza", expectedId: 4 }, // palabra partida por el OCR
  { ocr: "ESTRELLA GALICIA 0,0 SIN ALCOHOL", expectedId: 5 },
  { ocr: "SAN M1GUEL ESPECIAL", expectedId: 6 }, // 1 por I
  { ocr: "San Miguel Selecta cerveza premium", expectedId: 7 },
  { ocr: "MAH0U CLASICA", expectedId: 8 }, // 0 por O
  { ocr: "Mahou Cinco Estrellas Sin Filtrar cerveza", expectedId: 9 },
  { ocr: "AUGUST1NER DUNKEL cerveza alemana", expectedId: 10 }, // 1 por I
];

// Casos con mucho ruido: basta con aparecer entre las 3 sugerencias, no
// necesariamente en primer puesto ni con alta confianza.
const TOP3_ONLY_CASES = [
  { ocr: "Augustiner Lagerbier He11", expectedId: 11 }, // "He11" por "Hell"
];

// Solo ruido genérico, ninguna marca real: no debe preseleccionar nada.
const NOISE_ONLY_CASES = ["cerveza especial premium lager", "sin alcohol 0,0 original"];

describe("matchBeerFromText — coincidencia exacta/alta confianza (top-1)", () => {
  test.each(TOP1_CASES)("OCR: '$ocr' -> id $expectedId en 1er puesto", ({ ocr, expectedId }) => {
    const results = matchBeerFromText(ocr, CATALOG, 3);
    expect(results[0].beer.id).toBe(expectedId);
    expect(results[0].score).toBeGreaterThanOrEqual(HIGH_CONFIDENCE_THRESHOLD);
  });
});

describe("matchBeerFromText — ruido alto, basta con estar en el top-3", () => {
  test.each(TOP3_ONLY_CASES)("OCR: '$ocr' -> id $expectedId en el top-3", ({ ocr, expectedId }) => {
    const results = matchBeerFromText(ocr, CATALOG, 3);
    expect(results.some((r) => r.beer.id === expectedId)).toBe(true);
  });
});

describe("matchBeerFromText — solo ruido genérico, sin falsos positivos", () => {
  test.each(NOISE_ONLY_CASES)("OCR: '%s' -> ninguna sugerencia de alta confianza", (ocr) => {
    const results = matchBeerFromText(ocr, CATALOG, 3);
    expect(results[0].score).toBeLessThan(HIGH_CONFIDENCE_THRESHOLD);
  });
});

test("resumen de aciertos del matcher", () => {
  const allCases = [...TOP1_CASES, ...TOP3_ONLY_CASES];
  const top3Hits = allCases.filter(({ ocr, expectedId }) =>
    matchBeerFromText(ocr, CATALOG, 3).some((r) => r.beer.id === expectedId)
  ).length;
  const top1Hits = TOP1_CASES.filter(
    ({ ocr, expectedId }) => matchBeerFromText(ocr, CATALOG, 3)[0].beer.id === expectedId
  ).length;
  const pctTop3 = Math.round((top3Hits / allCases.length) * 100);
  const pctTop1 = Math.round((top1Hits / TOP1_CASES.length) * 100);
  // eslint-disable-next-line no-console
  console.log(
    `Matcher: ${top3Hits}/${allCases.length} (${pctTop3}%) en el top-3; ` +
    `${top1Hits}/${TOP1_CASES.length} (${pctTop1}%) en 1er puesto con alta confianza.`
  );
  expect(top3Hits).toBe(allCases.length);
});
