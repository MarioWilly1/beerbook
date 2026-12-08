// Sello estático en CSS puro (sin three.js) — fallback para móvil,
// prefers-reduced-motion, y mientras carga el chunk perezoso de ChapaScene.
// Capas: cuerpo metálico (bisel + luz direccional, ver landing.css) +
// destello en movimiento + medallón grabado en el centro (anillo + emblema).
const ChapaStatic = () => (
  <div className="chapa-static" aria-hidden="true">
    <div className="chapa-static__shine" />
    <div className="chapa-static__face">
      <span className="chapa-static__emoji">🍺</span>
      <span className="chapa-static__emblem-text">Chapa y Espuma</span>
    </div>
  </div>
);

export default ChapaStatic;
