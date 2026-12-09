import * as THREE from 'three';

// Ruta cerrada en tierra firme, delante de la poza. Coordenadas Y-up de Three.js.
// GUIA: TRAYECTORIA ELÍPTICA: radios X/Z y desplazamiento del centro en Z.
const RX = 4.3, RZ = 1.55, CZ = 7.35;
const TAU = Math.PI * 2;
const SPEED = 1.05;
// GUIA: SENO Y COSENO: calculan la posición del personaje sobre la elipse.
export function routePoint(angle) {
  return { x: RX * Math.sin(angle), z: CZ - RZ * Math.cos(angle) };
}
// GUIA: ALTURA: aproxima las ondulaciones del terreno de la escena procedural.
export function terrainHeight(x, z) {
  return Math.sin(x * .5) * Math.cos(z * .4) * .18;
}
// GUIA: CORREDOR: comprueba puntos de la ruta para despejar vegetación cercana.
export function isNearExplorerPath(x, z, clearance = 1.4) {
  for (let i = 0; i < 80; i++) {
    const p = routePoint(i * TAU / 80);
    if (Math.hypot(p.x - x, p.z - z) < clearance) return true;
  }
  return false;
}
// GUIA: VELOCIDAD: usa la longitud de la tangente de la elipse para mantener una marcha aproximadamente uniforme.
export function advanceAngle(angle, dt) {
  const tangentLength = Math.hypot(RX * Math.cos(angle), RZ * Math.sin(angle));
  return (angle + SPEED * dt / tangentLength) % TAU;
}
// GUIA: CICLO DE PASO: 60% de apoyo y 40% de avance del pie; el seno determina su elevación durante el avance.
export function footTarget(phase) {
  const p = ((phase % 1) + 1) % 1;
  if (p < .60) return { z: .31 - .62 * p / .60, lift: 0 };
  const swing = (p - .60) / .40;
  return { z: -.31 + .62 * (swing * swing * (3 - 2 * swing)), lift: .15 * Math.sin(Math.PI * swing) };
}

// Modelo original low-poly: jerarquía de articulaciones, no requiere texturas ni GLB externo.
export function createExplorer() {
  // GUIA: MODELO LOW POLY: un grupo principal contiene el personaje completo; sus partes usan primitivas y materiales de color.
  const root = new THREE.Group(); root.name = 'Explorer';
  const material = color => new THREE.MeshStandardMaterial({ color, roughness: .82 });
  const shirt = material(0xc29a58), pants = material(0x46584a), boot = material(0x30251c);
  const skin = material(0xc78f65), hat = material(0x806339), pack = material(0x9c5629);
  const belt = material(0x3c3026), hair = material(0x30251b);
  // GUIA: MALLA: crea una pieza geométrica, la posiciona y configura sus sombras.
  function part(parent, geometry, mat, x, y, z) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  }
  const sphere = (parent, r, mat, x, y, z, sx=1, sy=1, sz=1) => {
    const m = part(parent, new THREE.SphereGeometry(r, 12, 8), mat, x,y,z);
    m.scale.set(sx,sy,sz); return m;
  };
  const box = (parent, w,h,d,mat,x,y,z) => part(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  // GUIA: JERARQUÍA: cada articulación es un Group; mover un padre mueve sus hijos, como rodilla y tobillo.
  const joint = (parent,x,y,z) => { const g = new THREE.Group(); g.position.set(x,y,z); parent.add(g); return g; };
  // GUIA: CADERA Y TORSO: grupos centrales del cuerpo, con ropa y mochila.
  const hips = joint(root, 0, .82, 0);
  box(hips,.36,.20,.23,pants,0,.035,0);
  const torso = joint(hips,0,.12,0);
  part(torso,new THREE.CylinderGeometry(.23,.17,.43,10),shirt,0,.22,0).scale.z=.73;
  box(torso,.35,.055,.245,belt,0,.035,0);
  box(torso,.32,.37,.17,pack,0,.22,-.19);
  for(const side of [-1,1]) box(torso,.045,.35,.035,belt,side*.13,.23,.155);
  part(torso,new THREE.CylinderGeometry(.075,.085,.10,10),skin,0,.47,0);
  // GUIA: CABEZA: esferas de pocos segmentos y cilindros para construir rostro y sombrero.
  const head = joint(torso,0,.59,0);
  sphere(head,.135,skin,0,0,0,.92,1.10,.91);
  sphere(head,.128,hair,0,.055,-.025,1,.65,.88);
  for(const side of [-1,1]) {
    sphere(head,.017,hair,side*.044,.015,.113);
    sphere(head,.035,skin,side*.12,-.005,0,.55,1,.7);
  }
  sphere(head,.032,skin,0,-.015,.129,.75,1,.85);
  part(head,new THREE.CylinderGeometry(.22,.22,.035,16),hat,0,.108,0);
  part(head,new THREE.CylinderGeometry(.115,.15,.10,12),hat,0,.17,0);
  // GUIA: EXTREMIDADES: cada pierna tiene cadera, rodilla y tobillo; cada brazo tiene hombro y codo.
  const legs=[], arms=[];
  for (const side of [-1,1]) {
    const hip=joint(hips,side*.105,0,0);
    part(hip,new THREE.CylinderGeometry(.092,.075,.40,10),pants,0,-.20,0);
    const knee=joint(hip,0,-.40,0);
    sphere(knee,.075,pants,0,0,0);
    part(knee,new THREE.CylinderGeometry(.075,.062,.41,10),pants,0,-.205,0);
    const ankle=joint(knee,0,-.41,0);
    box(ankle,.15,.15,.26,boot,0,-.025,.06);
    legs.push({hip,knee,ankle});
    const shoulder=joint(torso,side*.235,.35,0);
    part(shoulder,new THREE.CylinderGeometry(.078,.062,.26,10),shirt,0,-.13,0);
    const elbow=joint(shoulder,0,-.26,0);
    part(elbow,new THREE.CylinderGeometry(.055,.043,.23,10),skin,0,-.115,0);
    sphere(elbow,.056,skin,0,-.25,0,.85,1.05,.85);
    arms.push({shoulder,elbow,side});
  }
  let angle = 4.3, distance = 0;
  // GUIA: CINEMÁTICA INVERSA: longitudes del muslo y la parte inferior de la pierna; se usan para calcular sus ángulos.
  const L1=.40,L2=.41;
  const clamp=(x)=>Math.max(-1,Math.min(1,x));
  // GUIA: POSE: actualiza posición del cuerpo, orientación y articulaciones a partir de la distancia recorrida.
  function pose(walking) {
    const p=routePoint(angle);
    root.position.set(p.x,terrainHeight(p.x,p.z)+.012,p.z);
    // GUIA: ORIENTACIÓN: atan2 calcula la dirección tangente para que el personaje mire hacia donde avanza.
    root.rotation.y=Math.atan2(RX*Math.cos(angle),RZ*Math.sin(angle));
    // GUIA: FASE DE MARCHA: la distancia recorrida determina el ciclo de los pasos.
    const phase=distance/1.22;
    // GUIA: BALANCEO: seno y coseno simulan el movimiento periódico de cadera y torso.
    hips.position.y=.82+(walking?.025*Math.cos(phase*TAU*2):0);
    torso.rotation.z=walking?.045*Math.sin(phase*TAU):0;
    // GUIA: CINEMÁTICA INVERSA DE DOS SEGMENTOS: a partir de la posición deseada del pie calcula cadera y rodilla con la ley de cosenos.
    legs.forEach(({hip,knee,ankle},i)=>{
      // GUIA: Los pies alternan su fase media vuelta para simular pasos opuestos.
      const target=walking?footTarget(phase+i*.5):{z:0,lift:0};
      const down=hips.position.y-.103-target.lift;
      const d=Math.min(L1+L2-.001,Math.hypot(target.z,down));
      const a=Math.acos(clamp((L1*L1+d*d-L2*L2)/(2*L1*d)));
      hip.rotation.x=-Math.atan2(target.z,down)-a;
      knee.rotation.x=Math.PI-Math.acos(clamp((L1*L1+L2*L2-d*d)/(2*L1*L2)));
      // GUIA: TOBILLO: compensa las rotaciones anteriores para mantener el pie horizontal.
      ankle.rotation.x=-hip.rotation.x-knee.rotation.x;
    });
    // GUIA: BRAZOS: oscilan de forma periódica, con fases opuestas, para acompañar la marcha.
    arms.forEach(({shoulder,elbow,side},i)=>{
      shoulder.rotation.x=walking?.43*Math.cos((phase+i*.5)*TAU):0;
      shoulder.rotation.z=side*.10;
      elbow.rotation.x=-.20-(walking?.12*(1+Math.sin((phase+i*.5)*TAU)):0);
    });
  }
  pose(true);
  return { root, update(dt,walking=true) {
    // GUIA: ACTUALIZACIÓN POR FOTOGRAMA: avanza la ruta y acumula distancia solo si la marcha está activa.
    if(walking && dt>0){ angle=advanceAngle(angle,dt); distance+=SPEED*dt; }
    // Al pausar se conserva la postura para no producir un salto visual.
    if(walking) pose(true);
  }};
}
