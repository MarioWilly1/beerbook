import React from "react";
import { useAuth } from "../hooks/useAuth";
import { useProfile } from "../hooks/useProfile";
import LoginPage from "./LoginPage";
import AdminPanel from "./AdminPanel";

// Puerta de entrada de /admin en la web pública — la web ya no tiene cuentas
// de usuario normal (ver CLAUDE.md), pero el panel de administración sigue
// viviendo aquí, oculto (sin enlaces desde la portada, con noindex global) y
// con su propio login. Reutiliza LoginPage/useAuth/useProfile tal cual —
// mismo mecanismo de siempre, sin registro público ni acceso de invitado.
const AdminGate = () => {
  const { session, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading } = useProfile(session);

  if (authLoading || (session && profileLoading)) {
    return (
      <div style={spinnerWrapStyle}>
        🍺
      </div>
    );
  }

  if (!session) {
    return <LoginPage onSwitchToRegister={() => {}} />;
  }

  if (!profile?.is_admin) {
    return (
      <div style={deniedWrapStyle}>
        <p style={{ margin: 0 }}>Acceso restringido.</p>
      </div>
    );
  }

  return <AdminPanel profile={profile} />;
};

const spinnerWrapStyle = {
  display: "flex", height: "100vh", alignItems: "center", justifyContent: "center",
  background: "#1c1410", fontSize: 40,
};
const deniedWrapStyle = {
  display: "flex", height: "100vh", alignItems: "center", justifyContent: "center",
  background: "#1c1410", color: "#9a7d62", fontSize: 14,
};

export default AdminGate;
