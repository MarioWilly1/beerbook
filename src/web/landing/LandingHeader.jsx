import logoMark from "./logo-mark.png";

// Cabecera fija arriba de toda la portada, por encima de las 7 secciones.
// El logo (logo-mark.png, generado por tools/branding/build-icons.js desde
// branding/v2/logo-app-512.png) va a 24px de alto.
const LandingHeader = () => (
  <header className="landing-header">
    <a href="#top" className="landing-header__brand">
      <img src={logoMark} alt="" className="landing-header__mark" aria-hidden="true" />
      <span>RiBeers</span>
    </a>
  </header>
);

export default LandingHeader;
