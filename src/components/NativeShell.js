import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import {
  PlusCircleIcon, BookIcon, RssIcon, PersonIcon, PlusIcon,
} from "@primer/octicons-react";
import { useTotalUnread } from "../hooks/useTotalUnread";
import { useBackClose } from "../hooks/useBackClose";
import useKeyboardOpen from "../hooks/useKeyboardOpen";
import { consumeBack } from "../utils/backHandlerStack";
import NativeSwipeTabs from "./NativeSwipeTabs";
import QuickRegisterModal from "./QuickRegisterModal";
import LaBarra from "../pages/LaBarra";
import MiCuaderno from "../pages/MiCuaderno";
import Social from "../pages/Social";
import PerfilHub from "../pages/PerfilHub";
import logo192 from "../assets/logo-192.png";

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
// "/feed" (Taberna/Social.js) anida su propio NativeSwipeTabs
// (Feed/Amigos/Chat) — no puede recibir el padding horizontal de ESTA
// slide sin romper la medición del carrusel anidado (ver el comentario
// grande en NativeSwipeTabs.jsx). Social.js aplica ese padding por dentro.
const UNPADDED_KEYS = new Set(["/feed"]);
// El FAB de Registro Rápido solo tiene sentido donde "añadir una cerveza
// ahora mismo" es una acción clara: el cuaderno propio y la Taberna
// (Feed/Amigos/Chat, mismo componente Social.js para las 3 — el tab
// interno es estado local, la URL sigue siendo una de estas). En Perfil,
// Historia, Configuración, Logros, Ranking, Tienda, Noticias, el perfil
// de otro usuario, una conversación individual o el panel de admin no
// hay ninguna acción de registro que ofrecer ahí — antes se mostraba en
// todas esas pantallas igual, tapando contenido sin dar ningún atajo útil.
const FAB_VISIBLE_PATHS = new Set(["/cuaderno", "/feed", "/amigos", "/chats"]);

const NativeShell = ({ children, session, profile }) => {
  const { t } = useTranslation();
  const totalUnread = useTotalUnread();
  const location = useLocation();
  const navigate = useNavigate();
  const [showQuickRegister, setShowQuickRegister] = useState(false);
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

      <header style={headerStyle}>
        <span style={brandWrapStyle}>
          <img src={logo192} alt="" style={logoStyle} />
          RiBeer's
        </span>
      </header>

      <main className="native-main-scroll" style={mainStyle}>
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

      {/* FAB v2 — reemplaza el atajo simple a Registrar (v1) por el flujo de
          Registro Rápido: abre la cámara directo, identifica la cerveza por
          código de barras o buscador, y guarda la primera cata en el
          mismo toque (ver QuickRegisterModal.jsx). Se oculta en la propia
          pantalla de Registrar (no tiene sentido un atajo hacia donde ya
          estás) y en cualquier pantalla sin una acción de registro clara
          (ver FAB_VISIBLE_PATHS más arriba). */}
      {FAB_VISIBLE_PATHS.has(location.pathname) && (
        <button
          className="native-fab"
          onClick={() => setShowQuickRegister(true)}
          aria-label={t("nativeNav.quickRegister")}
          style={fabStyle}
        >
          <PlusIcon size={26} />
        </button>
      )}
      {showQuickRegister && (
        <QuickRegisterModal onClose={() => setShowQuickRegister(false)} />
      )}

      {!hideTabBar && (
        <nav style={tabBarStyle}>
          {TABS.map(({ to, labelKey, Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              replace
              style={({ isActive }) => ({
                ...tabBtnStyle,
                color: isActive ? "#d4af37" : "#9a7d62",
              })}
            >
              <span style={{ position: "relative", display: "flex" }}>
                <Icon size={22} />
                {badge === "social" && totalUnread > 0 && (
                  <span style={badgeStyle}>{totalUnread > 99 ? "99+" : totalUnread}</span>
                )}
              </span>
              <span style={tabLabelStyle}>{t(labelKey)}</span>
            </NavLink>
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
const fabStyle = {
  position: "absolute",
  // Justo arriba de la barra inferior (altura aprox. de tabBarStyle) + la
  // zona segura de gestos, con un margen propio.
  bottom: "calc(64px + env(safe-area-inset-bottom, 0px) + 14px)",
  right: 16,
  width: 52,
  height: 52,
  borderRadius: "50%",
  border: "none",
  background: "#d4af37",
  color: "#0d0a06",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 6px 16px rgba(0,0,0,0.5), 0 2px 6px rgba(212,175,55,0.35)",
  cursor: "pointer",
  zIndex: 10,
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
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 4,
  padding: "8px 4px 6px",
  textDecoration: "none",
  fontSize: 10.5,
  fontWeight: 700,
};
const tabLabelStyle = {
  whiteSpace: "nowrap",
};
const badgeStyle = {
  position: "absolute", top: -4, right: -8,
  background: "#c0392b", color: "#fff", borderRadius: 999,
  minWidth: 15, height: 15, padding: "0 3px",
  fontSize: 9, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center",
  lineHeight: 1, border: "2px solid #1c1409",
};

export default NativeShell;
