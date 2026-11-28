# RiBeer's

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app), con [Capacitor](https://capacitorjs.com/) para la app nativa Android.

## Live Reload en desarrollo (Android)

Para ver los cambios de código reflejados en el celular en tiempo real, sin correr `npm run build` + `npx cap sync` + reinstalar cada vez:

1. **Encontrá tu IP local** (la de tu red WiFi, la misma en la que está tu celular). En PowerShell:

   ```powershell
   ipconfig
   ```

   Buscá la sección del adaptador WiFi activo (`Wireless LAN adapter Wi-Fi`) y anotá el valor de **`IPv4 Address`** (algo como `192.168.1.50`).

   Alternativa más directa en PowerShell:

   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -like "*Wi-Fi*" } | Select-Object IPAddress
   ```

2. **Dejá corriendo el servidor de desarrollo** de React (en otra terminal, sin cerrarla):

   ```powershell
   npm start
   ```

3. **Sincronizá una sola vez**, apuntando a esa IP con la variable de entorno `CAP_LIVE_RELOAD_URL` (reemplazá la IP por la tuya):

   ```powershell
   $env:CAP_LIVE_RELOAD_URL = "http://192.168.1.50:3000"
   npx cap sync android
   ```

4. **Corré la app desde Android Studio** (Run ▶) con el celular conectado (mismo WiFi que la compu). A partir de ahí, cualquier cambio que guardes en el código de React se refleja solo en el celular — el WebView de la app está cargando en vivo desde tu `npm start`, no desde el build empaquetado. No hace falta recompilar ni reinstalar para ver cambios de JS/CSS.

### Cómo funciona (y por qué es seguro)

`capacitor.config.ts` solo agrega `server.url` + `server.cleartext: true` (necesario porque Android bloquea HTTP sin cifrar desde la API 28) **si la variable de entorno `CAP_LIVE_RELOAD_URL` está seteada en el momento de correr `npx cap sync`**. Sin esa variable — que es el caso normal, incluido cualquier build de producción — el config resultante es exactamente el de siempre (`androidScheme: "https"`, sin `server.url`), igual que si esta función no existiera.

Esto significa que:
- Un `npx cap sync android` normal (sin la variable seteada) **nunca** puede terminar apuntando por accidente al servidor de desarrollo de alguien.
- El archivo generado donde Capacitor "hornea" la config resuelta (`android/app/src/main/assets/capacitor.config.json`) ya está en `android/.gitignore` — ni siquiera ese artefacto puede colarse en un commit.

### ⚠️ MUY IMPORTANTE — antes de generar el APK final de producción

Antes de armar el build que se va a publicar (Play Store o cualquier distribución real), asegurate de correr `npx cap sync android` **sin** la variable `CAP_LIVE_RELOAD_URL` seteada, para que quede grabada la config de producción real:

```powershell
Remove-Item Env:\CAP_LIVE_RELOAD_URL -ErrorAction SilentlyContinue
npx cap sync android
```

Si abrís una terminal nueva para el build de producción, alcanza con no setear la variable — se resetea sola en cada sesión de PowerShell nueva. El riesgo real es reusar la MISMA terminal donde seteaste `CAP_LIVE_RELOAD_URL` para armar el build final sin darte cuenta.

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)
