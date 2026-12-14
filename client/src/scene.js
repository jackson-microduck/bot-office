import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ROOMS } from '../../shared/team.js';
import {
  BENCHES,
  FLOORS,
  GLASS,
  LETTERS,
  OFFICE,
  WALLS,
  collisionRects,
  placeBots,
} from './layout.js';
import { createNav } from './nav.js';
import { createRobot } from './robots.js';
import { matte } from './shapes.js';

// Pixel ratio stays at the screen's own devicePixelRatio.
// If this is ever too heavy, turn bloom and shadows off before lowering resolution.

const US = [
  [0.12, 0.42], [0.18, 0.28], [0.28, 0.2], [0.4, 0.16], [0.52, 0.14], [0.66, 0.16],
  [0.78, 0.14], [0.9, 0.2], [0.96, 0.3], [0.94, 0.42], [0.9, 0.5], [0.84, 0.62],
  [0.78, 0.78], [0.7, 0.84], [0.58, 0.8], [0.5, 0.9], [0.46, 0.78], [0.4, 0.86],
  [0.34, 0.74], [0.24, 0.7], [0.16, 0.62], [0.1, 0.5],
];

function box(w, h, d, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matte(color));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeLetters(spot, room) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.max(280, Math.round(2048 * (spot.d / spot.w)));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = room.ink;
  ctx.font = `800 ${Math.floor(canvas.height * 0.7)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spot.text, canvas.width / 2, canvas.height * 0.54);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(spot.w, spot.d),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(spot.x, 0.035, spot.z);
  mesh.renderOrder = 3;
  return mesh;
}

function drawChart(ctx, time) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#1b2833';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#d5e2ea';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('charts', 24, 40);
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const h = 40 + (0.5 + 0.5 * Math.sin(time * 0.8 + i)) * (height - 100);
    ctx.fillStyle = i % 2 ? '#7eb0d8' : '#8fce86';
    const bw = 36;
    const x = 40 + i * 56;
    ctx.fillRect(x, height - 36 - h, bw, h);
  }
}

function drawMap(ctx, time) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#1b2833';
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  US.forEach(([x, y], i) => {
    const px = 36 + x * (width - 72);
    const py = 28 + y * (height - 64);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = '#c5d4b8';
  ctx.fill();
  ctx.strokeStyle = '#1b2833';
  ctx.lineWidth = 4;
  ctx.stroke();
  const sweep = (time * 0.15) % 1;
  ctx.strokeStyle = 'rgba(126, 176, 216, 0.85)';
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, 30 + sweep * 140, 0, Math.PI * 1.3);
  ctx.stroke();
  ctx.fillStyle = '#d5e2ea';
  ctx.font = '600 28px sans-serif';
  ctx.fillText('map', 24, 40);
}

const TERM_LINES = [
  'research screen',
  'display only',
  'not a live feed',
  'tile batch ok',
  'notes index',
  'map frame ready',
  'chart buffer',
  'screen idle',
];

function drawTerm(ctx, time) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#17211c';
  ctx.fillRect(0, 0, width, height);
  ctx.font = '26px ui-monospace, monospace';
  ctx.fillStyle = '#b7c9a4';
  const offset = Math.floor(time * 0.6) % TERM_LINES.length;
  for (let i = 0; i < 8; i += 1) {
    const line = TERM_LINES[(offset + i) % TERM_LINES.length];
    ctx.fillText(line, 28, 48 + i * 32);
  }
}

function makeScreen(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#9aab9a',
    emissiveMap: tex,
    emissiveIntensity: 0.16,
    roughness: 0.9,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.85), material);
  return { mesh, ctx, tex, draw };
}

function drawUsage(ctx, usage, simulating) {
  const { width, height } = ctx.canvas;
  ctx.fillStyle = '#1d3d28';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f4f1e6';
  ctx.textAlign = 'center';
  ctx.font = '700 54px sans-serif';
  ctx.fillText('WEEKLY USAGE', width / 2, 90);
  if (simulating) {
    ctx.font = '700 32px sans-serif';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText('Simulation', width / 2, 140);
  }
  if (!usage) {
    ctx.fillStyle = '#f4f1e6';
    ctx.font = '700 72px sans-serif';
    ctx.fillText('No data yet', width / 2, simulating ? 250 : 220);
    ctx.font = '500 32px sans-serif';
    ctx.fillText('Shows up after a usage report', width / 2, simulating ? 310 : 280);
    return;
  }
  ctx.fillStyle = '#f4f1e6';
  ctx.font = '800 92px sans-serif';
  const percent = Math.round(usage.percentLeft * 10) / 10;
  ctx.fillText(`${percent}% left`, width / 2, simulating ? 250 : 220);
  const when = new Date(usage.resetsAt);
  const label = Number.isNaN(when.getTime())
    ? String(usage.resetsAt)
    : when.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  ctx.font = '600 36px sans-serif';
  ctx.fillText(`Resets ${label}`, width / 2, simulating ? 330 : 300);
}

export function createOffice(view, labelHost) {
  const placed = placeBots();
  const nav = createNav(collisionRects(), OFFICE);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d5e3ee');

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 250);
  camera.position.set(34, 28, 68);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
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
  controls.target.set(31, 0.6, 23);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI / 2.08;
  controls.minDistance = 8;
  controls.maxDistance = 100;
  controls.update();

  const hemi = new THREE.HemisphereLight('#f7fbff', '#d7d2c6', 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff6e8', 1.05);
  sun.position.set(18, 36, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -48;
  sun.shadow.camera.right = 48;
  sun.shadow.camera.top = 48;
  sun.shadow.camera.bottom = -48;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.00035;
  sun.target.position.set(31, 0, 24);
  scene.add(sun);
  scene.add(sun.target);

  const roomLights = [];
  for (const spot of [
    [20, 10],
    [16, 38],
    [52, 18],
    [40, 40],
    [31, 24],
  ]) {
    const light = new THREE.PointLight('#ffd7a8', 0, 20, 2);
    light.position.set(spot[0], 3.3, spot[1]);
    scene.add(light);
    roomLights.push(light);
  }

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    matte('#d9d4cc', { roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  scene.add(ground);

  for (const spec of FLOORS) {
    const room = ROOMS[spec.room];
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.w, spec.d), matte(room.floor, { roughness: 1 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(spec.x, 0.012, spec.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  for (const spec of WALLS) {
    const room = ROOMS[spec.room];
    const mesh = box(spec.w, spec.h, spec.d, room.wall);
    mesh.position.set(spec.x, spec.h / 2, spec.z);
    scene.add(mesh);
  }

  for (const spot of LETTERS) {
    scene.add(makeLetters(spot, ROOMS[spot.room]));
  }

  const glassMat = new THREE.MeshStandardMaterial({
    color: '#b9daf2',
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    metalness: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const frame = '#c9843a';
  const west = new THREE.Mesh(new THREE.PlaneGeometry(GLASS.z1 - GLASS.z0, 2.35), glassMat);
  west.position.set(GLASS.x0, 1.2, (GLASS.z0 + GLASS.z1) / 2);
  west.rotation.y = Math.PI / 2;
  scene.add(west);
  const southLeftW = GLASS.doorX0 - GLASS.x0;
  const southRightW = GLASS.x1 - GLASS.doorX1;
  const southLeft = new THREE.Mesh(new THREE.PlaneGeometry(southLeftW, 2.35), glassMat);
  southLeft.position.set(GLASS.x0 + southLeftW / 2, 1.2, GLASS.z1);
  scene.add(southLeft);
  const southRight = new THREE.Mesh(new THREE.PlaneGeometry(southRightW, 2.35), glassMat);
  southRight.position.set(GLASS.doorX1 + southRightW / 2, 1.2, GLASS.z1);
  scene.add(southRight);
  for (const spec of [
    [GLASS.x0, 1.2, (GLASS.z0 + GLASS.z1) / 2, 0.08, 2.4, GLASS.z1 - GLASS.z0],
    [(GLASS.x0 + GLASS.doorX0) / 2, 1.2, GLASS.z1, southLeftW, 2.4, 0.08],
    [(GLASS.doorX1 + GLASS.x1) / 2, 1.2, GLASS.z1, southRightW, 2.4, 0.08],
    [(GLASS.doorX0 + GLASS.doorX1) / 2, 2.25, GLASS.z1, GLASS.doorX1 - GLASS.doorX0, 0.12, 0.1],
  ]) {
    const piece = box(spec[3], spec[4], spec[5], frame);
    piece.position.set(spec[0], spec[1], spec[2]);
    scene.add(piece);
  }
  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 512;
  plateCanvas.height = 160;
  const plateCtx = plateCanvas.getContext('2d');
  plateCtx.fillStyle = '#f4f1e6';
  plateCtx.fillRect(0, 0, 512, 160);
  plateCtx.fillStyle = '#7a3f10';
  plateCtx.font = '700 72px sans-serif';
  plateCtx.textAlign = 'center';
  plateCtx.textBaseline = 'middle';
  plateCtx.fillText('OSMO', 256, 84);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.42),
    new THREE.MeshBasicMaterial({ map: plateTex }),
  );
  plate.position.set((GLASS.doorX0 + GLASS.doorX1) / 2, 1.85, GLASS.z1 + 0.08);
  scene.add(plate);

  for (const spec of BENCHES) {
    const room = ROOMS[spec.room];
    const width = spec.x1 - spec.x0;
    const cx = (spec.x0 + spec.x1) / 2;
    const seat = box(width, 0.1, 0.58, room.bench);
    seat.position.set(cx, 0.4, spec.z);
    scene.add(seat);
    const back = box(width, 0.38, 0.08, room.bench);
    back.position.set(cx, 0.66, spec.z - 0.24);
    scene.add(back);
    const legCount = Math.max(2, Math.round(width / 3));
    for (let i = 0; i < legCount; i += 1) {
      const lx = spec.x0 + 0.4 + ((width - 0.8) * i) / Math.max(1, legCount - 1);
      const leg = box(0.08, 0.36, 0.08, room.ink);
      leg.position.set(lx, 0.18, spec.z);
      scene.add(leg);
    }
  }

  function addDesk(spot, roomLead) {
    const wood = '#c6a67c';
    const legColor = '#6b5140';
    const x = spot.x;
    const z = spot.z - 0.98;
    const topW = roomLead ? 1.5 : 1.16;
    const top = box(topW, 0.08, 0.62, wood);
    top.position.set(x, 0.74, z);
    scene.add(top);
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const leg = box(0.07, 0.7, 0.07, legColor);
      leg.position.set(x + dx * (topW * 0.4), 0.35, z + dz * 0.24);
      scene.add(leg);
    }
    const bezel = box(0.58, 0.38, 0.05, '#2c3138');
    bezel.position.set(x, 1.02, z - 0.28);
    scene.add(bezel);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.28),
      matte('#445566', { emissive: '#6a7c8a', emissiveIntensity: 0.12 }),
    );
    screen.position.set(x, 1.02, z - 0.24);
    scene.add(screen);
    const stool = box(0.4, 0.08, 0.4, roomLead ? ROOMS.homework.bench : '#8a7562');
    stool.position.set(spot.x, 0.4, spot.z);
    scene.add(stool);
    if (roomLead) {
      const flag = box(0.08, 0.28, 0.08, ROOMS.homework.ink);
      flag.position.set(x + 0.62, 0.96, z);
      scene.add(flag);
    }
  }

  function addStool(spot, color) {
    const stool = box(0.42, 0.08, 0.42, color);
    stool.position.set(spot.x, 0.4, spot.z);
    scene.add(stool);
  }

  const screenRigs = [];
  const researchX = [5.2, 13.2, 21.2];
  const drawers = [drawChart, drawMap, drawTerm];
  researchX.forEach((x, index) => {
    const frameMesh = box(3.35, 2.15, 0.12, ROOMS.homework.ink);
    frameMesh.position.set(x, 1.7, 28.18);
    scene.add(frameMesh);
    const rig = makeScreen(drawers[index]);
    rig.mesh.position.set(x, 1.7, 28.28);
    scene.add(rig.mesh);
    screenRigs.push(rig);
  });

  const breakSign = document.createElement('canvas');
  breakSign.width = 512;
  breakSign.height = 180;
  const breakCtx = breakSign.getContext('2d');
  breakCtx.fillStyle = ROOMS.casual.wall;
  breakCtx.fillRect(0, 0, 512, 180);
  breakCtx.fillStyle = '#f4f1e6';
  breakCtx.font = '700 78px sans-serif';
  breakCtx.textAlign = 'center';
  breakCtx.textBaseline = 'middle';
  breakCtx.fillText('BREAK', 256, 94);
  const breakTex = new THREE.CanvasTexture(breakSign);
  breakTex.colorSpace = THREE.SRGBColorSpace;
  const breakLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.55),
    new THREE.MeshBasicMaterial({ map: breakTex }),
  );
  breakLabel.position.set(41.4, 1.7, 2.35);
  scene.add(breakLabel);
  const counter = box(2.2, 0.86, 0.6, '#c6a67c');
  counter.position.set(41.4, 0.43, 4.3);
  scene.add(counter);
  const machine = box(0.38, 0.42, 0.32, '#3c434c');
  machine.position.set(40.7, 1.07, 4.25);
  scene.add(machine);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.12, 10), matte('#f4f1e6'));
  cup.position.set(42.1, 0.92, 4.4);
  scene.add(cup);

  const leds = [];
  for (const z of [19.5, 23.4, 27.3]) {
    const rack = box(0.72, 1.7, 0.46, '#2c333b');
    rack.position.set(59.3, 0.85, z);
    scene.add(rack);
    for (let i = 0; i < 5; i += 1) {
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 8),
        matte(i % 2 ? '#d7c39a' : '#9dba8a', {
          emissive: i % 2 ? '#d7c39a' : '#9dba8a',
          emissiveIntensity: 0.4,
        }),
      );
      led.position.set(59.3, 0.35 + i * 0.26, z + 0.25);
      scene.add(led);
      leds.push(led);
    }
  }

  const researchLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.4),
    new THREE.MeshBasicMaterial({ color: ROOMS.homework.ink }),
  );
  // Title sits on the frame tops via a small canvas instead of a flat color block.
  const researchCanvas = document.createElement('canvas');
  researchCanvas.width = 640;
  researchCanvas.height = 120;
  const researchCtx = researchCanvas.getContext('2d');
  researchCtx.fillStyle = ROOMS.homework.ink;
  researchCtx.fillRect(0, 0, 640, 120);
  researchCtx.fillStyle = '#f4f7fb';
  researchCtx.font = '700 64px sans-serif';
  researchCtx.textAlign = 'center';
  researchCtx.textBaseline = 'middle';
  researchCtx.fillText('RESEARCH', 320, 64);
  const researchTex = new THREE.CanvasTexture(researchCanvas);
  researchTex.colorSpace = THREE.SRGBColorSpace;
  researchLabel.material = new THREE.MeshBasicMaterial({ map: researchTex });
  researchLabel.position.set(13.2, 2.95, 28.2);
  scene.add(researchLabel);

  function plant(x, z, scale = 1) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.12 * scale, 0.22 * scale, 8), matte('#b4532a'));
    pot.position.set(x, 0.11 * scale, z);
    pot.castShadow = true;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26 * scale, 10, 8), matte('#3e8c48'));
    leaf.position.set(x, 0.38 * scale, z);
    leaf.scale.y = 0.85;
    leaf.castShadow = true;
    scene.add(pot, leaf);
  }
  for (const [x, z, s] of [
    [3.2, 3.2, 1.1],
    [43.4, 16.4, 0.9],
    [2.4, 45.5, 1],
    [29.2, 45.6, 0.85],
    [46.4, 45.4, 0.95],
    [47.2, 3.4, 0.8],
    [58.4, 44.2, 1],
    [2.2, 22.5, 0.7],
  ]) {
    plant(x, z, s);
  }

  const usageCanvas = document.createElement('canvas');
  usageCanvas.width = 1024;
  usageCanvas.height = 420;
  const usageCtx = usageCanvas.getContext('2d');
  const usageTex = new THREE.CanvasTexture(usageCanvas);
  usageTex.colorSpace = THREE.SRGBColorSpace;
  const usageBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(10.5, 3.3),
    new THREE.MeshBasicMaterial({ map: usageTex }),
  );
  usageBoard.position.set(20, 1.55, 0.42);
  scene.add(usageBoard);
  const usageFrame = box(10.8, 3.55, 0.12, '#163222');
  usageFrame.position.set(20, 1.55, 0.28);
  scene.add(usageFrame);
  drawUsage(usageCtx, null, false);
  usageTex.needsUpdate = true;

  const robots = new Map();
  for (const bot of placed) {
    addDesk(bot.desk, bot.roomLead);
    addStool(bot.seat, ROOMS[bot.room].wall);
    const robot = createRobot(bot, nav);
    scene.add(robot.group);
    robots.set(bot.id, robot);
  }

  const motions = new Map();
  const homeFlag = new Set();

  function sync(list) {
    const byId = new Map(list.map((row) => [row.id, row]));
    for (const robot of robots.values()) {
      const view = byId.get(robot.id) || {
        status: 'idle',
        unknown: true,
        stale: false,
        text: '',
        handoffTo: null,
        updatedAt: null,
      };
      let motion = motions.get(robot.id);
      if (view.status === 'done' && view.handoffTo) {
        if (!motion || motion.updatedAt !== view.updatedAt) {
          motion = { phase: 'deliver', updatedAt: view.updatedAt, targetId: view.handoffTo };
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
      let marker = null;
      let home = false;
      if (motion?.phase === 'deliver') {
        spot = robots.get(motion.targetId).bot.desk;
        sit = false;
        carry = true;
      } else if (motion?.phase === 'return') {
        spot = robot.bot.seat;
        home = true;
      } else if (view.status === 'waiting') {
        spot = robot.bot.bench;
        marker = 'amber';
      } else if (view.status === 'error') {
        spot = robot.bot.desk;
        marker = 'red';
      } else if (view.status === 'started' || view.status === 'milestone') {
        spot = robot.bot.desk;
        type = true;
      }
      if (home) homeFlag.add(robot.id);
      else homeFlag.delete(robot.id);
      robot.setGoal(spot, { sit, type, carry, marker });
    }
  }

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.3, 0.92);
  composer.addPass(bloom);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let night = false;
  let running = true;
  const clock = new THREE.Clock();

  function resize() {
    const width = view.clientWidth || window.innerWidth;
    const height = view.clientHeight || window.innerHeight;
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(width, height);
    composer.setPixelRatio(window.devicePixelRatio || 1);
    composer.setSize(width, height);
    labels.setSize(width, height);
  }

  function applyNight() {
    scene.background = new THREE.Color(night ? '#141820' : '#d5e3ee');
    hemi.intensity = night ? 0.32 : 0.72;
    hemi.color.set(night ? '#93a6c4' : '#f7fbff');
    hemi.groundColor.set(night ? '#2c261e' : '#d7d2c6');
    sun.intensity = night ? 0.1 : 1.05;
    sun.color.set(night ? '#9eb0c8' : '#fff6e8');
    for (const light of roomLights) light.intensity = night ? 2.6 : 0;
    document.body.classList.toggle('night', night);
  }

  function animate() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    controls.update();
    for (const robot of robots.values()) robot.update(dt, time);
    for (const rig of screenRigs) {
      rig.draw(rig.ctx, time);
      rig.tex.needsUpdate = true;
    }
    leds.forEach((led, index) => {
      const blink = 0.5 + 0.5 * Math.sin(time * 3.2 + index * 1.3);
      led.material.emissiveIntensity = 0.15 + blink * 0.55;
    });
    composer.render();
    labels.render(scene, camera);
    requestAnimationFrame(animate);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(view);
  resize();
  applyNight();
  requestAnimationFrame(animate);

  function project(id) {
    const robot = robots.get(id);
    if (!robot) return null;
    const point = robot.group.position.clone();
    point.y = 1.3;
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
    let bestDistance = rect.width < 800 ? 64 : 48;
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
    setNight(on) {
      night = Boolean(on);
      applyNight();
    },
    get night() {
      return night;
    },
    setLocked(on) {
      controls.enabled = !on;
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
    focus(id) {
      const robot = robots.get(id);
      if (!robot) return;
      controls.target.set(robot.group.position.x, 0.8, robot.group.position.z);
    },
    dispose() {
      running = false;
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    },
  };
}
