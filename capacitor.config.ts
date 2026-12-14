import type { CapacitorConfig } from '@capacitor/cli';

// Live Reload de desarrollo — VER "Live Reload en desarrollo" en README.md.
//
// server.url/cleartext SOLO se activan si CAP_LIVE_RELOAD_URL está seteada
// al correr `npx cap sync`. Sin esa variable, el config es exactamente el
// de producción (androidScheme: 'https', sin server.url) — así un `npx cap
// sync` normal (o uno corrido por CI) nunca puede terminar apuntando por
// accidente al servidor de desarrollo de alguien.
const liveReloadUrl = process.env.CAP_LIVE_RELOAD_URL;

const config: CapacitorConfig = {
  appId: 'com.mariowilly.beerbook',
  appName: "RiBeer's",
  webDir: 'build',
  server: liveReloadUrl
    ? { url: liveReloadUrl, cleartext: true }
    : { androidScheme: 'https' },
  plugins: {
    SplashScreen: {
      // launchAutoHide:false — antes el splash se quedaba EXACTAMENTE
      // launchShowDuration ms (2s) pase lo que pase, aunque el catálogo
      // ya estuviera listo antes (medido: ~1.7s). Ahora NativeApp.jsx
      // llama a SplashScreen.hide() en cuanto hay algo real que mostrar
      // (login sin sesión, o catálogo precargado con sesión), con un
      // temporizador de seguridad de 3s por si la red falla.
      launchAutoHide: false,
      backgroundColor: '#0d0a06',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
      androidSplashResourceName: 'splash',
    },
    StatusBar: {
      // Iconos claros (LIGHT) para que se lean sobre el fondo oscuro de la
      // app — ver el efecto en NativeApp.jsx, que reafirma esto mismo en
      // cada resume (y es la versión que de verdad manda: con targetSdk
      // 35+ Android fuerza edge-to-edge, así que overlay/backgroundColor
      // acá solo importan para el primer frame antes de que React monte).
      style: 'LIGHT',
      backgroundColor: '#0d0a06',
      overlaysWebView: true,
    },
    Camera: {
      permissions: ['camera', 'photos'],
    },
  },
};

export default config;
