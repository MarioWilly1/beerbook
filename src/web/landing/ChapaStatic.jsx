// Sello estático en CSS puro (sin three.js) — fallback para móvil,
// prefers-reduced-motion, y mientras carga el chunk perezoso de ChapaScene.
const ChapaStatic = () => <div className="chapa-static" aria-hidden="true" />;

export default ChapaStatic;
