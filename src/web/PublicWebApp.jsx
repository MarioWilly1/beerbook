import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Legal from "../pages/Legal";
import EliminarCuenta from "../pages/EliminarCuenta";
import Landing from "./landing/Landing";

// /admin usa Supabase/auth/AdminPanel — pesado y casi nunca visitado desde
// la web pública (sin enlaces, noindex). Perezoso para que la portada no
// pague ese peso en la primera pantalla.
const AdminGate = lazy(() => import("../pages/AdminGate"));

// Web pública — sin cuentas, sin login (ver CLAUDE.md). Todo lo que antes
// vivía detrás de sesión en Layout.js (catálogo, cuaderno, logros, ranking,
// social, tienda, configuración, perfil) se queda solo en la app nativa.
// /admin sigue existiendo pero oculto (sin enlaces, con su propio login —
// ver AdminGate) y noindex ya cubierto a nivel global (robots.txt + meta).
const PublicWebApp = () => (
  <Routes>
    <Route path="/legal" element={<Legal />} />
    <Route path="/eliminar-cuenta" element={<EliminarCuenta />} />
    <Route
      path="/admin"
      element={(
        <Suspense fallback={null}>
          <AdminGate />
        </Suspense>
      )}
    />
    <Route path="/" element={<Landing />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default PublicWebApp;
