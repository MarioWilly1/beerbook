import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "../../../hooks/usePrefersReducedMotion";
import PhoneFrame from "../PhoneFrame";
import PhoneNav from "../PhoneNav";
import GlassIcon from "../GlassIcon";
import { rarezaColor } from "../rareza";
import { bgWordStyle } from "../bgWordStyle";
import logoMark from "../logo-mark.png";

gsap.registerPlugin(ScrollTrigger);

// Usuarios, historias y mensajes inventados — ninguno real, tono
// gamberro y cercano a propósito (ver avatares: solo emojis, nunca fotos).
const STORIES = [
  { id: "me", emoji: "➕", label: "Tu historia", ring: false },
  { id: "1", emoji: "🧔", label: "Barril_Dani", ring: "new" },
  { id: "2", emoji: "👩‍🦰", label: "LupuloLola", ring: "new" },
  { id: "3", emoji: "🧑‍🦱", label: "ElCatador77", ring: "seen" },
  { id: "4", emoji: "👨‍🦳", label: "DonMalta", ring: "seen" },
];

const FEED_POST = {
  user: "Barril_Dani",
  emoji: "🧔",
  action: "subió una foto de",
  beer: "Tormenta Imperial IPA",
  rareza: "rara",
  caption: "\"Esta se la debía a mi hígado desde hace meses.\"",
  reactions: [
    { icon: "🍺", count: 12 },
    { icon: "🔥", count: 8 },
    { icon: "😂", count: 3 },
  ],
};

const CHAT_MESSAGES = [
  { from: "them", text: "¿Has probado la nueva Mítica?? 👀", user: "LupuloLola" },
  { from: "me", text: "Todavía no, ¿merece la pena?" },
  { from: "them", text: "Brutal. Corre antes de que se agote", user: "LupuloLola" },
];

const TabernaSection = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.set(".taberna-reveal", { opacity: 0, y: 24 });
      gsap.set(".story-ring", { opacity: 0, scale: 0.6 });
      gsap.set(".chat-bubble", { opacity: 0, y: 14, scale: 0.9 });
      gsap.set(".feed-reaction", { opacity: 0, y: 10 });

      ScrollTrigger.batch(".taberna-reveal", {
        start: "top 85%",
        onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "power2.out" }),
      });

      ScrollTrigger.create({
        trigger: ".phone-screen--taberna",
        start: "top 80%",
        onEnter: () => {
          gsap.to(".story-ring", { opacity: 1, scale: 1, duration: 0.5, stagger: 0.09, ease: "back.out(2)" });
          gsap.to(".feed-reaction", { opacity: 1, y: 0, duration: 0.4, stagger: 0.12, delay: 0.3, ease: "back.out(2.5)" });
          gsap.to(".chat-bubble", {
            opacity: 1, y: 0, scale: 1, duration: 0.45, stagger: 0.35, delay: 0.5, ease: "back.out(1.6)",
          });
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  const revealClass = reducedMotion ? "" : "taberna-reveal";

  return (
    <section className="feature-section feature-section--taberna" ref={rootRef}>
      <span className="barra-bgword" style={bgWordStyle("TABERNA")} aria-hidden="true">TABERNA</span>

      <div className="taberna-layout">
        <div className="taberna-layout__text">
          <p className={`feature-section__eyebrow ${revealClass}`}>La Taberna</p>
          <h2 className={`feature-section__title ${revealClass}`}>
            Aquí nadie bebe solo
          </h2>
          <p className={`feature-section__desc ${revealClass}`}>
            Sigue la actividad de tus amigos, reacciona a sus catas, cuenta tu
            noche en una historia y sigue la conversación por chat — con la
            cerveza de por medio, siempre.
          </p>
          <ul className={`taberna-points ${revealClass}`}>
            <li>📖 Historias que desaparecen en 24h, como las de verdad.</li>
            <li>💬 Chat privado para quedar en la próxima ronda.</li>
            <li>❤️ Reacciona a cada cata con un toque.</li>
          </ul>
        </div>

        <div className="taberna-layout__phone">
          <PhoneFrame>
            <div className="phone-screen--taberna">
              <div className="phone-screen__header">
                <img src={logoMark} alt="" className="phone-screen__header-mark" aria-hidden="true" /> RiBeers
              </div>

              <div className="stories-row">
                {STORIES.map((s) => (
                  <div className="story" key={s.id}>
                    <span className={`story-ring story-ring--${s.ring || "none"}`}>
                      <span className="story-avatar">{s.emoji}</span>
                    </span>
                    <span className="story-label">{s.label}</span>
                  </div>
                ))}
              </div>

              <div className="mock-tabs">
                <span className="mock-tab mock-tab--active">Feed</span>
                <span className="mock-tab">Amigos</span>
                <span className="mock-tab">Chat</span>
              </div>

              <div className="feed-card">
                <div className="feed-card__head">
                  <span className="story-avatar story-avatar--small">{FEED_POST.emoji}</span>
                  <div>
                    <strong>{FEED_POST.user}</strong>
                    <span>{FEED_POST.action} <em style={{ color: rarezaColor(FEED_POST.rareza) }}>{FEED_POST.beer}</em></span>
                  </div>
                </div>
                <div className="feed-card__photo">
                  <GlassIcon color={rarezaColor(FEED_POST.rareza)} glow />
                </div>
                <p className="feed-card__caption">{FEED_POST.caption}</p>
                <div className="feed-card__reactions">
                  {FEED_POST.reactions.map((r) => (
                    <span className="feed-reaction" key={r.icon}>{r.icon} {r.count}</span>
                  ))}
                </div>
              </div>

              <div className="chat-preview">
                <div className="chat-preview__head">💬 LupuloLola</div>
                <div className="chat-preview__body">
                  {CHAT_MESSAGES.map((m, i) => (
                    <div className={`chat-bubble chat-bubble--${m.from}`} key={i}>{m.text}</div>
                  ))}
                  <div className="chat-bubble chat-bubble--them chat-bubble--typing" aria-hidden="true">
                    <span /><span /><span />
                  </div>
                </div>
              </div>
            </div>
            <PhoneNav active="taberna" />
          </PhoneFrame>
        </div>
      </div>
    </section>
  );
};

export default TabernaSection;
