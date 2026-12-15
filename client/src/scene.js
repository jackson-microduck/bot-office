import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { markerKind } from '../../shared/status.js';
import {
  BENCHES,
  CAFE,
  CARPETS,
  FLOORS,
  GLASS,
  LETTERS,
  OFFICE,
  SOFA,
  WALLS,
  ZONE_LABELS,
  collisionRects,
  placeBots,
} from './layout.js';
import { createNav } from './nav.js';
import { createRobot } from './robots.js';
import { matte } from './shapes.js';

// High 3/4 view. The building floats on a flat navy background and is framed
// to fit the viewport, with a little dark margin around it.

const TILT = 0.92;
const YAW = -0.52;

const US = [
  [0.12, 0.42], [0.18, 0.28], [0.28, 0.2], [0.4, 0.16], [0.52, 0.14], [0.66, 0.16],
  [0.78, 0.14], [0.9, 0.2], [0.96, 0.3], [0.94, 0.42], [0.9, 0.5], [0.84, 0.62],
  [0.78, 0.78], [0.7, 0.84], [0.58, 0.8], [0.5, 0.9], [0.46, 0.78], [0.4, 0.86],
  [0.34, 0.74], [0.24, 0.7], [0.16, 0.62], [0.1, 0.5],
];

const paints = new Map();
function paint(hex) {
  let material = paints.get(hex);
  if (!material) {
    material = matte(hex);
    paints.set(hex, material);
  }
  return material;
}

function solid(w, h, d, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint(color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeLetters(spot) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.max(180, Math.round(1024 * (spot.d / spot.w)));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = CARPETS[spot.room].ink;
  ctx.font = `800 ${Math.floor(canvas.height * 0.72)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spot.text, canvas.width / 2, canvas.height * 0.54);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(spot.w, spot.d),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(spot.x, 0.046, spot.z);
  return mesh;
}

function hexTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = CARPETS.homework.floor;
  ctx.fillRect(0, 0, 128, 148);
  ctx.strokeStyle = '#4d97d6';
  ctx.lineWidth = 3;
  const radius = 22;
  for (let row = -1; row < 6; row += 1) {
    for (let col = -1; col < 5; col += 1) {
      const cx = col * radius * 1.75 + (row % 2 ? radius * 0.875 : 0);
      const cy = row * radius * 1.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI / 3) * i + Math.PI / 6;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function woodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? '#a86830' : '#d09254';
    ctx.fillRect(0, y, 128, 16);
    ctx.fillStyle = 'rgba(80, 40, 16, 0.28)';
    ctx.fillRect(0, y, 128, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawChart(ctx, time) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#14202c';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#d5e6f2';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('charts', 16, 32);
  for (let i = 0; i < 7; i += 1) {
    const h = 24 + (0.5 + 0.5 * Math.sin(time * 0.8 + i)) * (height - 80);
    ctx.fillStyle = i % 2 ? '#7eb6ea' : '#7dcea0';
    ctx.fillRect(24 + i * 36, height - 24 - h, 24, h);
  }
}

function drawMap(ctx) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#14202c';
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  US.forEach(([x, y], i) => {
    const px = 20 + x * (width - 40);
    const py = 24 + y * (height - 48);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = '#d5e0c4';
  ctx.fill();
  ctx.fillStyle = '#d5e6f2';
  ctx.font = '600 22px sans-serif';
  ctx.fillText('map', 16, 32);
}

const TERM_LINES = ['notes index', 'tile batch ok', 'chart buffer', 'screen idle', 'map frame', 'display only'];

function drawTerm(ctx, time) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#101c16';
  ctx.fillRect(0, 0, width, height);
  ctx.font = '20px ui-monospace, monospace';
  ctx.fillStyle = '#b7d7a4';
  const offset = Math.floor(time * 0.6) % TERM_LINES.length;
  for (let i = 0; i < 6; i += 1) {
    ctx.fillText(TERM_LINES[(offset + i) % TERM_LINES.length], 16, 36 + i * 26);
  }
}

function makeScreen(draw, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#9ec8c0',
    emissiveMap: tex,
    emissiveIntensity: 0.2,
    roughness: 0.85,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  return { mesh, ctx, tex, draw, material };
}

function drawUsage(ctx, usage, simulating) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#143322';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f4f7f2';
  ctx.textAlign = 'center';
  ctx.font = '700 42px sans-serif';
  ctx.fillText('WEEKLY USAGE', width / 2, 70);
  if (!usage) {
    ctx.font = '700 54px sans-serif';
    ctx.fillText('No data yet', width / 2, 160);
    ctx.font = '500 24px sans-serif';
    ctx.fillText('After a usage report', width / 2, 210);
    return;
  }
  if (simulating) {
    ctx.font = '700 22px sans-serif';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText('Simulation', width / 2, 108);
    ctx.fillStyle = '#f4f7f2';
  }
  ctx.font = '800 64px sans-serif';
  const percent = Math.round(usage.percentLeft * 10) / 10;
  ctx.fillText(`${percent}% left`, width / 2, simulating ? 180 : 165);
  const when = new Date(usage.resetsAt);
  const label = Number.isNaN(when.getTime())
    ? String(usage.resetsAt)
    : when.toLocaleString(undefined, { month: 'short', day: 'numeric' });
  ctx.font = '600 26px sans-serif';
  ctx.fillText(`Resets ${label}`, width / 2, simulating ? 230 : 220);
}

export function createOffice(view, labelHost) {
  const placed = placeBots();
  const nav = createNav(collisionRects(), OFFICE);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0c0f1a');

  const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 220);
  function homeTarget() {
    const narrow = (view.clientWidth || 1200) < 700;
    return new THREE.Vector3(OFFICE.cx, narrow ? 3.2 : 0.4, OFFICE.cz);
  }
  const corners = [];
  for (const x of [OFFICE.x - 0.15, OFFICE.x + OFFICE.w + 0.15]) {
    for (const z of [OFFICE.z - 0.15, OFFICE.z + OFFICE.d + 0.15]) {
      corners.push(new THREE.Vector3(x, -0.4, z));
      corners.push(new THREE.Vector3(x, 1.25, z));
    }
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  view.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.style.position = 'absolute';
  labels.domElement.style.inset = '0';
  labels.domElement.style.pointerEvents = 'none';
  labelHost.appendChild(labels.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(homeTarget());
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.35;
  controls.minPolarAngle = 0.28;
  controls.maxPolarAngle = 1.18;
  controls.minDistance = 6;
  controls.maxDistance = 90;

  const hemi = new THREE.HemisphereLight('#f4f7ff', '#cbb89a', 0.92);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff8ee', 1.2);
  sun.position.set(OFFICE.cx - 10, 26, OFFICE.cz + 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.0004;
  sun.target.position.set(OFFICE.cx, 0, OFFICE.cz);
  scene.add(sun);
  scene.add(sun.target);

  const roomLights = [];
  for (const spot of [
    [7, 4],
    [7, 13],
    [18, 4],
    [27, 4],
    [22, 14],
  ]) {
    const light = new THREE.PointLight('#d7e6ff', 0, 11, 2);
    light.position.set(spot[0], 2.2, spot[1]);
    scene.add(light);
    roomLights.push(light);
  }

  const glows = [];
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#b9ddff',
    emissive: '#8ec8ff',
    emissiveIntensity: 0.22,
    roughness: 0.4,
    metalness: 0,
  });
  glows.push({ mat: screenMat, day: 0.22, night: 0.9 });

  const slab = solid(OFFICE.w + 0.4, 0.36, OFFICE.d + 0.4, '#6a5946');
  slab.position.set(OFFICE.cx, -0.2, OFFICE.cz);
  scene.add(slab);

  const hex = hexTexture();
  hex.repeat.set(FLOORS.find((f) => f.id === 'homework').w / 2.2, FLOORS.find((f) => f.id === 'homework').d / 2.4);
  for (const spec of FLOORS) {
    const material = spec.id === 'homework'
      ? new THREE.MeshStandardMaterial({ map: hex, roughness: 1, metalness: 0 })
      : paint(CARPETS[spec.id].floor);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.d), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(spec.x, 0.02, spec.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const wood = woodTexture();
  wood.repeat.set(3.2, 2.2);
  const woodFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 4.5),
    new THREE.MeshStandardMaterial({ map: wood, roughness: 1, metalness: 0 }),
  );
  woodFloor.rotation.x = -Math.PI / 2;
  woodFloor.position.set(27.7, 0.028, 14.35);
  woodFloor.receiveShadow = true;
  scene.add(woodFloor);

  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 2.45), paint('#7a2436'));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(17.2, 0.032, 15.15);
  rug.receiveShadow = true;
  scene.add(rug);

  const wallBody = paint('#cbb89a');
  const wallCap = paint('#e7d8be');
  for (const spec of WALLS) {
    const h = spec.h;
    const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, h * 0.82, spec.d), wallBody);
    body.position.set(spec.x, h * 0.41, spec.z);
    body.castShadow = true;
    body.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.03, h * 0.18, spec.d + 0.03), wallCap);
    cap.position.set(spec.x, h * 0.91, spec.z);
    cap.castShadow = true;
    scene.add(body, cap);
  }

  for (const spot of LETTERS) scene.add(makeLetters(spot));

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#c5e6f8',
    transparent: true,
    opacity: 0.4,
    roughness: 0.06,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const frameMat = paint('#d9c7aa');
  const depth = GLASS.z1 - GLASS.z0;
  const midZ = (GLASS.z0 + GLASS.z1) / 2;
  const west = new THREE.Mesh(new THREE.PlaneGeometry(depth, 1.2), glassMat);
  west.position.set(GLASS.x0, 0.62, midZ);
  west.rotation.y = Math.PI / 2;
  const east = new THREE.Mesh(new THREE.PlaneGeometry(depth, 1.2), glassMat);
  east.position.set(GLASS.x1, 0.62, midZ);
  east.rotation.y = Math.PI / 2;
  const southLeftW = GLASS.doorX0 - GLASS.x0;
  const southRightW = GLASS.x1 - GLASS.doorX1;
  const southLeft = new THREE.Mesh(new THREE.PlaneGeometry(southLeftW, 1.2), glassMat);
  southLeft.position.set(GLASS.x0 + southLeftW / 2, 0.62, GLASS.z1);
  const southRight = new THREE.Mesh(new THREE.PlaneGeometry(southRightW, 1.2), glassMat);
  southRight.position.set(GLASS.doorX1 + southRightW / 2, 0.62, GLASS.z1);
  scene.add(west, east, southLeft, southRight);
  for (const spec of [
    [GLASS.x0, 0.62, midZ, 0.07, 1.24, depth],
    [GLASS.x1, 0.62, midZ, 0.07, 1.24, depth],
    [(GLASS.x0 + GLASS.doorX0) / 2, 0.62, GLASS.z1, southLeftW, 1.24, 0.07],
    [(GLASS.doorX1 + GLASS.x1) / 2, 0.62, GLASS.z1, southRightW, 1.24, 0.07],
    [(GLASS.doorX0 + GLASS.doorX1) / 2, 1.16, GLASS.z1, GLASS.doorX1 - GLASS.doorX0, 0.1, 0.08],
  ]) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(spec[3], spec[4], spec[5]), frameMat);
    piece.position.set(spec[0], spec[1], spec[2]);
    scene.add(piece);
  }

  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 80;
  const plateCtx = plateCanvas.getContext('2d');
  plateCtx.fillStyle = '#f4efe6';
  plateCtx.fillRect(0, 0, 256, 80);
  plateCtx.fillStyle = '#4c2038';
  plateCtx.font = '700 42px sans-serif';
  plateCtx.textAlign = 'center';
  plateCtx.textBaseline = 'middle';
  plateCtx.fillText('OSMO', 128, 42);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.22), new THREE.MeshBasicMaterial({ map: plateTex }));
  plate.position.set((GLASS.doorX0 + GLASS.doorX1) / 2, 0.95, GLASS.z1 + 0.06);
  scene.add(plate);

  const lockBody = solid(0.14, 0.12, 0.05, '#2a2e38');
  lockBody.position.set(GLASS.doorX1 + 0.28, 0.62, GLASS.z1 + 0.08);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12, Math.PI), paint('#e4e8f0'));
  shackle.position.set(GLASS.doorX1 + 0.28, 0.72, GLASS.z1 + 0.08);
  scene.add(lockBody, shackle);

  const guest = solid(1.45, 0.08, 0.36, '#c49a6a');
  guest.position.set(18.05, 0.32, 5.55);
  const guestLegL = solid(0.06, 0.28, 0.28, '#6b4a30');
  guestLegL.position.set(17.5, 0.14, 5.55);
  const guestLegR = solid(0.06, 0.28, 0.28, '#6b4a30');
  guestLegR.position.set(18.6, 0.14, 5.55);
  scene.add(guest, guestLegL, guestLegR);

  function windowStrip(x, z, w) {
    const frame = solid(w, 0.32, 0.04, '#2a3038');
    frame.position.set(x, 0.72, z);
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#16324e',
      emissive: '#79b7e4',
      emissiveIntensity: 0.28,
      roughness: 0.45,
      metalness: 0,
    });
    glows.push({ mat: glowMat, day: 0.28, night: 0.95 });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, 0.22), glowMat);
    pane.position.set(x, 0.72, z + 0.03);
    scene.add(frame, pane);
  }
  windowStrip(4.2, 0.38, 3.2);
  windowStrip(9.4, 0.38, 3.2);
  windowStrip(26.2, 0.38, 2.6);
  windowStrip(29.6, 0.38, 2.2);

  for (const spec of BENCHES) {
    const group = new THREE.Group();
    const pad = solid(spec.w, 0.07, 0.32, CARPETS[spec.room].floor);
    pad.position.y = 0.32;
    const plank = solid(spec.w, 0.05, 0.36, '#8d5a32');
    plank.position.y = 0.26;
    const back = solid(spec.w, 0.2, 0.05, '#8d5a32');
    back.position.set(0, 0.42, -0.14);
    group.add(pad, plank, back);
    for (const side of [-1, 1]) {
      const leg = solid(0.05, 0.24, 0.26, '#5c3b22');
      leg.position.set(side * (spec.w * 0.36), 0.12, 0);
      group.add(leg);
    }
    group.position.set(spec.cx, 0, spec.z - 0.32);
    scene.add(group);
  }

  function addChair(x, z, rot, color) {
    const group = new THREE.Group();
    const cushion = paint(color);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), cushion);
    seat.position.y = 0.32;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.045), cushion);
    back.position.set(0, 0.48, -0.16);
    back.castShadow = true;
    group.add(seat, back);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.04), paint('#14161c'));
      leg.position.set(dx * 0.14, 0.15, dz * 0.14);
      group.add(leg);
    }
    group.position.set(x, 0, z);
    group.rotation.y = rot || 0;
    scene.add(group);
  }

  function addDesk(spot, wide) {
    const topW = wide ? 1.36 : 1.14;
    const x = spot.x;
    const z = spot.z + 0.7;
    const top = solid(topW, 0.06, 0.5, '#f3f5f7');
    top.position.set(x, 0.54, z);
    scene.add(top);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = solid(0.045, 0.5, 0.045, '#1a1c22');
      leg.position.set(x + dx * (topW * 0.42), 0.25, z + dz * 0.18);
      scene.add(leg);
    }
    for (const side of [-1, 1]) {
      const mx = x + side * (wide ? 0.3 : 0.24);
      const mz = z - 0.08;
      const bezel = solid(0.38, 0.26, 0.03, '#17191e');
      bezel.position.set(mx, 0.8, mz);
      scene.add(bezel);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), screenMat);
      screen.position.set(mx, 0.8, mz - 0.02);
      screen.rotation.y = Math.PI;
      scene.add(screen);
    }
    addChair(spot.x, spot.z, spot.face || 0, '#1c1e24');
  }

  function addSofa(spec) {
    const group = new THREE.Group();
    const length = 0.72 * spec.seats;
    const fabric = paint(spec.color);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.58), fabric);
    seat.position.y = 0.28;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(length, 0.32, 0.1), fabric);
    back.position.set(0, 0.48, -0.24);
    back.castShadow = true;
    group.add(seat, back);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.58), fabric);
      arm.position.set(side * (length / 2 - 0.02), 0.38, 0);
      arm.castShadow = true;
      group.add(arm);
    }
    group.position.set(spec.x, 0, spec.z);
    group.rotation.y = spec.rot;
    scene.add(group);
  }

  function addCafe(spec) {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.045, 18), paint('#f7f7f5'));
    top.position.set(spec.x, 0.56, spec.z);
    top.castShadow = true;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.52, 10), paint('#f4f4f2'));
    leg.position.set(spec.x, 0.26, spec.z);
    scene.add(top, leg);
  }

  for (const spec of SOFA) addSofa(spec);
  for (const spec of CAFE) addCafe(spec);

  const table = solid(0.7, 0.05, 0.42, '#f7f4ee');
  table.position.set(17.2, 0.3, 15.15);
  const sheet = solid(0.4, 0.012, 0.26, '#ffffff');
  sheet.position.set(17.2, 0.34, 15.15);
  scene.add(table, sheet);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = solid(0.04, 0.26, 0.04, '#6b5344');
    leg.position.set(17.2 + dx * 0.28, 0.13, 15.15 + dz * 0.16);
    scene.add(leg);
  }

  const screenRigs = [];
  [drawChart, drawMap, drawTerm].forEach((draw, index) => {
    const x = 3.1 + index * 3.35;
    const frame = solid(1.7, 1.02, 0.06, '#1c2430');
    frame.position.set(x, 0.72, 8.66);
    scene.add(frame);
    const rig = makeScreen(draw, 1.52, 0.86);
    rig.mesh.position.set(x, 0.72, 8.7);
    scene.add(rig.mesh);
    glows.push({ mat: rig.material, day: 0.2, night: 0.7 });
    screenRigs.push(rig);
  });

  const leds = [];
  for (const z of [2.15, 3.35]) {
    const rack = solid(0.4, 1.02, 0.26, '#232830');
    rack.position.set(30.55, 0.51, z);
    scene.add(rack);
    for (let i = 0; i < 4; i += 1) {
      const on = i % 2 === 0;
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        matte(on ? '#9dffa8' : '#8eb6ff', {
          emissive: on ? '#9dffa8' : '#8eb6ff',
          emissiveIntensity: 0.5,
        }),
      );
      led.position.set(30.55, 0.22 + i * 0.2, z + 0.14);
      scene.add(led);
      leds.push(led);
    }
  }

  function plant(x, z, scale = 0.65) {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * scale, 0.08 * scale, 0.14 * scale, 8),
      paint('#b4532a'),
    );
    pot.position.set(x, 0.07 * scale, z);
    pot.castShadow = true;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 10, 8), paint('#2f8a3e'));
    leaf.position.set(x, 0.26 * scale, z);
    leaf.scale.y = 0.82;
    leaf.castShadow = true;
    scene.add(pot, leaf);
  }
  for (const [x, z, scale] of [
    [1.05, 1.15, 0.7],
    [13.1, 1.2, 0.6],
    [1.05, 16.15, 0.7],
    [12.9, 16.15, 0.55],
    [31.05, 1.25, 0.6],
    [15.7, 16.25, 0.55],
    [24.4, 16.2, 0.6],
    [19.6, 1.35, 0.5],
  ]) {
    plant(x, z, scale);
  }

  const usageCanvas = document.createElement('canvas');
  usageCanvas.width = 640;
  usageCanvas.height = 280;
  const usageCtx = usageCanvas.getContext('2d');
  const usageTex = new THREE.CanvasTexture(usageCanvas);
  usageTex.colorSpace = THREE.SRGBColorSpace;
  const usageBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.05),
    new THREE.MeshBasicMaterial({ map: usageTex }),
  );
  usageBoard.position.set(6.5, 1.15, 0.42);
  scene.add(usageBoard);
  const usageFrame = solid(2.75, 1.18, 0.06, '#102418');
  usageFrame.position.set(6.5, 1.15, 0.36);
  scene.add(usageFrame);
  drawUsage(usageCtx, null, false);
  usageTex.needsUpdate = true;

  const zoneLabels = [];
  for (const zone of ZONE_LABELS) {
    const el = document.createElement('div');
    el.className = 'room-pill';
    el.style.display = 'none';
    const dot = document.createElement('i');
    dot.style.background = zone.dot;
    const text = document.createElement('span');
    text.textContent = zone.text;
    el.append(dot, text);
    const obj = new CSS2DObject(el);
    obj.position.set(zone.x, 1.45, zone.z);
    scene.add(obj);
    zoneLabels.push(obj);
  }

  const robots = new Map();
  for (const bot of placed) {
    addDesk(bot.desk, bot.roomLead || bot.lead);
    if (bot.seat.seat === 'cafe') addChair(bot.seat.x, bot.seat.z, bot.seat.face, '#2c6fd6');
    else if (bot.seat.seat === 'chair') addChair(bot.seat.x, bot.seat.z, bot.seat.face, bot.seat.color || '#24262e');
    const robot = createRobot(bot, nav);
    scene.add(robot.group);
    robots.set(bot.id, robot);
  }

  const motions = new Map();
  const homeFlag = new Set();

  function sync(list) {
    const byId = new Map(list.map((row) => [row.id, row]));
    for (const robot of robots.values()) {
      const viewState = byId.get(robot.id) || {
        status: 'idle',
        unknown: true,
        stale: false,
        text: '',
        handoffTo: null,
        updatedAt: null,
      };
      let motion = motions.get(robot.id);
      if (viewState.status === 'done' && viewState.handoffTo) {
        if (!motion || motion.updatedAt !== viewState.updatedAt) {
          motion = { phase: 'deliver', updatedAt: viewState.updatedAt, targetId: viewState.handoffTo };
          motions.set(robot.id, motion);
        }
      } else if (motion) {
        motions.delete(robot.id);
        motion = null;
      }
      if (motion?.phase === 'deliver') {
        const target = robots.get(motion.targetId);
        const dist = Math.hypot(
          robot.group.position.x - target.bot.desk.x,
          robot.group.position.z - target.bot.desk.z,
        );
        if (robot.path && robot.pathIndex >= robot.path.length && dist < 0.5) motion.phase = 'return';
      } else if (motion?.phase === 'return') {
        const dist = Math.hypot(
          robot.group.position.x - robot.bot.seat.x,
          robot.group.position.z - robot.bot.seat.z,
        );
        if (robot.path && robot.pathIndex >= robot.path.length && dist < 0.5 && homeFlag.has(robot.id)) {
          motions.delete(robot.id);
          motion = null;
        }
      }

      let spot = robot.bot.seat;
      let sit = true;
      let type = false;
      let carry = false;
      let home = false;
      if (motion?.phase === 'deliver') {
        spot = robots.get(motion.targetId).bot.desk;
        sit = false;
        carry = true;
      } else if (motion?.phase === 'return') {
        spot = robot.bot.seat;
        home = true;
      } else if (viewState.status === 'waiting') {
        spot = robot.bot.bench;
      } else if (viewState.status === 'error' || viewState.status === 'started' || viewState.status === 'milestone') {
        spot = robot.bot.desk;
        type = viewState.status === 'started' || viewState.status === 'milestone';
      }
      if (home) homeFlag.add(robot.id);
      else homeFlag.delete(robot.id);
      robot.setGoal(spot, { sit, type, carry, marker: markerKind(viewState) });
    }
  }

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.06, 0.35, 0.88);
  composer.addPass(bloom);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let mode = 'day';
  let rotateOn = true;
  let cleanOn = false;
  let userMoved = false;
  let glide = null;
  let distances = { home: 30, clean: 46 };
  let running = true;
  const clock = new THREE.Clock();

  function poseFor(distance, target) {
    const cosT = Math.cos(TILT);
    return new THREE.Vector3(
      target.x + Math.sin(YAW) * cosT * distance,
      target.y + Math.sin(TILT) * distance,
      target.z + Math.cos(YAW) * cosT * distance,
    );
  }

  function coverage(distance, target) {
    camera.position.copy(poseFor(distance, target));
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    let maxN = 0;
    for (const corner of corners) {
      const projected = corner.clone().project(camera);
      maxN = Math.max(maxN, Math.abs(projected.x), Math.abs(projected.y));
    }
    return maxN;
  }

  function solve(margin) {
    let lo = 8;
    let hi = 80;
    for (let i = 0; i < 16; i += 1) {
      const mid = (lo + hi) / 2;
      if (coverage(mid, homeTarget()) > margin) lo = mid;
      else hi = mid;
    }
    return hi;
  }

  function showZones(on) {
    for (const label of zoneLabels) label.element.style.display = on ? 'flex' : 'none';
  }

  function snap(distance) {
    const target = homeTarget();
    controls.target.copy(target);
    camera.position.copy(poseFor(distance, target));
    controls.update();
  }

  function glideTo(distance, target = homeTarget()) {
    glide = {
      fromPos: camera.position.clone(),
      toPos: poseFor(distance, target),
      fromTarget: controls.target.clone(),
      toTarget: target.clone(),
      t: 0,
    };
  }

  function resize() {
    const width = view.clientWidth || window.innerWidth;
    const height = view.clientHeight || window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(window.devicePixelRatio || 1);
    composer.setSize(width, height);
    labels.setSize(width, height);
    if (width < 2 || height < 2) return;
    const narrow = width < 700;
    distances = {
      home: solve(narrow ? 0.9 : 0.82),
      clean: solve(narrow ? 0.58 : 0.46),
    };
    if (!userMoved && !glide) snap(cleanOn ? distances.clean : distances.home);
  }

  function applyMode(next) {
    mode = next === 'evening' || next === 'night' ? next : 'day';
    const night = mode === 'night';
    const evening = mode === 'evening';
    scene.background.set(night ? '#070910' : evening ? '#120e16' : '#0c0f1a');
    hemi.intensity = night ? 0.18 : evening ? 0.48 : 0.95;
    hemi.color.set(night ? '#7d8eae' : evening ? '#ffc39a' : '#f4f7ff');
    hemi.groundColor.set(night ? '#1a140e' : evening ? '#c47a48' : '#cbb89a');
    sun.intensity = night ? 0.05 : evening ? 0.6 : 1.22;
    sun.color.set(night ? '#9eb0c8' : evening ? '#ffb15a' : '#fff8ee');
    for (const light of roomLights) {
      light.intensity = night ? 2.1 : evening ? 0.45 : 0;
      light.color.set(evening && !night ? '#ffb36a' : '#d5e4ff');
    }
    for (const glow of glows) {
      glow.mat.emissiveIntensity = night ? glow.night : evening ? (glow.day + glow.night) * 0.45 : glow.day;
    }
    document.body.dataset.time = mode;
    document.body.classList.toggle('night', night);
  }

  controls.addEventListener('start', () => {
    userMoved = true;
    glide = null;
  });

  function animate() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / 0.7);
      const eased = 1 - (1 - glide.t) ** 3;
      camera.position.lerpVectors(glide.fromPos, glide.toPos, eased);
      controls.target.lerpVectors(glide.fromTarget, glide.toTarget, eased);
      if (glide.t >= 1) glide = null;
    }
    controls.autoRotate = rotateOn && !glide;
    controls.update();
    for (const robot of robots.values()) robot.update(dt, time);
    for (const rig of screenRigs) {
      rig.draw(rig.ctx, time);
      rig.tex.needsUpdate = true;
    }
    leds.forEach((led, index) => {
      const blink = 0.5 + 0.5 * Math.sin(time * 3.2 + index * 1.3);
      led.material.emissiveIntensity = 0.15 + blink * 0.7;
    });
    composer.render();
    labels.render(scene, camera);
    requestAnimationFrame(animate);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(view);
  resize();
  applyMode('day');
  requestAnimationFrame(animate);

  function project(id) {
    const robot = robots.get(id);
    if (!robot) return null;
    const point = robot.group.position.clone();
    point.y = 1.15;
    point.project(camera);
    const width = view.clientWidth || window.innerWidth;
    const height = view.clientHeight || window.innerHeight;
    return {
      x: (point.x * 0.5 + 0.5) * width,
      y: (-point.y * 0.5 + 0.5) * height,
    };
  }

  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = null;
    let bestDistance = rect.width < 800 ? 36 : 28;
    for (const robot of robots.values()) {
      const spot = project(robot.id);
      if (!spot) continue;
      const distance = Math.hypot(spot.x - x, spot.y - y);
      if (distance < bestDistance) {
        best = robot.id;
        bestDistance = distance;
      }
    }
    if (best) return best;
    pointer.x = (x / rect.width) * 2 - 1;
    pointer.y = -(y / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...robots.values()].map((robot) => robot.group), true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData?.botId) return node.userData.botId;
        node = node.parent;
      }
    }
    return null;
  }

  return {
    placed,
    resize,
    sync,
    project,
    pick,
    setFullName(id) {
      for (const robot of robots.values()) robot.setFullName(robot.id === id);
    },
    setTime(next) {
      applyMode(next);
    },
    setNight(on) {
      applyMode(on ? 'night' : 'day');
    },
    get night() {
      return mode === 'night';
    },
    setRotate(on) {
      rotateOn = Boolean(on);
      controls.autoRotate = rotateOn && !glide;
      controls.enableRotate = rotateOn;
    },
    setLocked(on) {
      rotateOn = !on;
      controls.autoRotate = rotateOn && !glide;
      controls.enableRotate = rotateOn;
    },
    resetView() {
      cleanOn = false;
      userMoved = false;
      showZones(false);
      glideTo(distances.home);
    },
    setClean(on) {
      cleanOn = Boolean(on);
      userMoved = false;
      showZones(cleanOn);
      glideTo(cleanOn ? distances.clean : distances.home);
    },
    focus(id) {
      const robot = robots.get(id);
      if (!robot) return;
      const target = new THREE.Vector3(robot.group.position.x, 0.45, robot.group.position.z);
      const offset = camera.position.clone().sub(controls.target);
      const length = Math.max(8, offset.length());
      const dir = offset.lengthSq() > 0.001 ? offset.normalize() : new THREE.Vector3(0.2, 0.7, 0.7).normalize();
      glide = {
        fromPos: camera.position.clone(),
        toPos: target.clone().add(dir.multiplyScalar(length)),
        fromTarget: controls.target.clone(),
        toTarget: target,
        t: 0,
      };
      userMoved = true;
    },
    setUsage(usage, simulating) {
      drawUsage(usageCtx, usage, simulating);
      usageTex.needsUpdate = true;
    },
    positions() {
      return [...robots.values()].map((robot) => ({
        id: robot.id,
        x: robot.group.position.x,
        y: robot.group.position.y,
        z: robot.group.position.z,
      }));
    },
    dispose() {
      running = false;
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    },
  };
}
