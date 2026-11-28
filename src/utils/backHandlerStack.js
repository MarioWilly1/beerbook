// Pila simple de "qué debe hacer el botón Atrás físico de Android ahora
// mismo" — NativeShell.js solo tiene un listener de backButton (ver
// Lote G), pero no sabe qué modal/overlay está abierto en ese momento en
// cualquier parte del árbol (Lightbox, QuickRegisterModal, confirmaciones,
// el modal de editar una entrada, etc.). Cada uno de esos se registra acá
// mientras está abierto; el listener de NativeShell solo necesita
// preguntar "¿hay algo que cerrar?" antes de navegar — si lo hay, cierra
// ESE handler y no navega; si no, sigue con su lógica normal de pestañas.
let stack = [];

export function pushBackHandler(onBack) {
  stack.push(onBack);
  return () => {
    stack = stack.filter((fn) => fn !== onBack);
  };
}

// true = algo se cerró, NativeShell no debe navegar esta vez.
export function consumeBack() {
  if (stack.length === 0) return false;
  const top = stack[stack.length - 1];
  top();
  return true;
}
