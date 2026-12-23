import React, { useEffect, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import {
  PlusCircleIcon, BookIcon, RssIcon, PersonIcon, PlusIcon, GearIcon,
} from "@primer/octicons-react";
import { useTotalUnread } from "../hooks/useTotalUnread";
import { useBackClose } from "../hooks/useBackClose";
import useKeyboardOpen from "../hooks/useKeyboardOpen";
import { consumeBack } from "../utils/backHandlerStack";
import { resolveBack } from "../utils/navigateBack";
import { emitActiveTabTapped } from "../utils/tabTapReset";
import NativeSwipeTabs from "./NativeSwipeTabs";
import QuickRegisterModal from "./QuickRegisterModal";
import SectionHeader from "./ui/SectionHeader";
import logo192Fallback from "../assets/logo-192.png";
import LaBarra from "../pages/LaBarra";
import MiCuaderno from "../pages/MiCuaderno";
import Social from "../pages/Social";
import PerfilHub from "../pages/PerfilHub";

const FAB_CSS = `
  .native-fab { transition: transform 0.15s ease; }
  .native-fab:active { transform: scale(0.92); }

  /* La scrollbar clásica de Android reservaba ~5px de ancho dentro de
     <main>, que NativeSwipeTabs (Embla) mide como parte del ancho
     disponible para el carril — contribuía al desplazamiento de
     Bitácora. Scroll sigue funcionando igual, solo deja de dibujarse. */
  .native-main-scroll { scrollbar-width: none; }
  .native-main-scroll::-webkit-scrollbar { display: none; }
`;

// Envoltorio de navegación exclusivo de la app nativa (Capacitor) — hermano
// de Layout.js, NUNCA usado en web. Barra inferior de 4 secciones fijas;
// todo lo secundario (Tienda, Noticias, Historia, Configuración, Logros,
// Ligas, Retos) vive dentro del menú de "Perfil" (ver PerfilHub.js), no acá.
// Reutiliza las mismas rutas/páginas que ya existen — cero lógica de negocio
// duplicada, solo cambia el "envoltorio" de navegación.
const TABS = [
  { to: "/",         labelKey: "nativeNav.bar",     Icon: PlusCircleIcon, end: true },
  { to: "/cuaderno", labelKey: "nativeNav.logbook", Icon: BookIcon },
  { to: "/feed",      labelKey: "nativeNav.tavern", Icon: RssIcon, badge: "social" },
  { to: "/perfil-app", labelKey: "nativeNav.profile", Icon: PersonIcon },
];
const TAB_PATHS = TABS.map((tb) => tb.to);
// D6 — cabecera fija por sección (antes mostraba siempre la misma marca
// "RiBeers"): título + línea de contexto muted por pestaña, con la acción
// que ya existiera en esa sección (solo Perfil tenía una: Ajustes, antes
// una fila más dentro del menú de PerfilHub.js — se deja también ahí, esto
// solo añade el atajo rápido en la cabecera).
const HEADER_META = {
  "/":           { titleKey: "nativeNav.bar",     subtitleKey: "nativeHeader.barSubtitle" },
  "/cuaderno":   { titleKey: "nativeNav.logbook", subtitleKey: "nativeHeader.logbookSubtitle" },
  "/feed":       { titleKey: "nativeNav.tavern",  subtitleKey: "nativeHeader.tavernSubtitle" },
  "/perfil-app": { titleKey: "nativeNav.profile", subtitleKey: "nativeHeader.profileSubtitle", hasSettings: true },
};
// E4b/L3: mismo SectionHeader, variante con flecha de atrás (onBack) en vez
// del logo, para TODAS las pantallas secundarias (antes solo Ranking y
// Configuración; el resto —Logros, Tienda, Noticias, Historia, Amigos,
// Chat, perfil ajeno, admin— se quedaba con la marca genérica sin forma de
// volver más que el gesto/botón físico de Android). `rootFallback` es la
// pestaña raíz a la que ir si esta pantalla se abrió directo (deep link,
// sin historial propio en este WebView) — ver resolveBack() más abajo.
const SECONDARY_HEADER_META = {
  "/ranking":        { titleKey: "ranking.title",      rootFallback: "/perfil-app" },
  "/configuracion":  { titleKey: "settings.pageTitle",  rootFallback: "/perfil-app" },
  "/logros":         { titleKey: "nav.achievements",    rootFallback: "/perfil-app" },
  "/tienda":         { titleKey: "nav.shop",            rootFallback: "/perfil-app" },
  "/noticias":       { titleKey: "nav.tabNoticias",     rootFallback: "/perfil-app" },
  "/sobre-nosotros": { titleKey: "nav.about",           rootFallback: "/perfil-app" },
  "/admin":          { titleKey: "nav.admin",           rootFallback: "/perfil-app" },
  "/amigos":         { titleKey: "nav.friends",         rootFallback: "/feed" },
  "/chats":          { titleKey: "nav.tabChat",         rootFallback: "/feed" },
};
// Perfil ajeno (/perfil/:userId) — título dinámico (el nombre ya se ve
// grande en la propia tarjeta de abajo, acá basta un título genérico), así
// que no entra en el objeto de arriba (clave exacta por pathname, esto es
// un prefijo con parámetro).
function getSecondaryHeaderMeta(pathname) {
  if (SECONDARY_HEADER_META[pathname]) return SECONDARY_HEADER_META[pathname];
  if (pathname.startsWith("/perfil/")) return { titleKey: "profile.pageTitle", rootFallback: "/feed" };
  return null;
}
// C1: Taberna (Social.js) ya NO anida su propio NativeSwipeTabs
// (Feed/Amigos/Chat ahora cambian solo por toque, no por deslizamiento)
// — ya no hace falta dejarla sin el padding horizontal de esta slide.
const UNPADDED_KEYS = new Set();

// Extraído del .map original para poder intercalar el botón "+" (C4)
// entre Bitácora y Taberna sin tocar la lógica de cada pestaña.
// G1a: decisión de Mario — solo iconos (como Instagram), sin el texto que
// ya repetía el título de la cabecera (SectionHeader, ver arriba). El
// nombre sigue disponible para lectores de pantalla vía aria-label; el
// estado activo se marca con color dorado + un punto pequeño debajo del
// icono en vez del texto en negrita de antes.
const TabLink = ({ tab: { to, labelKey, Icon, end, badge }, location, mainRef, totalUnread, t }) => (
  <NavLink
    to={to}
    end={end}
    replace
    aria-label={t(labelKey)}
    title={t(labelKey)}
    // A6: tocar la pestaña YA activa no navega a ningún sitio nuevo
    // (mismo path) — sin esto no pasaba nada. Sube esa pestaña a su
    // inicio (scroll suave + aviso a la pantalla para que resetee su
    // propia sub-pestaña, ver utils/tabTapReset.js) sin tocar el reset
    // ya existente al CRUZAR de pestaña (location.key, en
    // LaBarra/MiCuaderno).
    onClick={() => {
      if (location.pathname === to) {
        emitActiveTabTapped(to);
        mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
    }}
    style={({ isActive }) => ({
      ...tabBtnStyle,
      color: isActive ? "#d4af37" : "#9a7d62",
    })}
  >
    {({ isActive }) => (
      <>
        <span style={{ position: "relative", display: "flex" }}>
          <Icon size={27} />
          {badge === "social" && totalUnread > 0 && (
            <span style={badgeStyle}>{totalUnread > 99 ? "99+" : totalUnread}</span>
          )}
        </span>
        <span style={{ ...activeDotStyle, opacity: isActive ? 1 : 0 }} />
      </>
    )}
  </NavLink>
);

const NativeShell = ({ children, session, profile }) => {
  const { t } = useTranslation();
  const totalUnread = useTotalUnread();
  const location = useLocation();
  const navigate = useNavigate();
  const [showQuickRegister, setShowQuickRegister] = useState(false);
  const mainRef = useRef(null);
  // La barra inferior tapaba el botón de "Sugerir esta cerveza" cuando el
  // buscador de La Barra ("/") abre el teclado — se oculta solo ahí y solo
  // mientras el teclado esté realmente abierto, para liberar ese espacio.
  const keyboardOpen = useKeyboardOpen();
  // FALLO: dentro de una conversación (/chats/:id — DM o el chat grupal
  // de Taberna, misma ruta/pantalla para ambos vía ChatPage.js) la barra
  // inferior seguía montada DESPUÉS de <main> en este mismo árbol y se
  // pintaba encima del final de ChatPage (que llega a bottom:0 con
  // position:fixed), tapando la fila de escribir — con el teclado abierto
  // ya no quedaba sitio ni para verla. Se oculta todo el tiempo que la
  // conversación esté abierta, no solo con el teclado activo.
  const inConversation = location.pathname.startsWith("/chats/");
  const hideTabBar = (keyboardOpen && location.pathname === "/") || inConversation;

  const isMainTab = TAB_PATHS.includes(location.pathname);
  const secondaryMeta = !isMainTab ? getSecondaryHeaderMeta(location.pathname) : null;

  // Botón Atrás físico de Android — comportamiento estándar de la
  // plataforma, no el que regalaba el WebView por defecto (pop() de
  // history.back() entre lo que fuera que hubiera quedado en la pila):
  //   - En Barra (pestaña raíz): minimiza la app (exitApp, igual que al
  //     tocar Atrás en la pantalla de inicio de cualquier app Android).
  //   - En otra pestaña principal (Bitácora/Taberna/Perfil): vuelve a
  //     Barra, siempre — no "lo que hubiera antes en el historial".
  //   - En una pantalla secundaria (abierta desde el menú de Perfil:
  //     /logros, /configuracion, etc.): back normal, un paso atrás.
  // Registrar este listener le quita a Capacitor el control por defecto
  // del botón físico — a partir de acá 100% de la lógica es nuestra.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const subPromise = CapacitorApp.addListener("backButton", () => {
      // Un modal/overlay abierto (Lightbox, QuickRegisterModal, confirmar
      // borrado, editar una entrada, etc.) siempre se come el back primero
      // — se cierra ESE, no se navega ni se minimiza la app.
      if (consumeBack()) return;
      if (location.pathname === "/") {
        CapacitorApp.exitApp();
      } else if (isMainTab) {
        navigate("/", { replace: true });
      } else {
        navigate(-1);
      }
    });
    return () => { subPromise.then((h) => h.remove()); };
  }, [location.pathname, isMainTab, navigate]);

  // El FAB de Registro Rápido vive en este mismo componente —
  // useBackClose se registra directo con setShowQuickRegister.
  useBackClose(showQuickRegister ? () => setShowQuickRegister(false) : null);

  // Renderiza directo (sin pasar por <Routes>) las 4 secciones principales,
  // para que NativeSwipeTabs pueda montar la vecina hacia donde se arrastra
  // el dedo sin depender del router — mismo patrón que ya usan LaBarra.js y
  // Social.js para sus pestañas internas, ahora un nivel más arriba.
  const renderMainTab = (path) => {
    switch (path) {
      case "/": return <LaBarra />;
      case "/cuaderno": return <MiCuaderno />;
      case "/feed": return <Social defaultTab="feed" />;
      case "/perfil-app": return <PerfilHub session={session} profile={profile} />;
      default: return null;
    }
  };

  return (
    <div style={wrapStyle}>
      <style>{FAB_CSS}</style>

      {isMainTab ? (
        <SectionHeader
          title={t(HEADER_META[location.pathname].titleKey)}
          subtitle={t(HEADER_META[location.pathname].subtitleKey)}
          onTitleClick={() => {
            emitActiveTabTapped(location.pathname);
            mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
          }}
          action={HEADER_META[location.pathname].hasSettings ? {
            Icon: GearIcon,
            label: t("nativeHeader.settingsAction"),
            onClick: () => navigate("/configuracion"),
          } : undefined}
        />
      ) : secondaryMeta ? (
        <SectionHeader
          title={t(secondaryMeta.titleKey)}
          onBack={() => resolveBack(navigate, secondaryMeta.rootFallback)}
        />
      ) : (
        // Chat 1-a-1 (/chats/:id): tiene su propia cabecera completa (avatar
        // + nombre + flecha, ver ChatPage.js) montada DEBAJO de esta — se
        // deja la marca genérica acá, no un segundo título duplicado.
        <header style={headerStyle}>
          <span style={brandWrapStyle}>
            <img src={logo192Fallback} alt="" style={logoStyle} />
            RiBeers
          </span>
        </header>
      )}

      <main ref={mainRef} className="native-main-scroll" style={mainStyle}>
        {/* Swipe real (sigue el dedo en vivo, resuelve con rebote elástico o
            completa el cambio) entre las 4 secciones principales — mismo
            componente que ya probamos a fondo en las pestañas internas de
            LaBarra.js/Social.js. Las pantallas secundarias (abiertas desde
            el menú de Perfil: /logros, /configuracion, etc.) no participan
            del swipe, se siguen sirviendo tal cual desde `children`
            (el árbol de <Routes> de App.js). */}
        {isMainTab ? (
          <NativeSwipeTabs
            tabKey={location.pathname}
            tabOrder={TAB_PATHS}
            onSwipe={(key) => navigate(key, { replace: true })}
            renderTab={renderMainTab}
            unpaddedKeys={UNPADDED_KEYS}
          />
        ) : (
          // padding horizontal reubicado acá (ver comentario de mainStyle)
          // — mismo inset visual de siempre, un nivel por debajo de <main>.
          <div style={secondaryScreenStyle}>{children}</div>
        )}
      </main>

      {showQuickRegister && (
        <QuickRegisterModal onClose={() => setShowQuickRegister(false)} />
      )}

      {!hideTabBar && (
        <nav style={tabBarStyle}>
          {TABS.slice(0, 2).map((tab) => (
            <TabLink key={tab.to} tab={tab} location={location} mainRef={mainRef} totalUnread={totalUnread} t={t} />
          ))}

          {/* C4 — botón "+" central: NO es una pestaña (no entra en
              TAB_PATHS/NATIVE_TAB_ORDER, el deslizamiento entre las 4
              secciones ni se entera de que existe). Reemplaza al FAB
              flotante de antes (mismo QuickRegisterModal, mismo criterio
              de "un solo toque" — un <button> normal ya descarta
              arrastre/pulsación larga, no hace falta nada especial para
              eso). Comprobado: el FAB de Taberna de antes abría ESTE
              MISMO modal (registrar cerveza) — no crea una historia ni
              publica nada, así que no hay ninguna acción distinta que
              conservar ahí. */}
          <button
            className="native-fab"
            onClick={() => setShowQuickRegister(true)}
            aria-label={t("nativeNav.quickRegister")}
            style={centerFabStyle}
          >
            <PlusIcon size={26} />
          </button>

          {TABS.slice(2).map((tab) => (
            <TabLink key={tab.to} tab={tab} location={location} mainRef={mainRef} totalUnread={totalUnread} t={t} />
          ))}
        </nav>
      )}
    </div>
  );
};

const wrapStyle = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  height: "100vh",
  overflow: "hidden",
  background: "#0d0a06",
};
// C4 — círculo dorado que sobresale por encima de la barra inferior,
// centrado entre Bitácora y Taberna. No es una pestaña (no está en
// TAB_PATHS, no afecta a NativeSwipeTabs ni al deslizamiento entre las 4
// secciones) — un <button> normal, un solo toque abre QuickRegisterModal,
// nada de arrastre ni pulsación larga.
const centerFabStyle = {
  width: 56, height: 56, flexShrink: 0, alignSelf: "center",
  marginTop: -28, // la mitad de su propio alto: sobresale centrado respecto al borde superior de la barra
  borderRadius: "50%",
  border: "none",
  background: "#d4af37",
  color: "#0d0a06",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 6px 16px rgba(0,0,0,0.5), 0 2px 6px rgba(212,175,55,0.35)",
  cursor: "pointer",
  zIndex: 5,
};
const headerStyle = {
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  height: 44,
  backgroundImage: "linear-gradient(rgba(13,10,6,0.97), rgba(13,10,6,0.97)), url('/wood.jpg')",
  backgroundSize: "cover",
  backgroundPosition: "center",
  borderBottom: "1px solid #2e2215",
  // Con StatusBar.setOverlaysWebView (NativeApp.jsx) la barra de estado
  // del sistema se superpone al WebView (en targetSdk 35+ Android fuerza
  // esto de todas formas) — sin este padding el reloj/batería tapan el
  // logo. Mismo criterio que paddingBottom en tabBarStyle, para la zona
  // segura de arriba.
  paddingTop: "env(safe-area-inset-top, 0px)",
};
const brandWrapStyle = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontFamily: "'Playfair Display', serif",
  fontSize: 17,
  fontWeight: 700,
  color: "#d4af37",
};
const logoStyle = {
  width: 28,
  height: 28,
  objectFit: "contain",
  flexShrink: 0,
};
const mainStyle = {
  flex: 1,
  overflowY: "auto",
  // Causa real del desplazamiento de Bitácora: embla-carousel mide cada
  // slide con offsetLeft/offsetWidth (NodeRects, no getBoundingClientRect).
  // offsetLeft de un elemento SIEMPRE incluye el padding de su
  // offsetParent (confirmado en el dispositivo: ponerle position:relative
  // a <main> no cambió nada, el offsetLeft del contenedor de Embla seguía
  // siendo 16, el padding horizontal de este <main>). Pero un elemento
  // con `transform` activo se convierte en el offsetParent de SUS hijos
  // — el carril de Embla (NativeSwipeTabs.jsx) le aplica transform para
  // moverse, así que las slides (hijas del carril) miden su offsetLeft
  // relativo AL CARRIL (0 para la primera, sin padding de por medio),
  // mientras el contenedor (el div de Embla, hijo directo de este
  // <main>) arrastraba el padding horizontal de <main> en su propio
  // offsetLeft. Dos orígenes de medida distintos = desfase fijo de 16px.
  // Arreglo: el padding horizontal baja de <main> a dentro de cada slide
  // (ver NativeSwipeTabs.jsx y el wrapper de `children` más abajo) — por
  // debajo del nivel que Embla mide, así container y slides comparten el
  // mismo origen (0). El padding vertical sí puede quedarse acá: el eje
  // de Embla es "x", top/bottom nunca entran en este cálculo.
  padding: "16px 0 20px",
};
const secondaryScreenStyle = { padding: "0 16px" };
const tabBarStyle = {
  display: "flex",
  justifyContent: "space-around",
  alignItems: "stretch",
  flexShrink: 0,
  background: "#1c1409",
  borderTop: "1px solid #2e2215",
  // env(safe-area-inset-bottom) respeta la barra de gestos de Android en
  // pantalla completa (StatusBar.setOverlaysWebView, ver App.js) — sin esto
  // la barra queda pegada debajo de la zona de gestos del sistema.
  paddingBottom: "env(safe-area-inset-bottom, 0px)",
};
const tabBtnStyle = {
  flex: 1,
  minHeight: 48,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 5,
  padding: "10px 4px 8px",
  textDecoration: "none",
};
const activeDotStyle = {
  width: 5, height: 5, borderRadius: "50%", background: "#d4af37",
  transition: "opacity 0.15s ease",
};
const badgeStyle = {
  position: "absolute", top: -4, right: -8,
  background: "#c0392b", color: "#fff", borderRadius: 999,
  minWidth: 15, height: 15, padding: "0 3px",
  fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
  lineHeight: 1, border: "2px solid #1c1409",
};

export default NativeShell;
