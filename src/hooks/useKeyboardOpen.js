import { useEffect, useRef, useState } from "react";

// Umbral en px para distinguir "se abrió el teclado" de ruido normal
// (rotación, aparición de la barra de direcciones del navegador, etc.).
const THRESHOLD = 150;

// Detecta el teclado nativo vía Visual Viewport API en vez de un plugin de
// Capacitor aparte (Keyboard no está instalado) — el WebView de Android ya
// reporta visualViewport.height encogiéndose cuando el teclado tapa parte
// de la pantalla, sin necesitar permisos ni código nativo nuevo.
//
// No se compara contra window.innerHeight: con
// android:windowSoftInputMode="adjustResize" (AndroidManifest.xml) la
// propia ventana se redimensiona al abrir el teclado, así que innerHeight
// encoge junto con visualViewport.height y la diferencia entre ambos nunca
// cruza el umbral. En su lugar se recuerda la altura máxima vista (el
// "reposo" sin teclado) y se compara el encogimiento contra ESE valor.
export default function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  const maxHeightRef = useRef(0);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;

    const onResize = () => {
      if (vv.height > maxHeightRef.current) maxHeightRef.current = vv.height;
      setOpen(maxHeightRef.current - vv.height > THRESHOLD);
    };
    onResize();
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  return open;
}
