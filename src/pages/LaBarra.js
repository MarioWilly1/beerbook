import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import Dashboard from "./Dashboard";
import NativeSwipeTabs from "../components/NativeSwipeTabs";
import { onActiveTabTapped } from "../utils/tabTapReset";

const TAB_ORDER = ["catalogo", "comunidad"];

// Comunidad todavía no tiene contenido real (ver ComunidadPlaceholder,
// "Próximamente") — se oculta la pestaña y se deja de montar el pager
// interno (Catálogo pasa a ser el único contenido de Barra) hasta que
// haya algo que mostrar ahí. Poner esto en true vuelve exactamente al
// comportamiento de antes, sin tocar nada más.
const COMUNIDAD_ENABLED = false;

// Wrapper con tabs internas — el Catálogo (Dashboard.js) sigue intacto,
// se le suma "Comunidad" como pestaña hermana. Mismo patrón que
// Social.js: no toca el componente envuelto, solo decide cuál mostrar.
//
// En la app nativa las pestañas se muestran DEBAJO del buscador/filtros de
// Dashboard, no arriba — por eso ahí se le pasan como `tabsSlot` en vez de
// renderizarse acá arriba. En web el comportamiento queda exactamente
// igual que siempre (tabs arriba, Dashboard sin el prop).
const LaBarra = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState("catalogo");
  const isNative = Capacitor.isNativePlatform();
  const location = useLocation();

  // NativeSwipeTabs (el pager de las 4 pestañas principales en
  // NativeShell.js) mantiene montada esta pantalla como "vecino precargado"
  // incluso cuando no está visible (ver PRELOAD_DELAY_MS ahí) — así que este
  // estado de `tab` puede seguir vivo en segundo plano. Resultado: al volver
  // a Barra desde otra pestaña, a veces aparecía Comunidad (el montaje
  // sobrevivió) y a veces Catálogo (se había desmontado y vuelto a montar),
  // dependiendo de un timing invisible para el usuario. Decisión de
  // producto: Barra siempre vuelve a Catálogo al reentrar desde otra
  // pestaña — `location.key` cambia en cada navigate() de nivel superior
  // (pestaña principal), nunca al deslizar Catálogo<->Comunidad (eso es
  // estado local, sin tocar el router), así que este efecto solo dispara en
  // los cruces de pestaña principal que nos interesa resetear.
  useEffect(() => {
    setTab("catalogo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // A6: tocar la pestaña "Barra" ya activa (mismo path, no genera un
  // cruce nuevo para el efecto de arriba) también vuelve a Catálogo.
  useEffect(() => onActiveTabTapped((path) => {
    if (path === "/") setTab("catalogo");
  }), []);

  const tabBar = COMUNIDAD_ENABLED ? (
    <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
      <button
        onClick={() => setTab("catalogo")}
        style={{ ...tabBtnStyle, ...(tab === "catalogo" ? tabBtnActive : {}) }}
      >
        {t("nav.tabCatalog")}
      </button>
      <button
        onClick={() => setTab("comunidad")}
        style={{ ...tabBtnStyle, ...(tab === "comunidad" ? tabBtnActive : {}) }}
      >
        {t("nav.tabCommunity")}
      </button>
    </div>
  ) : null;

  if (isNative) {
    return (
      <div>
        {/* D6: el título de contenido ahora vive en la cabecera fija
            (SectionHeader, NativeShell.js) — tocarla hace el mismo reset
            (ver onActiveTabTapped más abajo), ya no hace falta este botón
            duplicado adentro del scroll. */}
        {COMUNIDAD_ENABLED ? (
          <NativeSwipeTabs
            tabKey={tab}
            tabOrder={TAB_ORDER}
            onSwipe={setTab}
            renderTab={(key) =>
              key === "catalogo"
                ? <Dashboard tabsSlot={tabBar} />
                : <>{tabBar}<ComunidadPlaceholder /></>
            }
          />
        ) : (
          <Dashboard tabsSlot={tabBar} />
        )}
      </div>
    );
  }

  return (
    <div>
      {tabBar}
      {!COMUNIDAD_ENABLED || tab === "catalogo" ? <Dashboard /> : <ComunidadPlaceholder />}
    </div>
  );
};

// Placeholder — el contenido real (copas originales subidas por la
// comunidad, aprobadas antes de sumarse a la Colección) queda para más
// adelante, a pedido explícito.
const ComunidadPlaceholder = () => {
  const { t } = useTranslation();
  return (
    <div style={{ textAlign: "center", padding: "60px 20px", background: "#1c1409", border: "1px solid #2e2215", borderRadius: 12 }}>
      <p style={{ fontSize: 40, margin: "0 0 12px" }}>🍻</p>
      <p style={{ margin: "0 0 8px", fontWeight: 700, color: "#f0e4cc" }}>{t("community.comingSoonTitle")}</p>
      <p style={{ margin: "0 auto", maxWidth: 360, fontSize: 13, color: "#9a7d62", lineHeight: 1.5 }}>
        {t("community.comingSoonBody")}
      </p>
    </div>
  );
};

const tabBtnStyle = {
  padding: "8px 18px", borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer",
  border: "1px solid #2e2215", background: "#1c1409", color: "#9a7d62",
};
const tabBtnActive = { border: "1px solid #d4af37", background: "rgba(212,175,55,0.12)", color: "#d4af37" };

export default LaBarra;
