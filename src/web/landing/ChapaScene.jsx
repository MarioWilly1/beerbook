import { useEffect, useRef } from "react";
import * as THREE from "three";

// Chapa de cerveza dorada, procedural (sin modelo 3D externo que descargar —
// "Three.js ligero"): un cilindro con el borde festoneado de 21 dientes, como
// una chapa real, en metal dorado. Gira sola en reposo y reacciona al scroll.
// Este archivo es el único que importa "three" — Hero.jsx lo carga con
// React.lazy() para que el peso no entre en el bundle inicial (ver
// ChapaStatic.jsx, el fallback que se ve mientras tanto).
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
// Tamaño y contraste altos a propósito: esta cara se ve en una chapa
// grande (ver landing.css, hasta 460px) y tiene que leerse incluso en un
// fotograma congelado, no solo en movimiento.
function buildEmblemTexture() {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#c9a227";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(13,10,6,0.6)";
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 22, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#1c1409";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "180px Georgia, serif";
  ctx.fillText("🍺", size / 2, size / 2 - 70);
  ctx.font = "bold 108px 'Playfair Display', Georgia, serif";
  ctx.fillText("CHAPA", size / 2, size / 2 + 190);
  ctx.font = "bold 88px 'Playfair Display', Georgia, serif";
  ctx.fillText("Y ESPUMA", size / 2, size / 2 + 285);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Destello fijo en pantalla (sprite con degradado radial + blending
// aditivo): da el "reflejo metálico" incluso en un fotograma congelado,
// sin depender de en qué ángulo exacto esté girando la chapa en ese
// instante — ver el contrarrotado en el tick() más abajo.
function buildGlintTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.4, "rgba(255,250,220,0.5)");
  gradient.addColorStop(1, "rgba(255,250,220,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const ChapaScene = ({ scrollProgressRef }) => {
  const mountRef = useRef(null);

  useEffect(() => {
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
      specular: 0xfff8e0,
      shininess: 110,
      emissive: 0x4a3608,
      emissiveIntensity: 0.22,
    });
    const chapa = new THREE.Mesh(geometry, material);
    chapa.rotation.x = 0.55;
    scene.add(chapa);

    const emblemGeo = new THREE.CircleGeometry(RADIUS - TOOTH_DEPTH + 0.015, 48);
    const emblemMat = new THREE.MeshPhongMaterial({
      map: buildEmblemTexture(),
      specular: 0x1a1208,
      shininess: 6,
    });
    // ExtrudeGeometry con bisel extiende la profundidad real más allá de
    // THICKNESS (el bisel añade bevelThickness a cada lado antes del
    // translate) — si el emblema se queda por dentro de esa cota, la
    // propia chapa lo tapa por completo y solo se ve el disco liso.
    const EMBLEM_Z = THICKNESS / 2 + 0.025 + 0.006;
    const emblem = new THREE.Mesh(emblemGeo, emblemMat);
    emblem.position.z = EMBLEM_Z;
    chapa.add(emblem);
    const emblemBack = emblem.clone();
    emblemBack.position.z = -EMBLEM_Z;
    emblemBack.rotation.y = Math.PI;
    chapa.add(emblemBack);

    // Destello fijo: un sprite (siempre mirando a cámara) hijo de la
    // chapa, con blending aditivo. Se contrarrota en el tick() para que
    // NO gire con la chapa — así siempre hay un brillo metálico visible
    // arriba a la izquierda de la cara, sea cual sea el ángulo congelado.
    const glintMat = new THREE.SpriteMaterial({
      map: buildGlintTexture(),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.65,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.scale.set(0.34, 0.34, 1);
    glint.position.set(-0.4, 0.42, THICKNESS / 2 + 0.05);
    // El sprite va descentrado (no sobre el eje Z), así que contrarrotar
    // solo su propia rotación no basta — su POSICIÓN orbitaría igual con
    // el giro del padre. Por eso cuelga de un pivote aparte que se
    // contrarrota entero en el tick().
    const glintPivot = new THREE.Group();
    glintPivot.add(glint);
    chapa.add(glintPivot);

    scene.add(new THREE.AmbientLight(0xfff3d6, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd98a, 0.9);
    rim.position.set(-4, -2, -3);
    scene.add(rim);
    // Segundo brillo, más puntual, para que el bisel metálico destaque
    // también al tamaño grande que tiene ahora en el héroe.
    const sparkle = new THREE.DirectionalLight(0xffffff, 0.7);
    sparkle.position.set(-2, 5, 4);
    scene.add(sparkle);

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
      // El metal gira, pero el grabado y el brillo se quedan quietos de
      // cara a cámara — igual que en una chapa de verdad, el relieve
      // rota pero el "dibujo" se sigue leyendo siempre.
      emblem.rotation.z = -chapa.rotation.z;
      emblemBack.rotation.z = -chapa.rotation.z;
      glintPivot.rotation.z = -chapa.rotation.z;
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
      glintMat.map?.dispose();
      glintMat.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [scrollProgressRef]);

  return <div ref={mountRef} className="chapa-canvas" aria-hidden="true" />;
};

export default ChapaScene;
