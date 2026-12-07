import { Routes, Route, Navigate } from "react-router-dom";
import Legal from "../pages/Legal";
import AdminGate from "../pages/AdminGate";
import Landing from "./landing/Landing";

// Web pública — sin cuentas, sin login (ver CLAUDE.md). Todo lo que antes
// vivía detrás de sesión en Layout.js (catálogo, cuaderno, logros, ranking,
// social, tienda, configuración, perfil) se queda solo en la app nativa.
// /admin sigue existiendo pero oculto (sin enlaces, con su propio login —
// ver AdminGate) y noindex ya cubierto a nivel global (robots.txt + meta).
const PublicWebApp = () => (
  <Routes>
    <Route path="/legal" element={<Legal />} />
    <Route path="/admin" element={<AdminGate />} />
    <Route path="/" element={<Landing />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default PublicWebApp;
