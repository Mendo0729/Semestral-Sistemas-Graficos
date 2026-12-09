/**
 * Selva Encantada – La Antorcha de la Cascada
 * Sistemas Gráficos · UTP · 2026
 *
 * Estructura:
 *  1. Configuración y utilidades
 *  2. Escena base (renderer, cámara, luces zona cálida/fría, niebla, post-proceso)
 *  3. Carga del modelo GLB exportado de Blender (assets/jungle.glb)
 *     – Si no existe, se construye una escena procedural equivalente (fallback / prototipo)
 *  4. Efectos: cascada (shader), partículas de agua, niebla baja, follaje instanciado, antorcha
 *  5. Interactividad: raycasting, vistas de cámara, UI
 *  6. Bucle de animación
 */
// GUIA: Biblioteca gráfica: Three.js usa WebGL para dibujar la escena 3D en la GPU.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createExplorer, isNearExplorerPath } from './explorador.js';

/* ───────────── 1. CONFIGURACIÓN ───────────── */
const CONFIG = {
  glb: './assets/jungle.glb',
  warmColor: 0xffa757,   // ≈ 2500 K (zona cálida – antorcha)
  coldColor: 0xc9dbff,   // ≈ 8000 K (zona fría – luna)
  fogColor: 0x0c2a33,
  waterfall: { x: -1.2, z: -7.2, width: 3.6, height: 13 },
  pillar: { x: 3.2, z: 3.0 },
};
const rand = (a, b) => a + Math.random() * (b - a);
const $ = (id) => document.getElementById(id);

const INFO = {
  torch: ['Antorcha ancestral', 'Fuente de la zona cálida (2500 K). Su luz parpadea y proyecta sombras sobre el pilar y el follaje.'],
  pillar: ['Pilar central', 'Monolito de piedra con runas, cubierto de musgo. Es el punto focal de la composición.'],
  waterfall: ['Cascada', 'Zona fría (8000 K). Su caída alimenta la poza y genera partículas de agua y niebla.'],
};

/* Texturas procedurales (canvas) – sirven para el prototipo y los efectos */
// GUIA: TEXTURAS WEB: dibujamos imágenes en Canvas 2D y las convertimos en texturas de Three.js. Las del terreno, roca y corteza son para la escena de respaldo.
function canvasTexture(size, painter, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  painter(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rockTexture = () => canvasTexture(512, (g, s) => {
  g.fillStyle = '#4a5656'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 2600; i++) {
    const v = (55 + Math.random() * 55) | 0;
    g.fillStyle = `rgba(${v},${v + 8},${v + 6},.25)`;
    g.fillRect(Math.random() * s, Math.random() * s, rand(4, 34), rand(4, 70));
  }
  for (let i = 0; i < 520; i++) { // musgo
    g.fillStyle = `rgba(45,${(85 + Math.random() * 55) | 0},38,.28)`;
    g.beginPath(); g.arc(Math.random() * s, Math.random() * s, rand(4, 20), 0, 7); g.fill();
  }
}, [2, 3]);
const groundTexture = () => canvasTexture(512, (g, s) => {
  g.fillStyle = '#1f3a22'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${(30 + Math.random() * 40) | 0},${(70 + Math.random() * 60) | 0},35,.35)`;
    g.fillRect(Math.random() * s, Math.random() * s, rand(2, 8), rand(2, 14));
  }
}, [14, 14]);
const barkTexture = () => canvasTexture(256, (g, s) => {
  g.fillStyle = '#3a2a1c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) {
    const v = (30 + Math.random() * 35) | 0;
    g.fillStyle = `rgba(${v + 15},${v + 5},${v},.4)`; g.fillRect(Math.random() * s, 0, rand(1, 4), s);
  }
}, [1, 4]);
const leafTexture = () => canvasTexture(256, (g, s) => {
  g.clearRect(0, 0, s, s);
  g.strokeStyle = '#2b5a20'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(s / 2, s); g.quadraticCurveTo(s / 2 + 10, s / 2, s / 2, 8); g.stroke();
  for (let i = 0; i < 14; i++) {
    const y = s - 20 - i * (s - 40) / 14, len = (s / 2 - 14) * (1 - i / 18);
    for (const d of [-1, 1]) {
      g.fillStyle = i % 2 ? '#3f7d2c' : '#2f6a25';
      g.beginPath(); g.moveTo(s / 2, y);
      g.quadraticCurveTo(s / 2 + d * len * .6, y - 26, s / 2 + d * len, y - 8);
      g.quadraticCurveTo(s / 2 + d * len * .6, y - 6, s / 2, y); g.fill();
    }
  }
}, [1, 1]);
// GUIA: TEXTURA DE PARTÍCULAS: degradado radial que pierde opacidad hacia los bordes; sirve para niebla, agua y fuego.
const softTexture = (inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') => canvasTexture(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

/* ───────────── 2. ESCENA BASE ───────────── */
const canvas = $('c');
// GUIA: RENDERIZADO: WebGL dibuja la escena; shadowMap activa sombras y toneMapping controla la exposición y los colores.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(CONFIG.fogColor);
// GUIA: NIEBLA GLOBAL: FogExp2 mezcla los objetos compatibles con el color de niebla según su distancia a la cámara. 0.022 es la densidad inicial; no es una simulación física de volumen.
scene.fog = new THREE.FogExp2(CONFIG.fogColor, 0.022);

// GUIA: CÁMARA: proyección en perspectiva (50 grados de campo visual); OrbitControls permite girar y acercarse.
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0, 3.4, 14);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 4.5, -3);
controls.enableDamping = true;
controls.minDistance = 3; controls.maxDistance = 26;
controls.maxPolarAngle = Math.PI * 0.49;
controls.autoRotateSpeed = 0.6;

/* Zona fría (8000 K): luna + hemisférica */
// GUIA: ILUMINACIÓN FRÍA: DirectionalLight simula la luna con rayos paralelos; el color RGB aproxima 8000 K.
const moon = new THREE.DirectionalLight(CONFIG.coldColor, 1.5);
moon.position.set(-9, 20, 7);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
moon.shadow.bias = -0.0004;
scene.add(moon);
scene.add(new THREE.HemisphereLight(0x7fa8c8, 0x14261a, 0.55));

/* Haz de luz fría (god-ray falso) */
// GUIA: HAZ DE LUZ: cono transparente con mezcla aditiva, efecto visual aproximado, no iluminación volumétrica real.
const ray = new THREE.Mesh(
  new THREE.ConeGeometry(4.5, 22, 32, 1, true),
  new THREE.MeshBasicMaterial({ color: CONFIG.coldColor, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
);
ray.position.set(-7, 9, -4); ray.rotation.set(0.2, 0, -0.5);
scene.add(ray);

/* Post-proceso (bloom) */
// GUIA: BLOOM: posprocesado que añade resplandor a las zonas brillantes después de renderizar la escena.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.6, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ───────────── 3. CARGA DE ESCENA ───────────── */
const interactive = [];           // objetos con los que se puede interactuar
const world = new THREE.Group();  // todo el contenido del mundo
scene.add(world);
let torchAnchor = new THREE.Vector3(CONFIG.pillar.x, 2.9, CONFIG.pillar.z);
let waterfallMesh = null;
let explorer = null;
let walking = true;
let followExplorer = false;
let sceneReady = false;
const cinemaPosition = new THREE.Vector3();
const cinemaTarget = new THREE.Vector3();

function tag(obj, type) { obj.traverse((o) => { if (o.isMesh) { o.userData.type = type; interactive.push(o); } }); }

// GUIA: IMPORTACIÓN: integra los modelos y materiales del GLB, identifica objetos por nombre y sustituye el material de la cascada por el shader animado.
function wireGLB(gltf) {
  const root = gltf.scene;
  world.add(root);
  root.updateMatrixWorld(true);
  const leafPosition = new THREE.Vector3();
  root.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    const n = (o.name || '').toLowerCase();
    if (n.startsWith('torch_anchor')) o.getWorldPosition(torchAnchor);
    if (n.startsWith('pillar')) tag(o, 'pillar');
    if (n.startsWith('torch') && !n.includes('anchor')) tag(o, 'torch');
    if (n.startsWith('waterfall') && o.isMesh) { waterfallMesh = o; o.material = waterfallMaterial; tag(o, 'waterfall'); }
    if (n.startsWith('leaf') && o.isMesh) {
      o.getWorldPosition(leafPosition);
      if (leafPosition.y < 2 && isNearExplorerPath(leafPosition.x, leafPosition.z)) o.visible = false;
    }
  });
  if (!waterfallMesh) buildWaterfall();
}

/* Escena procedural equivalente al blueprint (prototipo / fallback) */
// GUIA: ESCENA DE RESPALDO: si el GLB no carga, JavaScript genera el terreno, la poza, rocas, pilar, antorcha y troncos.
function buildProcedural() {
  /* Terreno con poza */
  // GUIA: TERRENO: se modifican las alturas de los vértices para crear la depresión de la poza y pequeñas ondulaciones.
  const g = new THREE.PlaneGeometry(70, 70, 90, 90); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const d = Math.hypot((x - 0) / 5.2, (z - (-2)) / 6.5);
    p.setY(i, d < 1 ? -0.9 + d * 0.9 + Math.sin(x * 1.3) * 0.05 : Math.sin(x * .5) * Math.cos(z * .4) * 0.18);
  }
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }));
  ground.receiveShadow = true; world.add(ground);

  /* Poza de agua */
  const waterTex = canvasTexture(256, (c, s) => {
    c.fillStyle = '#1a5560'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(160,220,230,${Math.random() * .12})`; c.fillRect(Math.random() * s, Math.random() * s, rand(10, 50), 2); }
  }, [4, 5]);
  // GUIA: POZA: círculo escalado a una elipse horizontal, con material transparente y textura de agua.
  water = new THREE.Mesh(new THREE.CircleGeometry(1, 48).scale(5.6, 7, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: waterTex, color: 0x4a9aa8, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.82 }));
  water.position.set(0, -0.12, -2); world.add(water);

  /* Acantilado: formas de roca (bloques rotados) */
  const rockMat = new THREE.MeshStandardMaterial({ map: rockTexture(), roughness: 0.95 });
  const cliff = new THREE.Group();
  for (let i = 0; i < 26; i++) {
    const w = rand(2.5, 5), h = rand(5, 14), d = rand(2, 4);
    // GUIA: ROCAS/PILAR: primitivas tipo cubo con posición y rotación para formar estructuras.
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rockMat);
    const side = i % 2 ? 1 : -1;
    m.position.set(side * rand(3.2, 12) + (side < 0 ? -1.2 : 0), h / 2 - 0.5, rand(-11.5, -8.4));
    if (Math.abs(m.position.x + 1.2) < 2.6) m.position.x += side * 3.2; // deja libre el cauce
    m.rotation.set(rand(-.08, .08), rand(-.5, .5), rand(-.06, .06));
    m.castShadow = m.receiveShadow = true; cliff.add(m);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(34, 20, 2), rockMat); // pared de fondo
  back.position.set(0, 9, -12.4); back.receiveShadow = true; cliff.add(back);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(8, 1.2, 4), rockMat); lip.position.set(-1.2, 12.6, -9.6); cliff.add(lip);
  world.add(cliff);

  /* Rocas sueltas en la poza */
  for (let i = 0; i < 9; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(.4, 1)), rockMat);
    const a = rand(0, 6.28);
    r.position.set(Math.cos(a) * rand(3, 5.5), -0.05, -2 + Math.sin(a) * rand(4.5, 7));
    r.scale.y = .6; r.castShadow = r.receiveShadow = true; world.add(r);
  }

  /* Pilar central: bloques apilados + runas */
  const pillar = new THREE.Group();
  const sizes = [[2.4, .5, 2.4], [1.9, .9, 1.9], [1.7, .8, 1.7], [1.5, .6, 1.5], [1.2, .35, 1.2]];
  let y = 0;
  sizes.forEach(([w, h, d], i) => {
    // GUIA: ROCAS/PILAR: primitivas tipo cubo con posición y rotación para formar estructuras.
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rockMat);
    m.position.set(0, y + h / 2, 0); m.rotation.y = i * 0.12; m.castShadow = m.receiveShadow = true;
    pillar.add(m); y += h;
  });
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.1), new THREE.MeshStandardMaterial({
    color: 0x233030, emissive: 0xff9b4a, emissiveIntensity: 0.12,
    map: canvasTexture(128, (c, s) => { c.fillStyle = '#fff'; c.fillRect(0, 0, s, s); c.strokeStyle = '#000'; c.lineWidth = 6; c.strokeRect(16, 16, s - 32, s - 32); c.beginPath(); c.moveTo(30, 40); c.lineTo(98, 40); c.moveTo(64, 40); c.lineTo(64, 100); c.moveTo(34, 76); c.lineTo(94, 76); c.stroke(); }, [1, 1], false)
  }));
  rune.position.set(0, 1.15, 0.96); pillar.add(rune);
  pillar.position.set(CONFIG.pillar.x, 0, CONFIG.pillar.z);
  world.add(pillar); tag(pillar, 'pillar');
  torchAnchor.set(CONFIG.pillar.x, y + 1.15, CONFIG.pillar.z);

  /* Antorcha: mango + copa */
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2a1b, roughness: .9 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, 1.5, 10), wood);
  stick.position.set(torchAnchor.x, y + .75, torchAnchor.z); stick.castShadow = true;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.24, .13, .38, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x1f1b17, roughness: .6, metalness: .4, side: THREE.DoubleSide }));
  cup.position.set(torchAnchor.x, y + 1.55, torchAnchor.z);
  world.add(stick, cup); tag(stick, 'torch'); tag(cup, 'torch');
  torchAnchor.y = y + 1.75;

  /* Troncos laterales */
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
  [[-9, 1, .15], [-6.5, -4, -.06], [8.5, 2, -.12], [11, -3, .1], [6, -7, .05], [-12, 5, 0]].forEach(([x, z, tilt]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.45, .65, 26, 10), bark);
    t.position.set(x, 12, z); t.rotation.z = tilt; t.castShadow = true; world.add(t);
  });
}
let water = null;

/* ───────────── 4. EFECTOS ───────────── */
/* 4.1 Cascada: shader de franjas en movimiento */
// GUIA: CASCADA: ShaderMaterial ejecuta código GLSL en la GPU; uTime indica tiempo y uSpeed controla la velocidad visual del flujo.
const waterfallMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uSpeed: { value: 1 } },
  // GUIA: VERTEX SHADER: transmite las coordenadas UV y transforma los vértices a coordenadas de pantalla.
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  // GUIA: FRAGMENT SHADER: combina dos patrones de ruido desplazados en V con el tiempo, calcula color y transparencia (bordes suaves). No se simula un fluido físico.
  fragmentShader: `
    varying vec2 vUv; uniform float uTime, uSpeed;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){
      float t = uTime * uSpeed;
      float s = n(vec2(vUv.x*28., vUv.y*4. + t*3.)) * .6 + n(vec2(vUv.x*70., vUv.y*9. + t*5.)) * .4;
      float edge = smoothstep(0., .18, vUv.x) * smoothstep(1., .82, vUv.x);
      float a = (.35 + .65*s) * edge * (.55 + .45*smoothstep(0., .3, vUv.y));
      vec3 col = mix(vec3(.55,.80,.90), vec3(.95,1.,1.), s);
      gl_FragColor = vec4(col, a * .85);
    }`,
});
// GUIA: GEOMETRÍA DE CASCADA: crea un plano vertical con el shader si el GLB no incluye la cascada.
function buildWaterfall() {
  const { x, z, width, height } = CONFIG.waterfall;
  waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), waterfallMaterial);
  waterfallMesh.position.set(x, height / 2 - 0.2, z);
  world.add(waterfallMesh); tag(waterfallMesh, 'waterfall');
}

/* 4.2 Partículas de agua (emisor en cono, base de la cascada) */
// GUIA: SALPICADURAS: 700 partículas en la base; BufferGeometry guarda sus posiciones y PointsMaterial define su aspecto.
const SPRAY_N = 700;
const spray = (() => {
  const pos = new Float32Array(SPRAY_N * 3), vel = new Float32Array(SPRAY_N * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: softTexture(), color: 0xcfeeff, size: 0.18, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  // GUIA: EMISOR: reinicia cada gota cerca de la base y le asigna velocidad inicial aleatoria hacia arriba y los lados.
  const reset = (i) => {
    const { x, z } = CONFIG.waterfall;
    pos.set([x + rand(-1.7, 1.7), rand(0, .3), z + rand(.3, 1.2)], i * 3);
    vel.set([rand(-.5, .5), rand(1.4, 4), rand(.2, 1.1)], i * 3);
  };
  for (let i = 0; i < SPRAY_N; i++) { reset(i); pos[i * 3 + 1] = rand(0, 2); }
  return { pts, pos, vel, reset, geo };
})();
scene.add(spray.pts);

/* 4.3 Niebla baja sobre la poza */
// GUIA: NIEBLA LOCAL: 90 partículas grandes y translúcidas cerca de la poza, independientes de la niebla global FogExp2.
const MIST_N = 90;
const mist = (() => {
  const pos = new Float32Array(MIST_N * 3), seed = [];
  for (let i = 0; i < MIST_N; i++) { pos.set([rand(-6, 6), rand(.2, 1.8), rand(-8, 3)], i * 3); seed.push(rand(0, 6.28)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // GUIA: NIEBLA LOCAL: textura radial de bordes suaves, tamaño 6 y opacidad 0.09 para que las partículas se superpongan como vapor.
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: softTexture('rgba(190,225,235,.9)'), size: 6, transparent: true, opacity: .09, depthWrite: false }));
  return { pts, pos, seed, geo };
})();
scene.add(mist.pts);

/* 4.4 Follaje: InstancedMesh (distribución aleatoria con exclusión de pilar y poza) */
// GUIA: VEGETACIÓN DE RESPALDO: InstancedMesh reutiliza la misma geometría y material para hasta 520 hojas, con transformaciones individuales.
function buildFoliage(count = 520) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const mat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: .85 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color();
  let i = 0;
  while (i < count) {
    const type = Math.random();
    let x, y, z, sc;
    if (type < .55) { x = rand(-16, 16); z = rand(-6, 14); y = rand(-.1, .3); sc = rand(1.3, 3); }        // sotobosque
    else if (type < .8) { x = (Math.random() < .5 ? -1 : 1) * rand(6, 15); z = rand(-9, 8); y = rand(1, 7); sc = rand(1.5, 3.2); } // laterales
    else { x = rand(-14, 14); z = rand(-10, 6); y = rand(9, 15); sc = rand(2.5, 4.5); }                  // dosel
    if (Math.hypot(x - CONFIG.pillar.x, z - CONFIG.pillar.z) < 1.8 && y < 3) continue;
    if (y < 1 && Math.hypot(x / 5.4, (z + 2) / 7) < 1) continue;
    if (y < 1 && Math.abs(x) < 2.2 && z > 3 && z < 9) continue; // despeja la vista central
    if (y < 2 && isNearExplorerPath(x,z)) continue; // corredor del explorador
    e.set(rand(-.9, .2), rand(0, 6.28), rand(-.5, .5)); q.setFromEuler(e);
    // GUIA: TRANSFORMACIONES: matriz individual de traslación, rotación y escala de cada hoja.
    m.compose(pv.set(x, y, z), q, s.setScalar(sc)); mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.setHSL(rand(.25, .36), rand(.4, .6), rand(.25, .5)));
    i++;
  }
  mesh.castShadow = true; mesh.receiveShadow = true;
  world.add(mesh);
}

/* 4.5 Antorcha: luz cálida 2500 K + llama + brasas */
const torch = { on: true, light: null, flames: [], embers: null, group: new THREE.Group() };
// GUIA: ANTORCHA: combina luz puntual cálida, sprites de fuego y un sistema de 90 brasas.
function buildTorch() {
  torch.group.position.copy(torchAnchor); scene.add(torch.group);
  // GUIA: LUZ CÁLIDA: PointLight ilumina en todas direcciones desde la antorcha; RGB aproximado de 2500 K.
  torch.light = new THREE.PointLight(CONFIG.warmColor, 55, 20, 2);
  torch.light.castShadow = true; torch.light.shadow.mapSize.set(1024, 1024); torch.light.shadow.bias = -0.002;
  torch.light.position.y = 0.4; torch.group.add(torch.light);
  const tex = softTexture('rgba(255,245,200,1)', 'rgba(255,120,20,0)');
  [[0xffe9a0, .55, 1.1], [0xffa030, .75, 1.5], [0xff5a14, .55, 1.9]].forEach(([c, w, h]) => {
    // GUIA: LLAMA: sprites orientados hacia la cámara y superpuestos con mezcla aditiva para simular fuego.
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    sp.scale.set(w, h, 1); sp.position.y = h * .35; sp.userData = { w, h, phase: rand(0, 6) };
    torch.group.add(sp); torch.flames.push(sp);
  });
  // GUIA: BRASAS: partículas pequeñas con velocidades ascendentes que se reciclan al superar la altura límite.
  const N = 90, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, color: 0xffb060, size: .09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  // GUIA: EMISOR: reinicia cada gota cerca de la base y le asigna velocidad inicial aleatoria hacia arriba y los lados.
  const reset = (i) => { pos.set([rand(-.1, .1), rand(.2, .5), rand(-.1, .1)], i * 3); vel.set([rand(-.25, .25), rand(.4, 1.1), rand(-.25, .25)], i * 3); };
  for (let i = 0; i < N; i++) reset(i);
  torch.embers = { pts, pos, vel, reset, geo, N }; torch.group.add(pts);
  /* Zona de contacto para clic fácil (invisible) */
  const hit = new THREE.Mesh(new THREE.SphereGeometry(.7), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = .3; hit.userData.type = 'torch'; torch.group.add(hit); interactive.push(hit);
}

/* ───────────── 5. INTERACTIVIDAD ───────────── */
const state = { waterOn: true };
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hovered = null;

// GUIA: CONTROL DE ANTORCHA: muestra u oculta la luz, la llama y las brasas.
function setTorch(on) {
  if (!sceneReady) return;
  torch.on = on; torch.light.visible = on; torch.flames.forEach((f) => (f.visible = on)); torch.embers.pts.visible = on;
  $('btn-torch').classList.toggle('on', on);
}
// GUIA: CONTROL DE CASCADA: reduce la velocidad visual a 0.12 y oculta salpicaduras al desactivar; el shader no se detiene por completo.
function setWater(on) {
  if (!sceneReady) return;
  state.waterOn = on; waterfallMaterial.uniforms.uSpeed.value = on ? 1 : 0.12; spray.pts.visible = on;
  $('btn-water').classList.toggle('on', on);
}
function showInfo(type) {
  const [t, d] = INFO[type]; $('info-title').textContent = t; $('info-text').textContent = d; $('info').style.display = 'block';
}
// GUIA: RAYCASTING: convierte el cursor a coordenadas normalizadas y lanza un rayo desde la cámara para encontrar el objeto seleccionado.
function pick(ev) {
  pointer.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(interactive, false)[0];
  return hit ? hit.object.userData.type : null;
}
canvas.addEventListener('pointermove', (ev) => {
  const t = pick(ev); const tip = $('tooltip');
  if (t !== hovered) { hovered = t; canvas.style.cursor = t ? 'pointer' : 'default'; }
  if (t) { tip.style.display = 'block'; tip.style.left = ev.clientX + 14 + 'px'; tip.style.top = ev.clientY + 14 + 'px'; tip.textContent = INFO[t][0]; }
  else tip.style.display = 'none';
});
let downPos = null;
canvas.addEventListener('pointerdown', (e) => (downPos = [e.clientX, e.clientY]));
canvas.addEventListener('pointerup', (ev) => {
  if (!downPos || Math.hypot(ev.clientX - downPos[0], ev.clientY - downPos[1]) > 5) return; // fue un arrastre
  const t = pick(ev); if (!t) return;
  if (t === 'torch') setTorch(!torch.on); else if (t === 'waterfall') setWater(!state.waterOn);
  showInfo(t);
});
$('info-close').onclick = () => ($('info').style.display = 'none');
$('btn-torch').onclick = () => setTorch(!torch.on);
$('btn-water').onclick = () => setWater(!state.waterOn);
// GUIA: CONTROL DE NIEBLA: el deslizador cambia la densidad global de FogExp2, no la opacidad de las partículas locales.
$('fog').oninput = (e) => (scene.fog.density = +e.target.value);
$('bloom').oninput = (e) => (bloom.strength = +e.target.value);
$('auto').onchange = (e) => (controls.autoRotate = e.target.checked);

/* Vistas de cámara con transición suave */
// GUIA: VISTAS: posiciones y objetivos predefinidos para cámara general, antorcha, cascada y aérea.
const VIEWS = {
  general: { pos: [0, 3.4, 14], tgt: [0, 4.5, -3] },
  torch: { pos: [5.6, 3.7, 6.2], tgt: [3.2, 3, 3] },
  fall: { pos: [-1, 2.4, 3.5], tgt: [-1.2, 6.5, -7.2] },
  aerial: { pos: [0, 17, 16], tgt: [0, 2, -2] },
};
let tween = null;
// GUIA: PERSONAJE: pausa o reanuda el ciclo de caminata.
function setWalking(on) {
  if (!sceneReady) return;
  walking = on;
  $('btn-walk').classList.toggle('on', on);
  $('btn-walk').setAttribute('aria-pressed', String(on));
  $('btn-walk').textContent = on ? 'Pausar marcha (P)' : 'Continuar marcha (P)';
}
// GUIA: CÁMARA DE SEGUIMIENTO: alterna entre seguimiento automático y control orbital manual.
function setFollow(on) {
  if (!sceneReady) return;
  followExplorer = on;
  tween = null;
  controls.enabled = !on;
  $('btn-follow').classList.toggle('on', on);
  $('btn-follow').setAttribute('aria-pressed', String(on));
}
// GUIA: GRABACIÓN: oculta o recupera los elementos de interfaz para una toma limpia.
function toggleCinemaUI() {
  const hidden = document.body.classList.toggle('cinema-ui');
  $('btn-cinema').setAttribute('aria-pressed', String(hidden));
  $('tooltip').style.display = 'none';
}
$('btn-walk').onclick = () => setWalking(!walking);
$('btn-follow').onclick = () => setFollow(!followExplorer);
$('btn-cinema').onclick = toggleCinemaUI;
function goView(name) {
  const v = VIEWS[name]; if (!sceneReady || !v) return;
  setFollow(false);
  tween = { t: 0, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: new THREE.Vector3(...v.pos), toT: new THREE.Vector3(...v.tgt) };
}
document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => goView(b.dataset.view)));
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target?.matches?.('input, textarea, select, [contenteditable=true]')) return;
  const k = e.key.toLowerCase();
  if (k === 'h') { toggleCinemaUI(); return; }
  if (!sceneReady) return;
  if (k === 'p') setWalking(!walking);
  else if (k === 'c') setFollow(!followExplorer);
  else if (k === 't') setTorch(!torch.on); else if (k === 'w') setWater(!state.waterOn);
  else if (/^[1-4]$/.test(k)) goView(['general', 'torch', 'fall', 'aerial'][+k - 1]);
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
});

/* ───────────── 6. BUCLE ───────────── */
// GUIA: ANIMACIÓN EN TIEMPO REAL: reloj de Three.js para calcular el tiempo entre fotogramas.
const clock = new THREE.Clock();
let frames = 0, fpsT = 0;
function animate() {
  // GUIA: dt es el tiempo entre fotogramas limitado a 0.05 s; t es el tiempo total transcurrido.
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  // GUIA: CASCADA ANIMADA: actualiza el tiempo del shader cada fotograma para desplazar el patrón visual de agua.
  waterfallMaterial.uniforms.uTime.value = t;

  /* Llama y luz con parpadeo */
  if (torch.on) {
    // GUIA: FUEGO: ondas seno y variación aleatoria simulan el parpadeo de la luz y el tamaño de la llama.
    const f = 0.85 + Math.sin(t * 11) * .08 + Math.sin(t * 23.7) * .06 + Math.random() * .05;
    torch.light.intensity = 55 * f;
    torch.flames.forEach((s) => { const k = 1 + Math.sin(t * 9 + s.userData.phase) * .12 + Math.random() * .06; s.scale.set(s.userData.w * (2 - k) * .95, s.userData.h * k, 1); });
    const e = torch.embers;
    for (let i = 0; i < e.N; i++) {
      e.pos[i * 3] += e.vel[i * 3] * dt; e.pos[i * 3 + 1] += e.vel[i * 3 + 1] * dt; e.pos[i * 3 + 2] += e.vel[i * 3 + 2] * dt;
      if (e.pos[i * 3 + 1] > 3) e.reset(i);
    }
    e.geo.attributes.position.needsUpdate = true;
  }
  /* Partículas de agua con gravedad */
  if (state.waterOn) {
    for (let i = 0; i < SPRAY_N; i++) {
      // GUIA: GRAVEDAD SIMULADA: resta 6*dt a la velocidad vertical; luego se integra la posición y se recicla la gota bajo el suelo.
      const k = i * 3; spray.vel[k + 1] -= 6 * dt;
      spray.pos[k] += spray.vel[k] * dt; spray.pos[k + 1] += spray.vel[k + 1] * dt; spray.pos[k + 2] += spray.vel[k + 2] * dt;
      if (spray.pos[k + 1] < 0) spray.reset(i);
    }
    spray.geo.attributes.position.needsUpdate = true;
  }
  /* Niebla en movimiento lento */
  // GUIA: NIEBLA ANIMADA: seno y coseno desplazan suavemente las partículas en X e Y; cada una tiene una fase aleatoria para evitar movimiento idéntico.
  for (let i = 0; i < MIST_N; i++) { mist.pos[i * 3] += Math.sin(t * .2 + mist.seed[i]) * dt * .25; mist.pos[i * 3 + 1] += Math.cos(t * .3 + mist.seed[i]) * dt * .05; }
  // GUIA: Actualiza el búfer de vértices de la niebla en la GPU después de mover las partículas.
  mist.geo.attributes.position.needsUpdate = true;
  // GUIA: POZA ANIMADA: desplaza la textura del agua de la escena de respaldo.
  if (water?.material.map) water.material.map.offset.y -= dt * 0.01;

  // GUIA: CAMINATA: actualiza la trayectoria y articulaciones definidas en explorador.js.
  if (explorer) explorer.update(dt, walking);

  /* Cámara de grabación: acompaña al explorador y mantiene la selva al fondo. */
  if (followExplorer && explorer) {
    const p = explorer.root.position;
    cinemaPosition.set(p.x * .65 + 2.2, 4.4, p.z + 6.7);
    cinemaTarget.set(p.x * .75, 2.6, p.z - 3.1);
    // GUIA: SUAVIZADO DE CÁMARA: interpolación exponencial para acompañar al personaje sin saltos bruscos.
    const alpha = 1 - Math.exp(-dt * 2.5);
    camera.position.lerp(cinemaPosition, alpha);
    controls.target.lerp(cinemaTarget, alpha);
    camera.lookAt(controls.target);
  }

  /* Transición de cámara */
  if (tween) {
    tween.t = Math.min(tween.t + dt / 1.4, 1);
    const k = tween.t * tween.t * (3 - 2 * tween.t);
    camera.position.lerpVectors(tween.fromP, tween.toP, k); controls.target.lerpVectors(tween.fromT, tween.toT, k);
    if (tween.t >= 1) tween = null;
  }
  if (!followExplorer) controls.update();
  // GUIA: RENDER FINAL: dibuja la escena y aplica el posprocesado de resplandor.
  composer.render();

  frames++; fpsT += dt;
  if (fpsT > 0.5) { $('fps').textContent = Math.round(frames / fpsT) + ' fps'; frames = 0; fpsT = 0; }
  // GUIA: Solicita el siguiente fotograma al navegador para continuar la animación.
  requestAnimationFrame(animate);
}

/* ───────────── ARRANQUE ───────────── */
// GUIA: ARRANQUE: añade efectos, evita duplicar follaje importado y crea al explorador antes de iniciar la animación.
function start() {
  if (!waterfallMesh) buildWaterfall();
  let importedLeaves = false;
  world.traverse(o => { if (o.isMesh && /^leaf/i.test(o.name)) importedLeaves = true; });
  if (!importedLeaves) buildFoliage();
  buildTorch();
  explorer = createExplorer();
  world.add(explorer.root);
  sceneReady = true;
  $('btn-walk').disabled = false;
  $('btn-follow').disabled = false;
  $('loader').classList.add('hide');
  animate();
}
// GUIA: GLB: DRACOLoader permite descomprimir geometrías Draco si el archivo las utiliza.
const draco = new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/');
const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
// GUIA: GLTFLoader importa la escena de Blender; si falla la carga, activa el escenario de respaldo.
loader.load(
  CONFIG.glb,
  (gltf) => { wireGLB(gltf); console.info('Escena cargada desde Blender (GLB)'); start(); },
  (xhr) => { if (xhr.total) $('loader-text').textContent = `Cargando selva… ${Math.round((xhr.loaded / xhr.total) * 100)}%`; },
  () => { console.warn('No se encontró assets/jungle.glb: se usa la escena procedural (prototipo).'); buildProcedural(); start(); }
);
