import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import i18n from "./i18n";
import { useAuth } from "./hooks/useAuth";
import { useProfile } from "./hooks/useProfile";
import { supabase } from "./services/supabase";
// Import de solo efecto secundario — arranca el fetch del catálogo apenas
// este chunk (exclusivo de nativo) carga, en paralelo con useAuth()/
// useProfile() de abajo, en vez de esperar a que el árbol de auth resuelva
// y recién ahí montar Dashboard (que antes disparaba la misma petición en
// cascada). Ver services/beersPreload.js y el useEffect de SplashScreen
// más abajo, que espera a esta misma promesa antes de ocultar el splash.
import { getPreloadedBeers } from "./services/beersPreload";
import Layout from "./components/Layout";
import LaBarra from "./pages/LaBarra";
import MiCuaderno from "./pages/MiCuaderno";
import Logros from "./pages/Logros";
import Ranking from "./pages/Ranking";
import Social from "./pages/Social";
import SobreNosotros from "./pages/SobreNosotros";
import Configuracion from "./pages/Configuracion";
import ProfilePage from "./pages/ProfilePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AgeVerificationPage from "./pages/AgeVerificationPage";
import ChooseUsernamePage from "./pages/ChooseUsernamePage";
import LugarPage from "./pages/LugarPage";
import Legal from "./pages/Legal";
import NativeShell from "./components/NativeShell";
import PerfilHub from "./pages/PerfilHub";
import ChatPage from "./pages/ChatPage";
import AdminPanel from "./pages/AdminPanel";
import TiendaPage from "./pages/TiendaPage";
import Noticias from "./pages/Noticias";
import Onboarding from "./components/Onboarding";

// App nativa (Capacitor/Android) — sin tocar, tal cual estaba. Vive en su
// propio archivo (antes era parte de App.js) para que React.lazy() la
// separe en un chunk aparte: la web pública (PublicWebApp.js) jamás debe
// descargar Supabase/auth/todas las páginas nativas solo para mostrar el
// escaparate. Ver App.js para la bifurcación.
function NativeApp() {
  const location = useLocation();
  const { session, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, error: profileError, setProfile } = useProfile(session);
  const [showRegister, setShowRegister] = useState(false);
  const [registerEmail, setRegisterEmail] = useState("");

  // Sync language from user profile (cross-device preference)
  useEffect(() => {
    if (profile?.preferred_language) {
      i18n.changeLanguage(profile.preferred_language);
    }
  }, [profile?.preferred_language]);

  // Oculta el splash nativo en cuanto hay algo real que mostrar — antes
  // launchShowDuration (capacitor.config.ts) lo mantenía EXACTAMENTE 2s
  // pase lo que pase, aunque el catálogo ya estuviera listo antes (medido:
  // ~1.7s). Dos casos: sin sesión, la pantalla de login ya está lista de
  // inmediato; con sesión, se espera a getPreloadedBeers() (el mismo fetch
  // que usará Dashboard, ver useBeers.js) para que el catálogo tenga datos
  // reales detrás del splash. Temporizador de seguridad de 3s por si la
  // red falla del todo (sin conexión, Supabase caído) — SplashScreen.hide()
  // es un no-op seguro si ya estaba oculto, así que no hace falta
  // coordinar con la otra rama más que con la bandera `cancelled`.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let cancelled = false;
    const hideOnce = () => {
      if (cancelled) return;
      cancelled = true;
      SplashScreen.hide().catch(() => {});
      // E3: el splash nativo ya lo oculta el script inline de
      // public/index.html en cuanto pinta el primer frame (ver
      // #intro-splash) — esta llamada queda de respaldo, es un no-op
      // seguro si ya estaba oculto. Lo que de verdad controla este punto
      // ahora es la capa de intro en HTML/CSS: se quita aquí, cuando hay
      // algo real que mostrar, respetando su propio mínimo de 900ms.
      window.hideIntroSplash && window.hideIntroSplash();
    };
    const safety = setTimeout(hideOnce, 3000);

    if (authLoading) {
      // todavía resolviendo sesión — ninguna pantalla real lista aún.
    } else if (!session) {
      hideOnce();
    } else if (profile) {
      getPreloadedBeers().then(hideOnce).catch(hideOnce);
    }

    return () => { cancelled = true; clearTimeout(safety); };
  }, [authLoading, session, profile]);

  // Barra de estado visible (ya no inmersiva con .hide(), que en la
  // práctica se veía como un overlay transparente con iconos oscuros
  // invisibles al deslizar desde arriba) con iconos claros para que se
  // lean sobre el fondo oscuro de la app. overlay:true se mantiene porque
  // con targetSdk 35+ Android fuerza edge-to-edge de todas formas — el
  // webview sigue dibujando debajo de la barra de estado la pida o no, y
  // es el padding de env(safe-area-inset-top) en NativeShell.js el que de
  // verdad evita que el contenido quede tapado (setBackgroundColor queda
  // de todos modos para versiones de Android más viejas donde sí aplica).
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const applyStatusBar = () => {
      StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
      StatusBar.setBackgroundColor({ color: "#0d0a06" }).catch(() => {});
      StatusBar.setStyle({ style: Style.Light }).catch(() => {});
      StatusBar.show().catch(() => {});
    };
    applyStatusBar();
    const sub = CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) applyStatusBar();
    });
    return () => { sub.then((h) => h.remove()); };
  }, []);

  // Handle OAuth deep link callback (native only)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handleUrl = async (url) => {
      if (!url || !url.includes("login-callback")) return;
      try {
        // Implicit flow: tokens arrive in the URL fragment (#access_token=...&refresh_token=...)
        const fragment = url.includes("#") ? url.split("#")[1] : "";
        if (fragment) {
          const params = new URLSearchParams(fragment);
          const access_token = params.get("access_token");
          const refresh_token = params.get("refresh_token") || "";
          if (access_token) {
            await supabase.auth.setSession({ access_token, refresh_token });
            return;
          }
        }
        // PKCE flow fallback: code arrives as a query param (?code=...)
        const query = url.includes("?") ? url.split("?")[1].split("#")[0] : "";
        if (query) {
          const params = new URLSearchParams(query);
          const code = params.get("code");
          if (code) await supabase.auth.exchangeCodeForSession(code);
        }
      } catch (e) {
        console.error("OAuth callback error:", e);
      }
    };

    // Cold start: app launched via deep link before listener registered
    CapacitorApp.getLaunchUrl()
      .then(({ url } = {}) => { if (url) handleUrl(url); })
      .catch(() => {});

    let handle;
    CapacitorApp.addListener("appUrlOpen", ({ url }) => handleUrl(url))
      .then((h) => { handle = h; });
    return () => { handle?.remove(); };
  }, []);

  // Rutas públicas — accesibles sin autenticación
  if (location.pathname.startsWith("/lugar/") || location.pathname === "/legal") {
    return (
      <Routes>
        <Route path="/lugar/:id" element={<LugarPage />} />
        <Route path="/legal" element={<Legal />} />
      </Routes>
    );
  }

  // Show a minimal spinner while auth state is being resolved
  if (authLoading || (session && profileLoading)) {
    return (
      <div style={{
        display: "flex",
        height: "100vh",
        alignItems: "center",
        justifyContent: "center",
        background: "#1c1410",
        fontSize: "40px",
      }}>
        🍺
      </div>
    );
  }

  // Not logged in → login or register
  if (!session) {
    if (showRegister) {
      return (
        <RegisterPage
          initialEmail={registerEmail}
          onSwitchToLogin={() => setShowRegister(false)}
          onProfileCreated={setProfile}
        />
      );
    }
    return (
      <LoginPage
        onSwitchToRegister={(email) => {
          setRegisterEmail(email);
          setShowRegister(true);
        }}
      />
    );
  }

  // La carga del perfil falló de forma persistente (red / caché de esquema
  // recién desplegada) y NO es un "0 filas" confirmado — no hay que
  // mandar a un usuario ya registrado a la pantalla de verificación de
  // edad como si fuera nuevo. Se ofrece reintentar en vez de perder la
  // sesión de hecho.
  if (!profile && profileError) {
    return (
      <div style={{
        display: "flex", flexDirection: "column", gap: 16,
        height: "100vh", alignItems: "center", justifyContent: "center",
        background: "#1c1410", color: "#f0e4cc", padding: 24, textAlign: "center",
      }}>
        <span style={{ fontSize: 40 }}>🍺</span>
        <p style={{ margin: 0, maxWidth: 320, color: "#9a7d62" }}>
          No pudimos cargar tu perfil. Puede ser un problema momentáneo de conexión.
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding: "10px 24px", borderRadius: 8, border: "none",
            background: "#d4af37", color: "#0d0a06", fontWeight: 700, fontSize: 14, cursor: "pointer",
          }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  // Logged in but no profile → age verification
  if (!profile) {
    return <AgeVerificationPage session={session} onComplete={setProfile} />;
  }

  // Cuenta existente de antes de que profiles.username existiera (no
  // pasa por acá ningún registro nuevo — RegisterPage/AgeVerificationPage
  // ya piden el apodo al crear el perfil) → gate obligatorio, mismo
  // criterio que el onboarding: bloquea el resto de la app hasta elegir
  // un apodo público único.
  if (!profile.username) {
    return (
      <ChooseUsernamePage
        session={session}
        onComplete={(data) => setProfile((p) => ({ ...p, username: data.username }))}
      />
    );
  }

  // Perfil recién creado (o migrado) que todavía no vio el onboarding →
  // se muestra antes de entrar al Dashboard por primera vez.
  if (!profile.onboarding_visto) {
    return (
      <Onboarding
        userId={session.user.id}
        onFinish={() => setProfile((p) => ({ ...p, onboarding_visto: true }))}
      />
    );
  }

  // Fully authenticated → main app
  return (
    <>
    <Toaster
      position="bottom-right"
      toastOptions={{
        style: {
          background: "#1a1208",
          color: "#f0ead6",
          borderRadius: "10px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.45)",
          fontSize: "13px",
          fontWeight: "500",
          padding: "12px 16px",
          border: "1px solid rgba(212,175,55,0.2)",
          maxWidth: "370px",
        },
      }}
    />
    {Capacitor.isNativePlatform() ? (
      // App nativa (Android): envoltorio de navegación distinto (barra
      // inferior, ver NativeShell.js/PerfilHub.js) — el árbol web de abajo
      // queda intacto, sin tocar ni una línea, tal como pidió Mario. Mismas
      // páginas/hooks de siempre, solo cambia el "envoltorio". Suma dos
      // rutas propias de esta variante: /noticias (antes solo alcanzable
      // como tab interno de La Taberna) y /perfil-app (menú de Perfil).
      <NativeShell session={session} profile={profile}>
        <Routes>
          <Route path="/" element={<LaBarra />} />
          <Route path="/cuaderno" element={<MiCuaderno />} />
          <Route path="/logros" element={<Logros />} />
          <Route path="/ranking" element={<Ranking />} />
          <Route path="/feed" element={<Social defaultTab="feed" />} />
          <Route path="/amigos" element={<Social defaultTab="amigos" />} />
          <Route path="/chats" element={<Social defaultTab="chat" />} />
          {/* FALLO: antes usaba <Social defaultTab="noticias">, que monta
              su propio NativeSwipeTabs interno con tabKey="noticias" —
              clave ausente de NATIVE_TAB_ORDER (Noticias no tiene botón
              propio ahí, ver Social.js), así que el carrusel arrancaba
              siempre en el índice 0 (Feed) y el botón "Noticias" del menú
              de Perfil no llevaba a ningún sitio. Pantalla secundaria
              (fuera de TAB_PATHS, no participa del swipe) — se sirve
              directo, igual que /logros, /ranking, /tienda. */}
          <Route path="/noticias" element={<Noticias />} />
          <Route path="/tienda" element={<TiendaPage />} />
          <Route path="/sobre-nosotros" element={<SobreNosotros />} />
          <Route path="/configuracion" element={<Configuracion onProfileChange={(changes) => setProfile((p) => ({ ...p, ...changes }))} />} />
          <Route path="/perfil/:userId" element={<ProfilePage />} />
          <Route path="/perfil-app" element={<PerfilHub session={session} profile={profile} />} />
          <Route path="/chats/:id" element={<ChatPage />} />
          <Route path="/admin" element={<AdminPanel profile={profile} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </NativeShell>
    ) : (
      <Layout session={session} profile={profile} onAvatarChange={(url) => setProfile((p) => ({ ...p, avatar_url: url }))}>
        <Routes>
          <Route path="/" element={<LaBarra />} />
          <Route path="/cuaderno" element={<MiCuaderno />} />
          <Route path="/logros" element={<Logros />} />
          <Route path="/ranking" element={<Ranking />} />
          <Route path="/feed" element={<Social defaultTab="feed" />} />
          <Route path="/amigos" element={<Social defaultTab="amigos" />} />
          <Route path="/chats" element={<Social defaultTab="chat" />} />
          <Route path="/tienda" element={<TiendaPage />} />
          <Route path="/sobre-nosotros" element={<SobreNosotros />} />
          <Route path="/configuracion" element={<Configuracion onProfileChange={(changes) => setProfile((p) => ({ ...p, ...changes }))} />} />
          <Route path="/perfil/:userId" element={<ProfilePage />} />
          <Route path="/chats/:id" element={<ChatPage />} />
          <Route path="/admin" element={<AdminPanel profile={profile} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    )}
    </>
  );
}

export default NativeApp;
