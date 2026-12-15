import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Capacitor } from "@capacitor/core";
import { useBeers } from "../hooks/useBeers";
import { useUserBeers } from "../hooks/useUserBeers";
import BeerCard from "../components/BeerCard";
import BeerFilters from "../components/BeerFilters";
import { useUserStats } from "../hooks/useUserStats";
import OriginMapPanel from "../components/OriginMapPanel";
import { useIsMobile } from "../hooks/useIsMobile";
import { useTrendingBeers } from "../hooks/useTrendingBeers";
import ChallengesBellButton from "../components/ChallengesBellButton";
import NativePullToRefresh from "../components/NativePullToRefresh";
import BarcodeScanner from "../components/BarcodeScanner";
import SuggestBeerModal from "../components/SuggestBeerModal";
import Button from "../components/ui/Button";
import { GlobeIcon, ChevronUpIcon, ChevronDownIcon, DeviceCameraIcon } from "@primer/octicons-react";
import { STYLE_KEYWORDS, normalizeStr } from "../utils/styleCategories";
import { toastInfo } from "../utils/toast";
import { logDebug } from "../utils/debugLog";
import { onBeerRegistered } from "../utils/beerEvents";

// ── Modal: código de barras no encontrado ───────────────────────────────────
const BarcodeNotFoundModal = ({ onClose, onSuggest, t }) => {
  const overlayStyle = {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 1000, padding: 16,
  };
  const modalStyle = {
    background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
    padding: 28, width: "100%", maxWidth: 380, textAlign: "center",
  };
  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <p style={{ fontSize: 34, margin: "0 0 10px" }}>🔍</p>
        <p style={{ color: "#f0e4cc", fontWeight: 700, fontSize: 16, margin: "0 0 8px" }}>
          {t("barcode.notFoundTitle")}
        </p>
        <p style={{ color: "#9a7d62", fontSize: 13, margin: "0 0 22px", lineHeight: 1.5 }}>
          {t("barcode.notFoundBody")}
        </p>
        <button onClick={onSuggest} style={{ width: "100%", padding: "11px 0", borderRadius: 8, border: "none", background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: "pointer", marginBottom: 10 }}>
          {t("barcode.suggestBtn")}
        </button>
        <button onClick={onClose} style={{ width: "100%", padding: "10px 0", borderRadius: 8, border: "1px solid #2e2215", background: "none", color: "#9a7d62", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
          {t("barcode.closeBtn")}
        </button>
      </div>
    </div>
  );
};

// Mismo formato que ChallengesBellButton.jsx (ícono chico y redondo) — se
// reutiliza acá para mapa/escaneo en nativo, así los tres quedan
// consistentes en la fila de "cervezas probadas".
const RoundIconButton = ({ onClick, active, title, Icon }) => (
  <button onClick={onClick} title={title} aria-label={title} style={{
    position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
    width: 36, height: 36, borderRadius: "50%", flexShrink: 0,
    border: `1px solid ${active ? "#d4af37" : "rgba(212,175,55,0.25)"}`,
    background: active ? "rgba(212,175,55,0.15)" : "rgba(212,175,55,0.06)",
    color: active ? "#d4af37" : "#9a7d62", cursor: "pointer",
  }}>
    <Icon size={16} />
  </button>
);

const Dashboard = ({ tabsSlot }) => {
  const isNative = Capacitor.isNativePlatform();
  const { t } = useTranslation();
  const { beers, loading, error, refetch: refetchBeers } = useBeers();
  const { userBeers, refetch } = useUserBeers();
  const { stats, refetch: refetchStats } = useUserStats();
  const { trendingIds, rankOf } = useTrendingBeers();
  const isMobile = useIsMobile();

  const [refresh, setRefresh] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [suggestPrefill, setSuggestPrefill] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [focusBeer, setFocusBeer] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [scanNotFound, setScanNotFound] = useState(false);
  const [scanMatchId, setScanMatchId] = useState(null);
  const [search, setSearch] = useState("");
  const [styleFilter, setStyleFilter] = useState(null);
  const [countryFilter, setCountryFilter] = useState(null);
  const [familiaFilter, setFamiliaFilter] = useState(null);
  const [alcoholFilter, setAlcoholFilter] = useState([0, 15]);
  const [trendingFilter, setTrendingFilter] = useState(false);

  useEffect(() => {
    if (refresh) {
      refetch();
      refetchStats();
      setRefresh(false);
    }
  }, [refresh, refetch, refetchStats]);

  // Mismo problema que Bitácora (MiCuaderno.js): esta pantalla queda
  // montada en segundo plano (NativeSwipeTabs la precarga como vecina),
  // así que un registro hecho desde OTRA pestaña (ej. QuickRegisterModal
  // en Taberna/Cuaderno) nunca marcaba la cerveza como "en tu cuaderno"
  // acá sin reiniciar la app. Reutiliza el mismo pipeline de refresh.
  useEffect(() => onBeerRegistered(() => setRefresh(true)), []);

  const handleBarcodeDetected = useCallback((code) => {
    logDebug("Buscando en catálogo... (código=" + code + ", " + beers.length + " cervezas cargadas)");
    setShowScanner(false);
    const match = beers.find((b) => b.codigo_barras === code);
    if (!match) {
      logDebug("Resultado: NO encontrado — mostrando modal de no encontrado");
      setScanNotFound(true);
      return;
    }
    logDebug("Resultado: encontrado — " + match.nombre + " (id=" + match.id + ")");
    // Reset de filtros: si el match está oculto por un filtro activo (ej.
    // una búsqueda de texto previa), igual queremos mostrar su ficha.
    setSearch(""); setStyleFilter(null); setCountryFilter(null);
    setFamiliaFilter(null); setAlcoholFilter([0, 15]); setTrendingFilter(false);
    logDebug("Filtros reseteados, por llamar a setScanMatchId(" + match.id + ")...");
    try {
      setScanMatchId(match.id);
      logDebug("setScanMatchId ejecutado sin errores");
    } catch (setMatchErr) {
      logDebug("setScanMatchId tiró un error: " + setMatchErr.message);
    }
    logDebug("Navegando a ficha de " + match.nombre + ", llamando a toastInfo...");
    try {
      toastInfo(`✓ ${match.nombre}`);
      logDebug("toastInfo completado sin errores");
    } catch (toastErr) {
      logDebug("toastInfo tiró un error: " + toastErr.message);
    }
  }, [beers]);

  const countries = useMemo(() => {
    if (!beers.length) return [];
    const paises = [...new Set(beers.map((b) => b.pais).filter(Boolean))];
    const roots = new Set();
    for (const p of paises) {
      const parent = paises.find((other) => other !== p && p.includes(other));
      roots.add(parent !== undefined ? parent : p.split("(")[0].trim() || p);
    }
    return [...roots].sort();
  }, [beers]);

  const styles = useMemo(
    () =>
      STYLE_KEYWORDS.filter((kw) =>
        beers.some((b) => normalizeStr(b.estilo).includes(normalizeStr(kw)))
      ),
    [beers]
  );

  const familias = useMemo(
    () => [...new Set(beers.map((b) => b.familia).filter(Boolean))].sort(),
    [beers]
  );

  const filteredBeers = useMemo(() => {
    const [minAlc, maxAlc] = alcoholFilter;
    return beers
      .filter((beer) => !search || normalizeStr(beer.nombre).includes(normalizeStr(search)))
      .filter((beer) => !styleFilter || normalizeStr(beer.estilo).includes(normalizeStr(styleFilter)))
      .filter((beer) => !countryFilter || beer.pais?.includes(countryFilter))
      .filter((beer) => !familiaFilter || beer.familia === familiaFilter)
      .filter((beer) => {
        if (minAlc === 0 && maxAlc === 15) return true;
        const alc = Number(beer.alcohol) || 0;
        return alc >= minAlc && alc <= maxAlc;
      })
      .filter((beer) => !trendingFilter || trendingIds.has(beer.id))
      .sort((a, b) => {
        if (!trendingFilter) return 0;
        return rankOf(a.id) - rankOf(b.id);
      });
  }, [beers, search, styleFilter, countryFilter, familiaFilter, alcoholFilter, trendingFilter, trendingIds, rankOf]);

  // Carga por tandas — 252 tarjetas a la vez (cada una con su propio
  // estado/efectos en BeerCard) iba lenta en el móvil. En vez de montar
  // todo el catálogo de una, se renderizan BATCH_SIZE y se van sumando
  // más tandas a medida que un centinela al final de la grilla entra en
  // viewport (IntersectionObserver), sin tocar el CSS grid ni BeerCard.
  const BATCH_SIZE = 40;
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const sentinelRef = useRef(null);

  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
  }, [search, styleFilter, countryFilter, familiaFilter, alcoholFilter, trendingFilter]);

  // Si un escaneo de código de barras encuentra una cerveza más allá de
  // la tanda visible, hay que asegurarse de que su tarjeta esté montada
  // para que autoOpen la abra.
  useEffect(() => {
    if (scanMatchId == null) return;
    const idx = filteredBeers.findIndex((b) => b.id === scanMatchId);
    if (idx >= 0 && idx >= visibleCount) {
      setVisibleCount(Math.ceil((idx + 1) / BATCH_SIZE) * BATCH_SIZE);
    }
  }, [scanMatchId, filteredBeers, visibleCount]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((v) => Math.min(v + BATCH_SIZE, filteredBeers.length));
        }
      },
      { rootMargin: "600px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [filteredBeers.length, visibleCount]);

  if (loading) return <p style={{ color: "#9a7d62" }}>{t("dashboard.loading")}</p>;
  if (error) return <p style={{ color: "#e06c5a" }}>Error: {error}</p>;

  return (
    <NativePullToRefresh onRefresh={() => refetchBeers({ silent: true })}>
    <div>
      {/* En la app nativa el header de NativeShell ya muestra la marca
          "RiBeer's" en todas las pantallas — repetir el título acá es
          redundante y ocupa espacio, así que se omite solo ahí (el título
          de contenido nativo, distinto, vive en LaBarra.js). */}
      {!isNative && <h1 style={{ color: "#f0e4cc" }}>🍺 {t("dashboard.title")}</h1>}

      {/* Map toggle + suggest row — solo web. En nativo el orden pedido es
          otro: filtros primero, el link de sugerir suelto después de los
          filtros, y el mapa/escaneo pasan a ser iconos chicos junto al
          contador de cervezas probadas (ver más abajo). */}
      {!isNative && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
          <button
            onClick={() => setShowMap((o) => !o)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "7px 14px", borderRadius: 8,
              border: `1px solid ${showMap ? "#d4af37" : "#2e2215"}`,
              background: showMap ? "rgba(212,175,55,0.1)" : "#1c1409",
              color: showMap ? "#d4af37" : "#9a7d62",
              fontSize: 13, fontWeight: 600, cursor: "pointer",
              transition: "all 0.15s",
            }}
          >
            <GlobeIcon size={14} /> {t("dashboard.mapBtn")} {showMap ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
          </button>
          <button
            onClick={() => setShowScanner(true)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "7px 14px", borderRadius: 8,
              border: "1px solid #2e2215", background: "#1c1409",
              color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer",
            }}
          >
            <DeviceCameraIcon size={14} /> {t("barcode.scanBtn")}
          </button>
          <button
            onClick={() => setShowSuggest(true)}
            style={{
              background: "none", border: "none", color: "#8b6b2e",
              fontSize: 13, cursor: "pointer", padding: 0,
              textDecoration: "underline", textDecorationColor: "#9a7d62",
            }}
          >
            {t("dashboard.suggestBeer")}
          </button>
        </div>
      )}

      {!isNative && showMap && (
        <OriginMapPanel
          beers={beers}
          focusBeer={focusBeer}
          onFocusConsumed={() => setFocusBeer(null)}
        />
      )}
      {showSuggest && <SuggestBeerModal onClose={() => setShowSuggest(false)} t={t} prefillNombre={suggestPrefill} />}
      {showScanner && (
        <BarcodeScanner onDetected={handleBarcodeDetected} onClose={() => setShowScanner(false)} />
      )}
      {scanNotFound && (
        <BarcodeNotFoundModal
          t={t}
          onClose={() => setScanNotFound(false)}
          onSuggest={() => { setScanNotFound(false); setShowSuggest(true); }}
        />
      )}

      <BeerFilters
        search={search}
        setSearch={setSearch}
        styleFilter={styleFilter}
        setStyleFilter={setStyleFilter}
        countryFilter={countryFilter}
        setCountryFilter={setCountryFilter}
        familiaFilter={familiaFilter}
        setFamiliaFilter={setFamiliaFilter}
        alcoholFilter={alcoholFilter}
        setAlcoholFilter={setAlcoholFilter}
        trendingFilter={trendingFilter}
        setTrendingFilter={setTrendingFilter}
        styles={styles}
        countries={countries}
        familias={familias}
      />

      {/* Solo se recibe en la app nativa (LaBarra.js) — en web tabsSlot es
          undefined y este bloque no renderiza nada, cero cambio visual. */}
      {tabsSlot}

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <p style={{ color: "#9a7d62", fontSize: 13, margin: 0, flex: 1 }}>
          {t("dashboard.collectionProgressShort", { count: stats.beers, total: beers.length })}
        </p>
        {/* En nativo, mapa y escaneo pasan de botones con texto a íconos
            chicos y redondos, mismo formato que el de Retos — quedan los
            tres juntos acá en vez de una fila propia arriba. */}
        {isNative && (
          <>
            <RoundIconButton
              onClick={() => setShowMap((o) => !o)}
              active={showMap}
              title={t("dashboard.mapBtn")}
              Icon={GlobeIcon}
            />
            <RoundIconButton
              onClick={() => setShowScanner(true)}
              title={t("barcode.scanBtn")}
              Icon={DeviceCameraIcon}
            />
          </>
        )}
        <ChallengesBellButton />
      </div>

      {isNative && showMap && (
        <OriginMapPanel
          beers={beers}
          focusBeer={focusBeer}
          onFocusConsumed={() => setFocusBeer(null)}
        />
      )}

      {/* Sin resultados de búsqueda: en vez del link suelto "Sugerirla" que
          vivía en la cabecera (quitado, ver tarea 5), la sugerencia aparece
          acá, pegada al contador (no centrada en la pantalla) para que el
          botón quede visible con el teclado abierto sin tener que bajar. */}
      {search && filteredBeers.length === 0 && (
        <div style={{ padding: "0 0 24px" }}>
          <p style={{ margin: "0 0 12px", fontSize: 14, color: "#9a7d62" }}>
            {t("dashboard.noResults", { query: search })}
          </p>
          <Button
            variant="secondary"
            onClick={() => { setSuggestPrefill(search); setShowSuggest(true); }}
            style={{ borderColor: "#d4af37", color: "#d4af37" }}
          >
            {t("dashboard.suggestBeerBtn")}
          </Button>
        </div>
      )}

      {/* Grilla uniforme — el detalle de BeerCard se abre como overlay
          flotante (ver overlayStyle en BeerCard.js), no empuja el layout,
          así que no hace falta multi-columna acá. */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(auto-fill, minmax(180px, 1fr))",
          gap: "10px",
        }}
      >
        {filteredBeers.slice(0, visibleCount).map((beer) => (
          <BeerCard
            key={beer.id}
            beer={beer}
            myBeerData={userBeers.find((b) => b.beer_id === beer.id)}
            onSaved={() => setRefresh(true)}
            isInMyBeers={!!userBeers.find((b) => b.beer_id === beer.id)}
            inCuaderno={false}
            onVerMapa={beer.origen_lat != null ? () => { setFocusBeer(beer); setShowMap(true); } : null}
            isTrending={trendingIds.has(beer.id)}
            autoOpen={beer.id === scanMatchId}
            onAutoOpened={() => setScanMatchId(null)}
          />
        ))}
      </div>
      {/* Centinela invisible: al entrar en viewport (margen de 600px) suma
          la siguiente tanda. rootMargin grande para que la carga ocurra
          antes de que el usuario vea el hueco al hacer scroll rápido. */}
      {visibleCount < filteredBeers.length && (
        <div ref={sentinelRef} style={{ height: 1 }} aria-hidden="true" />
      )}
    </div>
    </NativePullToRefresh>
  );
};

export default Dashboard;
