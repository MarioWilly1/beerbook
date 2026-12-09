import InstagramQr from "./InstagramQr";
import { DOWNLOAD_URL, QR_CAPTION, NOTE_BELOW_QR } from "./downloadTarget";

// Bloque QR del Hero — autocontenido para que cambiar de destino sea
// tocar solo downloadTarget.js + regenerar el QR (ver tools/generate-qr.mjs).
const HeroQr = ({ className = "" }) => (
  <div className={`hero-qr ${className}`.trim()} data-reveal>
    <a
      href={DOWNLOAD_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="hero-qr__link"
      aria-label={QR_CAPTION}
    >
      <InstagramQr />
    </a>
    <div className="hero-qr__text">
      <p className="hero-qr__caption">{QR_CAPTION}</p>
      <p className="hero-qr__note">{NOTE_BELOW_QR}</p>
    </div>
  </div>
);

export default HeroQr;
