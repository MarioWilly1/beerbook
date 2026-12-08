// Marco de móvil dibujado en CSS puro (ver .phone-frame en landing.css) —
// nunca una captura de pantalla. Cada sección le pasa su propio mockup de
// interfaz (HTML/CSS/SVG) como children.
const PhoneFrame = ({ children, className = "" }) => (
  <div className={`phone-frame ${className}`.trim()} aria-hidden="true">
    <div className="phone-screen">{children}</div>
  </div>
);

export default PhoneFrame;
