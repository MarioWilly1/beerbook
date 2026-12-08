// Cabecera provisional — chapa pequeña (CSS, sin three.js: aquí no hace
// falta la versión 3D) + el nombre de marca. Fija arriba de toda la
// portada, por encima de las 7 secciones.
const LandingHeader = () => (
  <header className="landing-header">
    <a href="#top" className="landing-header__brand">
      <span className="landing-header__mark" aria-hidden="true" />
      <span>Chapa y Espuma</span>
    </a>
  </header>
);

export default LandingHeader;
