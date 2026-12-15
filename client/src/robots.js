import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { colorHex } from '../../shared/team.js';
import { buildShape, matte, isDark } from './shapes.js';

const STAND_Y = 0.78;
const SIT_Y = 0.6;
const SIT_LEG = 1.15;

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (channel) => Math.max(0, Math.min(255, Math.round(channel * amount)));
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function leg(x, material) {
  const pivot = new THREE.Group();
  pivot.position.set(x, 0.42, 0);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.13), material);
  mesh.position.y = -0.19;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

function arm(x, material) {
  const pivot = new THREE.Group();
  pivot.position.set(x, 0.16, -0.02);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.1), material);
  mesh.position.y = -0.14;
  mesh.castShadow = true;
  pivot.add(mesh);
  return pivot;
}

export function createRobot(bot, nav) {
  const hex = colorHex(bot.color);
  const limb = matte(shade(hex, isDark(hex) ? 1.35 : 0.78));
  const group = new THREE.Group();
  group.position.set(bot.seat.x, 0, bot.seat.z);

  const leftLeg = leg(-0.14, limb);
  const rightLeg = leg(0.14, limb);
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = SIT_Y;
  const shape = buildShape(bot.shape, hex);
  torso.add(shape);
  const leftArm = arm(-0.42, limb);
  const rightArm = arm(0.42, limb);
  torso.add(leftArm, rightArm);

  const envelope = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.05), matte('#f0e2b8'));
  paper.castShadow = true;
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.055), matte('#c4a56a'));
  flap.position.y = 0.04;
  envelope.add(paper, flap);
  envelope.position.set(0.22, -0.16, 0.32);
  envelope.visible = false;
  torso.add(envelope);
  group.add(torso);

  const tag = document.createElement('div');
  tag.className = 'tag';
  const circle = document.createElement('span');
  circle.className = 'status-circle clear';
  const tagName = document.createElement('span');
  tagName.className = 'tag-name';
  tagName.textContent = bot.short;
  const mail = document.createElement('span');
  mail.className = 'tag-mail';
  mail.textContent = '✉';
  tag.append(circle, tagName, mail);
  const tagObj = new CSS2DObject(tag);
  // Nearby bots get different tag heights so the pills stay readable.
  let salt = 0;
  for (let i = 0; i < bot.id.length; i += 1) salt = (salt + bot.id.charCodeAt(i) * (i + 2)) % 64;
  const slot = salt % 3;
  tagObj.position.set((slot - 1) * 0.12, 0.68 + slot * 0.42, 0);
  torso.add(tagObj);

  group.traverse((child) => {
    if (child.isMesh) child.userData.botId = bot.id;
  });
  group.userData.botId = bot.id;

  const robot = {
    id: bot.id,
    bot,
    group,
    goalKey: '',
    path: null,
    pathIndex: 0,
    speed: 6.5,
    sitWhenArrived: true,
    typeWhenArrived: false,
    carrying: false,
    marker: 'clear',
    face: 0,
    showFull: false,
    tag,
    circle,
    tagName,
    mail,
    envelope,
  };

  function applyPose(pose, time) {
    if (pose === 'walk') {
      const swing = Math.sin(time * 8);
      leftLeg.rotation.x = swing * 0.55;
      rightLeg.rotation.x = -swing * 0.55;
      leftArm.rotation.x = -swing * 0.35;
      rightArm.rotation.x = swing * 0.35;
      torso.position.y = STAND_Y;
      return;
    }
    if (pose === 'type') {
      const swing = Math.sin(time * 6);
      leftLeg.rotation.x = SIT_LEG;
      rightLeg.rotation.x = SIT_LEG;
      leftArm.rotation.x = -0.55 + swing * 0.18;
      rightArm.rotation.x = -0.5 - swing * 0.18;
      torso.position.y = SIT_Y;
      return;
    }
    // Idle sit and error sit stay perfectly still. No bob.
    leftLeg.rotation.x = pose === 'sit' ? SIT_LEG : 0;
    rightLeg.rotation.x = pose === 'sit' ? SIT_LEG : 0;
    leftArm.rotation.x = pose === 'sit' ? -0.12 : 0;
    rightArm.rotation.x = pose === 'sit' ? -0.12 : 0;
    torso.position.y = pose === 'sit' ? SIT_Y : STAND_Y;
  }

  function advance(dt) {
    if (!robot.path || robot.pathIndex >= robot.path.length) return false;
    const target = robot.path[robot.pathIndex];
    const dx = target.x - group.position.x;
    const dz = target.z - group.position.z;
    const dist = Math.hypot(dx, dz);
    const step = robot.speed * dt;
    if (dist <= step || dist < 0.02) {
      group.position.x = target.x;
      group.position.z = target.z;
      robot.pathIndex += 1;
      if (robot.pathIndex >= robot.path.length) {
        group.rotation.y = robot.face || 0;
        return false;
      }
      return true;
    }
    group.position.x += (dx / dist) * step;
    group.position.z += (dz / dist) * step;
    group.rotation.y = Math.atan2(dx, dz);
    return true;
  }

  robot.setGoal = (spot, opts) => {
    const key = [
      spot.x.toFixed(2),
      spot.z.toFixed(2),
      opts.sit ? 's' : 'u',
      opts.type ? 't' : '',
      opts.carry ? 'c' : '',
      opts.marker || '',
    ].join('|');
    robot.sitWhenArrived = Boolean(opts.sit);
    robot.typeWhenArrived = Boolean(opts.type);
    robot.carrying = Boolean(opts.carry);
    robot.marker = opts.marker || null;
    robot.face = spot.face || 0;
    if (key === robot.goalKey) return;
    robot.goalKey = key;
    robot.path = nav.findPath(group.position.x, group.position.z, spot.x, spot.z);
    robot.pathIndex = 0;
  };

  robot.setFullName = (on) => {
    robot.showFull = on;
  };

  robot.update = (dt, time) => {
    const moving = advance(dt);
    let pose = 'stand';
    if (moving) pose = 'walk';
    else if (robot.sitWhenArrived && robot.typeWhenArrived) pose = 'type';
    else if (robot.sitWhenArrived) pose = 'sit';
    applyPose(pose, time);
    envelope.visible = robot.carrying && moving;
    tagName.textContent = robot.showFull ? bot.name : bot.short;
    tag.classList.toggle('hot', robot.showFull);
    const kind = robot.marker || 'clear';
    circle.className = `status-circle ${kind}`;
    circle.textContent = kind === 'error' ? '!' : '';
    mail.hidden = !(robot.carrying && moving);
  };

  // Start already seated in the lounge, still.
  applyPose('sit', 0);
  group.rotation.y = bot.seat.face || 0;
  robot.goalKey = `${bot.seat.x.toFixed(2)}|${bot.seat.z.toFixed(2)}|s||clear`;

  return robot;
}
