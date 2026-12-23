import React from "react";
import { Link } from "react-router-dom";
import "../web/landing/landing.css";
import logoMark from "../web/landing/logo-mark.png";

// Página pública (sin login, fuera de <Layout> — mismo patrón que Legal.js
// y LugarPage.js) para pedir el borrado de cuenta y datos. noindex ya
// cubierto a nivel global (robots.txt + meta en index.html).
//
// K1 (Tanda K): ya existe un borrado self-service dentro de la app
// (Configuración > Cuenta > Borrar mi cuenta, ver DeleteAccountModal.jsx) —
// este texto se actualizó para reflejarlo, conservando el correo como vía
// alternativa para quien no pueda entrar a la app.
const CONTACT_EMAIL = "ribeers.app@gmail.com";

const EliminarCuenta = () => (
  <div className="landing" style={{ minHeight: "100vh" }}>
    <div style={topBarStyle}>
      <Link to="/" style={brandLinkStyle}>
        <img src={logoMark} alt="" style={{ width: 20, height: 20, objectFit: "contain" }} aria-hidden="true" /> RiBeers
      </Link>
    </div>

    <div style={contentStyle}>
      <Link to="/" style={backLinkStyle}>← Volver</Link>

      <p className="feature-section__eyebrow" style={{ marginTop: 32 }}>Tu cuenta, tus datos</p>
      <h1 style={titleStyle}>Eliminar mi cuenta y mis datos</h1>
      <p style={leadStyle}>
        Si quieres dejar RiBeers, puedes pedir que se borren tu cuenta y todo lo asociado a ella.
        Esto es exactamente lo que borramos, cuánto se tarda y cómo pedirlo.
      </p>

      <h2 style={h2Style}>Qué se borra</h2>
      <ul style={listStyle}>
        <li>Tu perfil: nombre de usuario, avatar, biografía y preferencias.</li>
        <li>Tu cuaderno: todas las cervezas registradas, catas, notas y valoraciones.</li>
        <li>Las fotos que hayas subido (de cervezas, copas y tu avatar).</li>
        <li>Tus mensajes de chat y conversaciones privadas.</li>
        <li>Tu actividad social: amigos, solicitudes, reacciones e historias.</li>
        <li>Tus logros, insignias, retos completados y objetos cosméticos (marcos, etiquetas).</li>
      </ul>

      <h2 style={h2Style}>Qué puede quedar (anonimizado)</h2>
      <p style={pStyle}>
        Algunos datos ya agregados o anonimizados — por ejemplo, estadísticas de uso que no te identifican, o
        registros que debamos conservar por obligación legal — pueden mantenerse según lo descrito en nuestra{" "}
        <Link to="/legal" style={inlineLinkStyle}>Política de Privacidad</Link>.
      </p>

      <h2 style={h2Style}>Cuánto se tarda</h2>
      <p style={pStyle}>
        Puedes borrar tu cuenta tú mismo, al instante, desde la app: entra a{" "}
        <strong>Configuración → Cuenta → Borrar mi cuenta</strong>. Si prefieres pedirlo por correo (por ejemplo,
        si ya no puedes entrar a tu cuenta), nuestro objetivo es completarlo en un <strong>plazo máximo de 30 días</strong>{" "}
        desde que confirmamos tu solicitud.
      </p>

      <h2 style={h2Style}>Cómo pedirlo por correo</h2>
      <p style={pStyle}>
        Escríbenos desde el correo asociado a tu cuenta (para poder verificar que eres tú) pidiendo el borrado de
        tu cuenta y tus datos, a:
      </p>
      <a
        href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Eliminar mi cuenta y mis datos")}`}
        style={{ ...emailBoxStyle, textDecoration: "none" }}
      >
        {CONTACT_EMAIL}
      </a>
      <p style={noteStyle}>
        Te confirmaremos la recepción de la solicitud y, cuando el borrado esté hecho, te avisamos a ese mismo
        correo.
      </p>
    </div>
  </div>
);

const topBarStyle = {
  background: "#1c1409",
  borderBottom: "1px solid #2e2215",
  padding: "14px 24px",
};
const brandLinkStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  color: "#e9c868",
  fontFamily: "'Playfair Display', serif",
  fontWeight: 700,
  textDecoration: "none",
  fontSize: 16,
};
const contentStyle = {
  maxWidth: 720,
  margin: "0 auto",
  padding: "0 24px 96px",
};
const backLinkStyle = {
  display: "inline-block",
  marginTop: 24,
  color: "#9a7d62",
  textDecoration: "none",
  fontSize: 14,
};
const titleStyle = {
  fontFamily: "'Playfair Display', serif",
  fontWeight: 700,
  fontSize: "clamp(2rem, 5vw, 2.8rem)",
  color: "#f7ecd2",
  margin: "4px 0 18px",
};
const leadStyle = {
  fontSize: 17,
  lineHeight: 1.6,
  color: "#c8b89a",
  margin: "0 0 36px",
};
const h2Style = {
  fontFamily: "'Playfair Display', serif",
  fontWeight: 700,
  fontSize: 22,
  color: "#e9c868",
  margin: "36px 0 12px",
};
const pStyle = {
  fontSize: 15,
  lineHeight: 1.7,
  color: "#d8cbb0",
  margin: "0 0 12px",
};
const listStyle = {
  fontSize: 15,
  lineHeight: 1.8,
  color: "#d8cbb0",
  paddingLeft: 22,
  margin: "0 0 12px",
};
const noteStyle = {
  fontSize: 13,
  lineHeight: 1.6,
  color: "#9a7d62",
  fontStyle: "italic",
  margin: "12px 0 0",
};
const emailBoxStyle = {
  display: "inline-block",
  fontSize: 15,
  fontWeight: 700,
  color: "#f3d680",
  background: "rgba(212, 175, 55, 0.1)",
  border: "1px solid rgba(212, 175, 55, 0.3)",
  borderRadius: 8,
  padding: "10px 16px",
  margin: "4px 0 16px",
};
const inlineLinkStyle = {
  color: "#f3d680",
};

export default EliminarCuenta;
