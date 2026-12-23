import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { useTranslation } from "react-i18next";
import { RssIcon, PeopleIcon, CommentIcon, MegaphoneIcon } from "@primer/octicons-react";
import Feed from "./Feed";
import Amigos from "./Amigos";
import Chats from "./Chats";
import Noticias from "./Noticias";
import { useTotalUnread } from "../hooks/useTotalUnread";
import { onActiveTabTapped } from "../utils/tabTapReset";

// Feed, Amigos, Chat y Noticias fusionados en una sola pantalla con tabs
// internas — reduce la cantidad de links del sidebar (pedido explícito para
// mejorar el layout mobile, ahora extendido a "La Taberna" con 4 pestañas).
// El tab activo es estado local (no cambia la URL): así el link del
// sidebar (siempre a /feed) se mantiene resaltado sin importar qué
// pestaña interna esté abierta. /amigos y /chats se conservan como
// rutas propias solo para no romper links existentes — deciden la
// pestaña inicial. /chats/:id (conversación individual) sigue siendo
// su propia ruta a pantalla completa, no vive dentro del tab.
// C3: al entrar a /perfil/:id (pantalla secundaria) NativeShell desmonta el
// carrusel de pestañas principales, así que Social.js se remonta de cero al
// volver — sin esto, "Volver" desde un perfil perdía la sub-pestaña (Feed/
// Amigos/Chat) y volvía siempre a Feed. Variable de módulo (mismo patrón que
// tabTapReset.js) para recordar la última sub-pestaña entre montajes.
let persistedTab = "feed";

const Social = ({ defaultTab }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const totalUnread = useTotalUnread();
  const [tab, setTabState] = useState(
    location.pathname === "/amigos" ? "amigos"
      : location.pathname === "/chats" ? "chat"
      : persistedTab || defaultTab || "feed"
  );
  const setTab = (next) => { persistedTab = next; setTabState(next); };

  // A6: tocar la pestaña "Taberna" ya activa vuelve a Feed, igual que
  // LaBarra.js/MiCuaderno.js con "Barra"/"Bitácora" — solo cuando ESTA
  // instancia es la de la pestaña principal (/feed), no las de /amigos
  // o /chats (pantallas secundarias, fuera de la barra inferior).
  useEffect(() => onActiveTabTapped((path) => {
    if (path === "/feed") setTab("feed");
  }), []);

  // C1: este wrapper ya recibe el padding horizontal normal de la slide
  // externa (ya no anida su propio NativeSwipeTabs, no hace falta
  // dejarla sin padding — ver NativeShell.js, UNPADDED_KEYS). Título y
  // fila de pestañas sin padding propio, igual que MiCuaderno.js/
  // LaBarra.js.
  return (
    <div style={{ maxWidth: 600, margin: "0 auto" }}>
      {/* D6: el título de contenido ahora vive en la cabecera fija
          (SectionHeader, NativeShell.js) — tocarla hace el mismo reset
          (ver onActiveTabTapped más arriba), ya no hace falta este botón
          duplicado adentro del scroll. */}

      {/* G2: esta fila ya NO se pinta suelta acá — baja como `header` a
          Feed/Amigos/Chat (cada uno la mete DENTRO de su propio
          NativePullToRefresh) para que viaje con el contenido al tirar
          hacia abajo, igual que en Dashboard.js (La Barra). Noticias no
          tiene pull-to-refresh propio, a esa sí se le pinta aparte. */}
      {(() => {
        const tabsRow = (
          <div style={{ display: "flex", gap: 8, marginBottom: 20, boxSizing: "border-box" }}>
            <button
              onClick={() => setTab("feed")}
              style={{ ...tabBtnStyle, ...(tab === "feed" ? tabBtnActive : {}) }}
            >
              <RssIcon size={14} /> {t("nav.feed")}
            </button>
            <button
              onClick={() => setTab("amigos")}
              style={{ ...tabBtnStyle, ...(tab === "amigos" ? tabBtnActive : {}) }}
            >
              <PeopleIcon size={14} /> {t("nav.friends")}
            </button>
            <button
              onClick={() => setTab("chat")}
              style={{ ...tabBtnStyle, ...(tab === "chat" ? tabBtnActive : {}), position: "relative" }}
            >
              <CommentIcon size={14} /> {t("nav.tabChat")}
              {totalUnread > 0 && (
                <span style={unreadBadge}>{totalUnread > 99 ? "99+" : totalUnread}</span>
              )}
            </button>
            {/* En la app nativa, Noticias ya vive en el menú de Perfil
                (PerfilHub.js) — repetirla acá es un duplicado. Sigue completa
                en web: ahí no hay menú de Perfil, esta pestaña es la ÚNICA
                forma de llegar a Noticias, sacarla sería una regresión real. */}
            {!Capacitor.isNativePlatform() && (
              <button
                onClick={() => setTab("noticias")}
                style={{ ...tabBtnStyle, ...(tab === "noticias" ? tabBtnActive : {}) }}
              >
                <MegaphoneIcon size={14} /> {t("nav.tabNoticias")}
              </button>
            )}
          </div>
        );

        // C1: ya NO se desliza entre Feed/Amigos/Chat (antes anidaba su
        // propio NativeSwipeTabs) — decisión de Mario: dentro de Taberna
        // el cambio es solo por toque, igual que Cuaderno/Colección en
        // Bitácora (MiCuaderno.js, mismo patrón de renderizado
        // condicional simple). Un arrastre horizontal en cualquier punto
        // de Taberna ahora va directo a Bitácora o Perfil — ya no hay un
        // carrusel interior que se lo quede primero.
        if (tab === "feed") return <Feed header={tabsRow} />;
        if (tab === "amigos") return <Amigos header={tabsRow} />;
        if (tab === "chat") return <Chats header={tabsRow} />;
        return (
          <>
            {tabsRow}
            <Noticias />
          </>
        );
      })()}
    </div>
  );
};

const tabBtnStyle = {
  display: "flex", alignItems: "center", gap: 6,
  padding: "8px 18px", borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer",
  border: "1px solid #2e2215", background: "#1c1409", color: "#9a7d62",
};
const tabBtnActive = { border: "1px solid #d4af37", background: "rgba(212,175,55,0.12)", color: "#d4af37" };
const unreadBadge = {
  position: "absolute", top: -5, right: -5,
  background: "#c0392b", color: "#fff", borderRadius: 999, minWidth: 16, height: 16,
  fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center",
  padding: "0 3px", lineHeight: 1,
};

export default Social;
