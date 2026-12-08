// Barra de pestañas inferior — iconos dibujados en SVG, mismo lenguaje
// visual que la app real (ver NativeSwipeTabs), pero recreados a mano.
const ICONS = {
  barra: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  ),
  bitacora: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M4 5.5C4 4.7 4.7 4 5.5 4H12v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H12v16h6.5c.8 0 1.5-.7 1.5-1.5z" />
    </svg>
  ),
  taberna: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M12 20c4-3 7-6.5 7-10a7 7 0 0 0-14 0c0 3.5 3 7 7 10Z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  ),
  perfil: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.6 3.1-6.4 7-6.4s7 2.8 7 6.4" />
    </svg>
  ),
};

const TABS = [
  { id: "barra", label: "Barra" },
  { id: "bitacora", label: "Bitácora" },
  { id: "taberna", label: "Taberna" },
  { id: "perfil", label: "Perfil" },
];

const PhoneNav = ({ active }) => (
  <div className="phone-nav">
    {TABS.map((tab) => (
      <div className={`phone-nav__item${tab.id === active ? " phone-nav__item--active" : ""}`} key={tab.id}>
        <span className="phone-nav__icon">{ICONS[tab.id]}</span>
        <span>{tab.label}</span>
      </div>
    ))}
  </div>
);

export default PhoneNav;
