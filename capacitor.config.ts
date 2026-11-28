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
      launchShowDuration: 2000,
      backgroundColor: '#0d0a06',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
      androidSplashResourceName: 'splash',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0d0a06',
    },
    Camera: {
      permissions: ['camera', 'photos'],
    },
  },
};

export default config;
