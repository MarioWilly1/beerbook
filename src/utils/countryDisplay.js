// Maps Spanish country names (as stored in DB) → ISO 3166-1 alpha-2 codes
const ES_NAME_TO_CODE = {
  "argentina":           "AR",
  "españa":              "ES",
  "alemania":            "DE",
  "estados unidos":      "US",
  "usa":                 "US",
  "eeuu":                "US",
  "bélgica":             "BE",
  "belgica":             "BE",
  "francia":             "FR",
  "méxico":              "MX",
  "mexico":              "MX",
  "brasil":              "BR",
  "chile":               "CL",
  "colombia":            "CO",
  "japón":               "JP",
  "japon":               "JP",
  "irlanda":             "IE",
  "reino unido":         "GB",
  "gran bretaña":        "GB",
  "gran bretana":        "GB",
  "república checa":     "CZ",
  "republica checa":     "CZ",
  "chequia":             "CZ",
  "austria":             "AT",
  "australia":           "AU",
  "países bajos":        "NL",
  "paises bajos":        "NL",
  "holanda":             "NL",
  "italia":              "IT",
  "dinamarca":           "DK",
  "suiza":               "CH",
  "noruega":             "NO",
  "suecia":              "SE",
  "perú":                "PE",
  "peru":                "PE",
  "uruguay":             "UY",
  "venezuela":           "VE",
  "ecuador":             "EC",
  "bolivia":             "BO",
  "paraguay":            "PY",
  "canadá":              "CA",
  "canada":              "CA",
  "rusia":               "RU",
  "china":               "CN",
  "india":               "IN",
  "sudáfrica":           "ZA",
  "sudafrica":           "ZA",
  "eslovenia":           "SI",
  "polonia":             "PL",
  "portugal":            "PT",
  "grecia":              "GR",
  "hungría":             "HU",
  "hungria":             "HU",
  "eslovaquia":          "SK",
  "croacia":             "HR",
  "finlandia":           "FI",
  "nueva zelanda":       "NZ",
  "nueva zelandia":      "NZ",
  "corea del sur":       "KR",
  "israel":              "IL",
  "cuba":                "CU",
  "costa rica":          "CR",
  "panamá":              "PA",
  "panama":              "PA",
  "filipinas":           "PH",
  "turquía":             "TR",
  "turquia":             "TR",
  "tailandia":           "TH",
  "taiwán":              "TW",
  "taiwan":              "TW",
  "vietnam":             "VN",
  "luxemburgo":          "LU",
  "rumania":             "RO",
  "rumanía":             "RO",
  "bulgaria":            "BG",
  "estonia":             "EE",
  "letonia":             "LV",
  "lituania":            "LT",
  "ucrania":             "UA",
  "serbia":              "RS",
  "islandia":            "IS",
  "singapur":            "SG",
  "malasia":             "MY",
  "indonesia":           "ID",
  "marruecos":           "MA",
  "nigeria":             "NG",
  "ghana":               "GH",
  "kenya":               "KE",
  "kenia":               "KE",
  "namibia":             "NA",
  "malta":               "MT",
  "chipre":              "CY",
  "escocia":             "GB",
  "gales":               "GB",
};

// Únicos idiomas que la app realmente soporta (ver src/i18n.js resources).
// i18n.language puede traer cualquier otra cosa: i18next-browser-languagedetector
// cae a navigator.language (idioma del navegador/SO) hasta que el perfil del
// usuario termina de cargar y corrige el idioma vía changeLanguage(). Mientras
// tanto, t() ya muestra todo en español gracias a fallbackLng: "es" — pero
// i18n.language en sí puede seguir siendo, por ejemplo, "ar", y pasarlo tal
// cual a Intl.DisplayNames devuelve el nombre del país en árabe. Por eso acá
// se recorta SIEMPRE a uno de los 3 idiomas soportados antes de usarlo.
const SUPPORTED_LOCALES = ["es", "en", "de"];

export function resolveSupportedLocale(locale) {
  const base = (locale || "").slice(0, 2).toLowerCase();
  return SUPPORTED_LOCALES.includes(base) ? base : "es";
}

// Intl.DisplayNames instances keyed by locale (reused across calls)
const _cache = {};

/**
 * Returns the localized display name for a country stored in Spanish.
 * Falls back to the original string if no ISO mapping is found. The
 * display language is always clamped to es/en/de (never the country's
 * own native language), regardless of what i18n.language reports.
 */
export function getCountryName(spanishName, locale) {
  if (!spanishName) return spanishName;

  // "España." / "España. Origen percibido: Alemania" / etc. — el texto
  // libre de beers_new.pais trae de todo detrás del país real (ver
  // extractCountryCandidate). Si no se puede extraer ninguno, se devuelve
  // el texto tal cual llegó (mismo comportamiento de siempre).
  const code = extractCountryCandidate(spanishName);
  if (!code) return spanishName;

  const safeLocale = resolveSupportedLocale(locale);

  try {
    if (!_cache[safeLocale]) {
      _cache[safeLocale] = new Intl.DisplayNames([safeLocale], { type: "region" });
    }
    return _cache[safeLocale].of(code) || spanishName;
  } catch {
    return spanishName;
  }
}

// Busca `candidate` (y, si trae comas, cada parte por separado, de atrás
// para adelante — en "Galicia, España" el país suele ser lo último) en el
// mapa. Devuelve el código ISO o null si no matchea nada.
function lookupCode(candidate) {
  if (!candidate) return null;
  const direct = ES_NAME_TO_CODE[candidate.toLowerCase().trim()];
  if (direct) return direct;
  if (candidate.includes(",")) {
    const parts = candidate.split(",").map((p) => p.toLowerCase().trim());
    for (let i = parts.length - 1; i >= 0; i--) {
      if (ES_NAME_TO_CODE[parts[i]]) return ES_NAME_TO_CODE[parts[i]];
    }
  }
  return null;
}

/**
 * `beers_new.pais` es texto libre y trae de todo: países sueltos
 * ("Alemania"), con punto final ("Alemania."), con región entre
 * paréntesis en cualquier orden ("Alemania (Baviera)" / "Milwaukee,
 * Wisconsin (Estados Unidos)"), con guion largo y ciudad/región detrás
 * ("Bélgica – Opwijk, Brabante Flamenco (Flandes)"), o con una frase
 * entera detrás de un punto ("España. Origen percibido: Alemania.",
 * "España (Málaga, Andalucía). Origen histórico de la marca: ..."). Acá
 * se extrae SIEMPRE el país real (o null si el texto no nombra ninguno
 * reconocible — ej. "Guadalajara (Yunkera de Henares)" o "Madrid" a
 * secas, donde falta el país y no hay nada que adivinar).
 *
 * Confirmado contra los 124 valores distintos que hay hoy en
 * beers_new.pais (ver conversación) — ninguno rompe este orden:
 *   1) solo la primera oración (corta antes del primer ".")
 *   2) si tiene " – ", el país es lo que va ANTES del guion
 *   3) si no, y tiene paréntesis, prueba primero lo de AFUERA y si no
 *      matchea prueba lo de ADENTRO (con sus comas, ver lookupCode)
 *   4) si no, el texto entero
 */
export function extractCountryCandidate(paisRaw) {
  if (!paisRaw) return null;
  const firstClause = paisRaw.split(".")[0].trim();
  if (!firstClause) return null;

  const dashIdx = firstClause.indexOf(" – ");
  if (dashIdx !== -1) {
    return lookupCode(firstClause.slice(0, dashIdx).trim());
  }

  const match = firstClause.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (match) {
    return lookupCode(match[1].trim()) || lookupCode(match[2].trim());
  }

  return lookupCode(firstClause);
}

/**
 * Versión abreviada (código ISO alpha-2, ej. "ES", "DE") para espacios
 * reducidos como la meta de una tarjeta de catálogo. Si no se puede
 * reconocer ningún país en el texto, devuelve "" — mejor omitirlo del
 * todo (la meta se arma filtrando vacíos, ver BeerCard.js/MiCuaderno.js/
 * CollectionCard.js) que mostrar la frase entera sin abreviar, que es lo
 * que rompía el ancho de la tarjeta.
 */
export function getCountryAbbrev(paisRaw) {
  return extractCountryCandidate(paisRaw) || "";
}
