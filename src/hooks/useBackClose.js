import { useEffect } from "react";
import { pushBackHandler } from "../utils/backHandlerStack";

// Registra `onClose` para que el botón Atrás físico de Android (ver
// NativeShell.js) cierre ESTE modal en vez de navegar/minimizar — un
// modal abierto siempre debe comerse el back antes que cualquier otra
// cosa, igual que en cualquier app nativa.
export function useBackClose(onClose) {
  useEffect(() => {
    if (!onClose) return undefined;
    return pushBackHandler(onClose);
  }, [onClose]);
}
