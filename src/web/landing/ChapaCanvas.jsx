import { useEffect, useRef } from "react";
import * as THREE from "three";

// Chapa de cerveza dorada, procedural (sin modelo 3D externo que descargar —
// "Three.js ligero"): un cilindro con el borde festoneado de 21 dientes, como
// una chapa real, en metal dorado. Gira sola en reposo y reacciona al scroll
// (ver animate skill: solo transform, nunca layout — acá es un render de
// WebGL, no CSS, pero el mismo principio de "barato primero" aplica: nada de
// postprocesado, una sola malla, tres luces).
const TEETH = 21;
const RADIUS = 1;
const TOOTH_DEPTH = 0.09;
const THICKNESS = 0.18;

function buildChapaGeometry() {
  const shape = new THREE.Shape();
  const points = TEETH * 2;
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const r = RADIUS - (i % 2 === 0 ? 0 : TOOTH_DEPTH);
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: THICKNESS,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 1, // festoneado = recto entre dientes, no curvo
  });
  // Centrado manual en Z (no geometry.center(), que también recentra X/Y
  // según el bevel y desalinea el emblema): el extrude va de z=0 a z=depth,
  // así que su mitad real es depth/2 — ahí es donde el emblema debe ir.
  geometry.translate(0, 0, -THICKNESS / 2);
  return geometry;
}

// Textura del sello superior: dibujada en un <canvas> 2D, no una imagen
// descargada — "Chapa y Espuma" en Playfair Display sobre el dorado.
function buildEmblemTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#c9a227";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(13,10,6,0.55)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 18, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#1c1409";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "64px Georgia, serif";
  ctx.fillText("🍺", size / 2, size / 2 - 10);
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText("CHAPA Y ESPUMA", size / 2, size / 2 + 90);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const ChapaCanvas = ({ scrollProgressRef, reduced }) => {
  const mountRef = useRef(null);

  useEffect(() => {
    if (reduced) return undefined; // estático: el fallback CSS lo cubre
    const mount = mountRef.current;
    if (!mount) return undefined;

    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    camera.position.set(0, 0, 6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    const geometry = buildChapaGeometry();
    // Phong (no PBR) a propósito: brilla por la luz directa, no por un mapa
    // de entorno — sin uno, un material metálico PBR sale oscuro/parcheado
    // (reflejaría el fondo transparente, es decir, nada). Más barato y más
    // fiable para un objeto chico y lejos de cámara.
    const material = new THREE.MeshPhongMaterial({
      color: 0xd9b23c,
      specular: 0xfff3c4,
      shininess: 70,
      emissive: 0x4a3608,
      emissiveIntensity: 0.25,
    });
    const chapa = new THREE.Mesh(geometry, material);
    chapa.rotation.x = 0.55;
    scene.add(chapa);

    const emblemGeo = new THREE.CircleGeometry(RADIUS - TOOTH_DEPTH - 0.02, 48);
    const emblemMat = new THREE.MeshPhongMaterial({
      map: buildEmblemTexture(),
      specular: 0x886622,
      shininess: 25,
    });
    const emblem = new THREE.Mesh(emblemGeo, emblemMat);
    emblem.position.z = THICKNESS / 2 + 0.001;
    chapa.add(emblem);
    const emblemBack = emblem.clone();
    emblemBack.position.z = -(THICKNESS / 2 + 0.001);
    emblemBack.rotation.y = Math.PI;
    chapa.add(emblemBack);

    scene.add(new THREE.AmbientLight(0xfff3d6, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd98a, 0.8);
    rim.position.set(-4, -2, -3);
    scene.add(rim);

    let raf;
    let destroyed = false;
    const clock = new THREE.Clock();

    const tick = () => {
      if (destroyed) return;
      const dt = clock.getDelta();
      const scroll = scrollProgressRef?.current ?? 0;
      chapa.rotation.z += dt * 0.35;
      chapa.rotation.x = 0.55 + scroll * 1.1;
      chapa.position.y = -scroll * 2.4;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      geometry.dispose();
      material.dispose();
      emblemGeo.dispose();
      emblemMat.map?.dispose();
      emblemMat.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [reduced, scrollProgressRef]);

  if (reduced) {
    return <div className="chapa-static" aria-hidden="true" />;
  }

  return <div ref={mountRef} className="chapa-canvas" aria-hidden="true" />;
};

export default ChapaCanvas;
