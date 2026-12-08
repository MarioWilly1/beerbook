import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import Hero from "./Hero";
import LandingHeader from "./LandingHeader";
import BarraSection from "./sections/BarraSection";
import BitacoraSection from "./sections/BitacoraSection";
import TabernaSection from "./sections/TabernaSection";
import NivelSection from "./sections/NivelSection";
import MundoTiendaSection from "./sections/MundoTiendaSection";
import DemoSection from "./sections/DemoSection";
import ClosingSection from "./sections/ClosingSection";
import LandingFooter from "./LandingFooter";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import "./landing.css";

gsap.registerPlugin(ScrollTrigger);

// Portada pública de Chapa y Espuma. Lenis da el scroll suave; GSAP
// ScrollTrigger mide cuánto se avanzó dentro del hero (0→1) y se lo pasa a
// la chapa 3D para que reaccione. Con prefers-reduced-motion, ninguno de
// los dos se activa — scroll nativo del navegador, sin inercia añadida.
const Landing = () => {
  const scrollProgressRef = useRef(0);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (reducedMotion) return undefined;

    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);

    const trigger = ScrollTrigger.create({
      trigger: ".landing-hero",
      start: "top top",
      end: "bottom top",
      scrub: true,
      onUpdate: (self) => { scrollProgressRef.current = self.progress; },
    });

    return () => {
      trigger.kill();
      lenis.destroy();
      gsap.ticker.remove(lenis.raf);
    };
  }, [reducedMotion]);

  return (
    <div className="landing">
      <LandingHeader />
      <main>
        <Hero scrollProgressRef={scrollProgressRef} />
        <BarraSection />
        <BitacoraSection />
        <TabernaSection />
        <NivelSection />
        <MundoTiendaSection />
        <DemoSection />
        <ClosingSection />
      </main>
      <LandingFooter />
    </div>
  );
};

export default Landing;
