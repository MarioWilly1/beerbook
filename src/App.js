import { lazy, Suspense } from "react";
import { Capacitor } from "@capacitor/core";
import PublicWebApp from "./web/PublicWebApp";

// La app nativa (sesión, Supabase, todas las páginas del catálogo) vive en
// su propio archivo y se carga perezosa: en la web pública
// Capacitor.isNativePlatform() nunca es true, así que ese chunk entero
// (588KB+ antes de este cambio) ni se pide — ver NativeApp.jsx.
const NativeApp = lazy(() => import("./NativeApp"));

const nativeFallback = (
  <div style={{
    display: "flex",
    height: "100vh",
    alignItems: "center",
    justifyContent: "center",
    background: "#1c1410",
    fontSize: "40px",
  }}>
    🍺
  </div>
);

// Bifurcación real: nativo mantiene toda la app (sesión, catálogo, social,
// gamificación); la web pública es solo un escaparate sin cuentas (ver
// PublicWebApp.js). Capacitor.isNativePlatform() no cambia durante la vida
// de la sesión, así que no hay problema de reglas de hooks al delegar en
// dos componentes distintos en vez de ramificar dentro del mismo.
// Solo para desarrollo: `npm run start:app` define REACT_APP_FORCE_APP=1 y abre
// la app completa en el navegador del PC (útil para el catálogo y el panel).
// En producción esa variable no existe, así que la web pública no cambia.
const FORCE_APP = process.env.REACT_APP_FORCE_APP === "1";

const App = () => (
  Capacitor.isNativePlatform() || FORCE_APP ? (
    <Suspense fallback={nativeFallback}>
      <NativeApp />
    </Suspense>
  ) : (
    <PublicWebApp />
  )
);

export default App;
