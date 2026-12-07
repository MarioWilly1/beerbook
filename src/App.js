import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { StatusBar } from "@capacitor/status-bar";
import i18n from "./i18n";
import { useAuth } from "./hooks/useAuth";
import { useProfile } from "./hooks/useProfile";
import { supabase } from "./services/supabase";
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
import Onboarding from "./components/Onboarding";
import PublicWebApp from "./web/PublicWebApp";

// App nativa (Capacitor/Android) — sin tocar, tal cual estaba. La web
// pública ya no comparte este árbol (ver PublicWebApp.js): se bifurca antes
// de cualquier hook, al final de este archivo, en el componente `App` real.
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

  // Immersive fullscreen on native (status bar overlays WebView)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    StatusBar.hide().catch(() => {});
    const sub = CapacitorApp.addListener("appStateChange", ({ isActive }) => {
      if (isActive) StatusBar.hide().catch(() => {});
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
          <Route path="/noticias" element={<Social defaultTab="noticias" />} />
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

// Bifurcación real: nativo mantiene toda la app (sesión, catálogo, social,
// gamificación); la web pública es solo un escaparate sin cuentas (ver
// PublicWebApp.js). Capacitor.isNativePlatform() no cambia durante la vida
// de la sesión, así que no hay problema de reglas de hooks al delegar en
// dos componentes distintos en vez de ramificar dentro del mismo.
const App = () => (Capacitor.isNativePlatform() ? <NativeApp /> : <PublicWebApp />);

export default App;
