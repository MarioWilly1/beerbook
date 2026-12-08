// Destino único de "descarga" de toda la portada (CTA del Hero, QR,
// cierre, pie...). Hoy no hay app publicada, así que apunta al
// Instagram. El día que exista en Google Play:
//   1) cambia DOWNLOAD_URL y DOWNLOAD_LABEL aquí abajo,
//   2) borra NOTE_BELOW_QR (o cámbialo por lo que corresponda),
//   3) regenera el QR: node tools/generate-qr.mjs
// Nada más — todo lo demás (CTA, QR, pie) lee de aquí.
export const DOWNLOAD_URL = "https://www.instagram.com/chapa_y_espuma";
export const DOWNLOAD_LABEL = "Síguenos en @chapa_y_espuma";
export const QR_CAPTION = "Escanéalo y síguenos";
export const NOTE_BELOW_QR = "La app para Android llega muy pronto";
