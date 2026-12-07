import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import Hero from "./Hero";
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
      <Hero scrollProgressRef={scrollProgressRef} />
    </div>
  );
};

export default Landing;
