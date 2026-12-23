import { Link } from "react-router-dom";
import { DOWNLOAD_URL } from "./downloadTarget";
import logoMark from "./logo-mark.png";

// Pie de la portada — sin enlaces a /admin a propósito (oculto, ver
// AdminGate.jsx y robots.txt). Solo lo que es público de verdad.
const LandingFooter = () => (
  <footer className="landing-footer">
    <div className="landing-footer__inner">
      <span className="landing-footer__brand">
        <img src={logoMark} alt="" className="landing-footer__mark" aria-hidden="true" />
        RiBeers
      </span>
      <nav className="landing-footer__links">
        <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
          Instagram
        </a>
        <Link to="/legal">Privacidad y Términos</Link>
        <Link to="/eliminar-cuenta">Eliminar mi cuenta</Link>
      </nav>
      <span className="landing-footer__copy">© {new Date().getFullYear()} RiBeers</span>
    </div>
  </footer>
);

export default LandingFooter;
