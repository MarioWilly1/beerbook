// Matcher del texto leído por OCR (ML Kit Text Recognition, offline) contra
// el catálogo ya cargado en la app (277 cervezas). Nada de esto sale del
// dispositivo: el texto llega ya reconocido localmente, esto solo compara
// cadenas en memoria.
//
// Estrategia: normaliza (minúsculas, sin acentos/signos), separa el texto
// del OCR en "tokens" y además genera tokens concatenados de palabras
// adyacentes (para aguantar que el OCR parta una palabra en dos, ej.
// "ESTRELL A" -> también se prueba "estrella"). Para cada palabra del
// nombre del catálogo busca el mejor token candidato por similitud de
// edición (Levenshtein), así aguanta errores de OCR letra-por-letra (ej.
// "AMSTE1" por "amstel"). Las palabras genéricas (STOPWORDS) pesan menos
// para no inflar falsos positivos entre cervezas de la misma familia
// ("Estrella Galicia" vs "Estrella Galicia 0,0").

const STOPWORDS = new Set([
  "cerveza", "cervezas", "beer", "bier", "biere", "lager", "pilsen", "pilsner",
  "premium", "especial", "especiales", "original", "clasica", "clasico",
  "extra", "export", "gold", "superior", "reserva", "tradicional",
  "0,0", "00", "sin", "alcohol", "de", "del", "la", "el", "los", "las",
]);

function normalize(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(normalized) {
  // Los tokens puramente numéricos se conservan aunque tengan 1 solo
  // carácter (ej. el "0" de "0,0" en "Estrella Galicia 0,0") — si no, dos
  // variantes de la misma marca que solo difieren en ese sufijo quedarían
  // indistinguibles entre sí.
  return normalized.split(" ").filter((w) => w.length >= 2 || /^[0-9]+$/.test(w));
}

// Levenshtein clásico, O(n*m) — las palabras de una etiqueta de cerveza son
// cortas (pocas letras), no hace falta optimizar más.
function levenshtein(a, b) {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,      // borrado
        curr[j - 1] + 1,  // inserción
        prev[j - 1] + cost // sustitución
      );
    }
    [prev, curr] = [curr, prev];
  }
  return prev[lb];
}

function similarity(a, b) {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

// Candidatos del OCR: tokens sueltos + concatenaciones de 2 y 3 tokens
// adyacentes, para aguantar palabras partidas por el OCR.
function buildCandidates(tokens) {
  const out = new Set(tokens);
  for (let i = 0; i < tokens.length - 1; i++) {
    out.add(tokens[i] + tokens[i + 1]);
    if (i < tokens.length - 2) out.add(tokens[i] + tokens[i + 1] + tokens[i + 2]);
  }
  return [...out];
}

function bestCandidateSimilarity(word, candidates) {
  let best = 0;
  for (const c of candidates) {
    // Si la palabra es corta (≤3), exige igualdad para no matchear con
    // cualquier ruido corto (ej. "de", "la").
    if (word.length <= 3) {
      if (c === word) return 1;
      continue;
    }
    const sim = similarity(word, c);
    if (sim > best) best = sim;
  }
  return best;
}

// Puntúa un nombre de cerveza (ya normalizado+tokenizado) contra los
// candidatos del OCR. Devuelve 0-100.
function scoreBeerName(beerWords, candidates) {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const word of beerWords) {
    const weight = STOPWORDS.has(word) ? 0.25 : 1;
    const sim = bestCandidateSimilarity(word, candidates);
    weightedSum += sim * weight;
    totalWeight += weight;
  }
  if (totalWeight === 0) return 0;
  return Math.round((weightedSum / totalWeight) * 100);
}

/**
 * @param {string} ocrText Texto crudo reconocido por el OCR en la foto.
 * @param {Array<{id:number, nombre:string}>} beers Catálogo ya cargado.
 * @param {number} topN Cuántas mejores coincidencias devolver (3 por defecto).
 * @returns {Array<{beer: object, score: number}>} Ordenado de mayor a menor score.
 */
export function matchBeerFromText(ocrText, beers, topN = 3) {
  const normalizedOcr = normalize(ocrText);
  if (!normalizedOcr || !beers?.length) return [];

  const ocrTokens = tokenize(normalizedOcr);
  if (ocrTokens.length === 0) return [];
  const candidates = buildCandidates(ocrTokens);

  const scored = beers.map((beer) => {
    const beerWords = tokenize(normalize(beer.nombre));
    const score = scoreBeerName(beerWords, candidates);
    return { beer, score, _wordCount: beerWords.length };
  });

  // Empate (mismo score): dos nombres donde uno es subcadena exacta del
  // otro (ej. "Estrella Galicia" vs "Estrella Galicia 0,0") puntúan igual
  // porque el más corto no pierde nada por las palabras que no tiene — se
  // prefiere el nombre más largo/específico, que además "explica" más del
  // texto leído por el OCR.
  scored.sort((a, b) => b.score - a.score || b._wordCount - a._wordCount);
  return scored.slice(0, topN).map(({ beer, score }) => ({ beer, score }));
}

// Umbral a partir del cual se preselecciona automáticamente la mejor
// coincidencia ("¿Es esta?") en vez de mostrar solo las 3 sugerencias.
export const HIGH_CONFIDENCE_THRESHOLD = 72;

export { normalize as normalizeBeerText };
