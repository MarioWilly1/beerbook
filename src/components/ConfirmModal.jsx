import React from "react";
import ReactDOM from "react-dom";
import { useBackClose } from "../hooks/useBackClose";

// Modal de confirmación genérico y reutilizable ("¿Estás seguro?"), mismo
// patrón visual (overlay + card centrada) que el resto de los modales de
// la app. `danger` cambia el botón de confirmar a un tono rojizo, para
// acciones de salida/negativas (cerrar sesión, borrar, etc.). Solo se monta
// mientras está abierto (el padre lo renderiza con `{open && <ConfirmModal/>}`),
// así que el back físico siempre debe cerrarlo mientras exista.
//
// Portal a document.body: en nativo, las pantallas principales viven dentro
// de NativeSwipeTabs (el pager con swipe), cuyo riel interno siempre tiene
// un transform aplicado (así es como Embla posiciona las pestañas, incluso
// en reposo). Un ancestro con transform pasa a ser el "containing block" de
// cualquier descendiente position:fixed — este modal entonces se centraba
// relativo al contenido ENTERO de la pestaña (alto variable) en vez de la
// ventana real, quedando fuera de pantalla en páginas largas como Perfil
// (se veía bien en pantallas cortas por pura coincidencia). El portal evita
// el problema de raíz: queda fuera del árbol afectado por ese transform.
const ConfirmModal = ({
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = false,
  onConfirm,
  onCancel,
}) => {
  useBackClose(onCancel);
  return ReactDOM.createPortal(
  <div
    onClick={onCancel}
    style={{
      // Más alto que cualquier otro modal de la app (el mayor existente es
      // 100000, en BeerFilters/DualPhotoVerification/QuickRegisterModal) -
      // ConfirmModal confirma acciones que a veces se disparan DESDE otro
      // modal ya abierto (ej. borrar una cerveza desde su propio formulario
      // expandido, zIndex 9998 en MiCuaderno.js), así que siempre tiene que
      // quedar por encima, nunca tapado.
      position: "fixed", inset: 0, zIndex: 200000,
      background: "rgba(5,4,3,0.82)",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: 20,
    }}
  >
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        width: "100%", maxWidth: 360,
        background: "#1c1409", border: "1px solid #2e2215", borderRadius: 16,
        padding: "22px 20px",
      }}
    >
      {title && (
        <p style={{ margin: "0 0 8px", fontSize: 15, fontWeight: 700, color: "#f0e4cc" }}>
          {title}
        </p>
      )}
      {message && (
        <p style={{ margin: "0 0 18px", fontSize: 13, color: "#9a7d62", lineHeight: 1.5 }}>
          {message}
        </p>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={secondaryBtnStyle}>{cancelLabel}</button>
        <button onClick={onConfirm} style={danger ? dangerBtnStyle : primaryBtnStyle}>
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>,
  document.body
  );
};

const primaryBtnStyle = {
  padding: "9px 18px", borderRadius: 999, border: "1px solid #d4af3788",
  background: "#d4af371e", color: "#f0e4cc", fontSize: 13, fontWeight: 700, cursor: "pointer",
};
const dangerBtnStyle = {
  padding: "9px 18px", borderRadius: 999, border: "1px solid #c0392b88",
  background: "#c0392b26", color: "#f0e4cc", fontSize: 13, fontWeight: 700, cursor: "pointer",
};
const secondaryBtnStyle = {
  padding: "9px 18px", borderRadius: 999, border: "1px solid #2e2215",
  background: "none", color: "#9a7d62", fontSize: 13, fontWeight: 600, cursor: "pointer",
};

export default ConfirmModal;
