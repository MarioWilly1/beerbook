import logoMark from "./logo-mark.png";

// Cabecera fija arriba de toda la portada, por encima de las 7 secciones.
// El logo (logo-transparente.png reducido a 96px, ver logo-mark.png) va a
// 24px de alto, mismo tamaño visual que el círculo CSS provisional que
// reemplaza.
const LandingHeader = () => (
  <header className="landing-header">
    <a href="#top" className="landing-header__brand">
      <img src={logoMark} alt="" className="landing-header__mark" aria-hidden="true" />
      <span>Chapa y Espuma</span>
    </a>
  </header>
);

export default LandingHeader;
