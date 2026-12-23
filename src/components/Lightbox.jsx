import { useEffect } from "react";
import ReactDOM from "react-dom";
import { XIcon } from "@primer/octicons-react";
import { useBackClose } from "../hooks/useBackClose";

const Lightbox = ({ src, alt = "", onClose, caption }) => {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Atrás físico de Android cierra el Lightbox en vez de navegar.
  useBackClose(src ? onClose : null);

  if (!src) return null;

  // Portal a document.body — igual que BeerInfoModal.jsx. Sin esto, un
  // Lightbox invocado desde dentro de una pestaña nativa (BeerCard.js,
  // NotebookCard...) queda "atrapado": el carril de NativeSwipeTabs.jsx
  // mueve sus pestañas con CSS transform, y cualquier ancestro con
  // transform se vuelve el "containing block" de sus descendientes
  // position:fixed — el overlay deja de cubrir toda la pantalla (o ni
  // siquiera pinta) en vez de taparla entera. Confirmado en el móvil: el
  // mismo Lightbox, con el mismo src, SÍ pintaba bien en cuanto vivía
  // dentro de un modal YA portado (BeerInfoModal), y no pintaba nada
  // cuando se invocaba directo desde la tarjeta.
  return ReactDOM.createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.88)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        // L1 — antes 9999: se pintaba DEBAJO de las hojas a pantalla completa
        // que ya usan 100000+ (BeerFilters, DualPhotoVerification,
        // QuickRegisterModal, PickerSheet, el sheet de galería completa de
        // ProfilePage.js...), así que tocar una foto ahí no hacía nada
        // visible — el Lightbox SÍ se montaba, solo quedaba tapado. Por
        // encima de todo eso pero por debajo de ConfirmModal (200000, que
        // debe poder interrumpir cualquier cosa, Lightbox incluido).
        zIndex: 150000,
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, maxWidth: "min(900px, 90vw)" }}
      >
        <img
          src={src}
          alt={alt}
          style={{
            maxWidth: "100%",
            maxHeight: "80vh",
            borderRadius: 12,
            boxShadow: "0 24px 64px rgba(0,0,0,0.5)",
            objectFit: "contain",
          }}
        />
        {/* Derechos de imagen — solo aparece cuando el llamador pasa
            `caption` (ej. la foto del catálogo en BeerInfoModal); el resto
            de usos de Lightbox (fotos propias del usuario) no la necesitan. */}
        {caption && (
          <p style={{ margin: 0, fontSize: 12, color: "rgba(240,228,204,0.6)", textAlign: "center", lineHeight: 1.5 }}>
            {caption}
          </p>
        )}
      </div>

      <button
        onClick={onClose}
        style={{
          position: "absolute",
          top: 20,
          right: 20,
          background: "rgba(255,255,255,0.15)",
          border: "1.5px solid rgba(255,255,255,0.35)",
          borderRadius: "50%",
          width: 40,
          height: 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          color: "#fff",
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        <XIcon size={18} />
      </button>
    </div>,
    document.body
  );
};

export default Lightbox;
