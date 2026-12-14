import * as THREE from 'three';

// Each avatar shape is the robot's body. Materials stay matte: no metal, no shine.

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (channel) => Math.max(0, Math.min(255, Math.round(channel * amount)));
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function isDark(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.3 * r + 0.59 * g + 0.11 * b < 96;
}

export function matte(hex, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.94,
    metalness: 0,
    ...extra,
  });
}

function extrude(shape, depth) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 1,
    curveSegments: 8,
  });
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  geo.translate(
    -((box.max.x + box.min.x) / 2),
    -((box.max.y + box.min.y) / 2),
    -((box.max.z + box.min.z) / 2),
  );
  return geo;
}

function roundedRect(w, h, r) {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const radius = Math.min(r, w / 2, h / 2);
  shape.moveTo(x + radius, y);
  shape.lineTo(x + w - radius, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + radius);
  shape.lineTo(x + w, y + h - radius);
  shape.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  shape.lineTo(x + radius, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function starShape(points, outer, inner) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function teardropShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.46);
  shape.bezierCurveTo(0.4, 0.16, 0.36, -0.28, 0, -0.4);
  shape.bezierCurveTo(-0.36, -0.28, -0.4, 0.16, 0, 0.46);
  return shape;
}

function wedgeShape() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.46);
  shape.lineTo(-0.4, -0.34);
  shape.lineTo(0.4, -0.34);
  shape.closePath();
  return shape;
}

function addMesh(group, geometry, material, position) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (position) mesh.position.set(position[0], position[1], position[2]);
  group.add(mesh);
  return mesh;
}

function eyes(group, hex, z = 0.2, y = 0.06, spread = 0.13) {
  const color = isDark(hex) ? '#f2f2f2' : '#2a2a2a';
  const material = matte(color, { roughness: 1 });
  const geo = new THREE.SphereGeometry(0.045, 10, 8);
  addMesh(group, geo, material, [-spread, y, z]);
  addMesh(group, geo, material, [spread, y, z]);
}

function solid(shape, depth, material) {
  return new THREE.Mesh(extrude(shape, depth), material);
}

export function buildShape(shape, hex) {
  const group = new THREE.Group();
  const material = matte(hex);
  const dark = matte(shade(hex, 0.72));

  if (shape === 'tablet') {
    const body = solid(roundedRect(0.58, 0.78, 0.07), 0.12, material);
    body.castShadow = true;
    group.add(body);
    addMesh(group, new THREE.SphereGeometry(0.035, 8, 8), dark, [0, 0.32, 0.08]);
    eyes(group, hex, 0.1, 0.05, 0.12);
  } else if (shape === 'roundedSquare') {
    const body = solid(roundedRect(0.72, 0.72, 0.18), 0.32, material);
    body.castShadow = true;
    group.add(body);
    eyes(group, hex, 0.2, 0.06, 0.14);
  } else if (shape === 'square') {
    addMesh(group, new THREE.BoxGeometry(0.7, 0.7, 0.34), material);
    eyes(group, hex, 0.2, 0.06, 0.14);
  } else if (shape === 'hex') {
    const mesh = addMesh(group, new THREE.CylinderGeometry(0.4, 0.4, 0.32, 6), material);
    mesh.rotation.x = Math.PI / 2;
    eyes(group, hex, 0.2, 0.04, 0.13);
  } else if (shape === 'wedge') {
    const body = solid(wedgeShape(), 0.32, material);
    body.castShadow = true;
    group.add(body);
    eyes(group, hex, 0.2, 0.02, 0.1);
  } else if (shape === 'teardrop') {
    const body = solid(teardropShape(), 0.32, material);
    body.castShadow = true;
    group.add(body);
    eyes(group, hex, 0.2, 0.02, 0.1);
  } else if (shape === 'star') {
    const body = solid(starShape(5, 0.46, 0.2), 0.28, material);
    body.castShadow = true;
    group.add(body);
    eyes(group, hex, 0.18, 0.02, 0.1);
  } else if (shape === 'sparkle') {
    const body = solid(starShape(4, 0.5, 0.16), 0.26, material);
    body.castShadow = true;
    group.add(body);
    eyes(group, hex, 0.17, 0.0, 0.09);
  } else if (shape === 'house') {
    addMesh(group, new THREE.BoxGeometry(0.66, 0.46, 0.4), material, [0, -0.08, 0]);
    const roof = addMesh(group, new THREE.ConeGeometry(0.5, 0.36, 4), material, [0, 0.3, 0]);
    roof.rotation.y = Math.PI / 4;
    eyes(group, hex, 0.22, -0.08, 0.12);
  } else if (shape === 'pumpkin') {
    addMesh(group, new THREE.SphereGeometry(0.36, 18, 14), material).scale.set(1.08, 0.86, 0.92);
    addMesh(group, new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8), dark, [0, 0.36, 0]);
    eyes(group, hex, 0.3, 0.02, 0.12);
  } else if (shape === 'cloud') {
    const puffs = [
      [0, 0.05, 0, 0.28],
      [-0.24, -0.06, 0, 0.22],
      [0.24, -0.05, 0, 0.22],
      [0, 0.22, 0, 0.2],
    ];
    for (const [x, y, z, r] of puffs) {
      addMesh(group, new THREE.SphereGeometry(r, 14, 12), material, [x, y, z]);
    }
    eyes(group, hex, 0.26, 0.02, 0.1);
  } else if (shape === 'clover') {
    const leaves = [
      [0, 0.22, 0],
      [-0.2, -0.06, 0],
      [0.2, -0.06, 0],
    ];
    for (const [x, y, z] of leaves) {
      addMesh(group, new THREE.SphereGeometry(0.2, 14, 12), material, [x, y, z]);
    }
    addMesh(group, new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8), dark, [0, -0.28, 0]);
    eyes(group, hex, 0.2, 0.2, 0.08);
  } else if (shape === 'flower') {
    addMesh(group, new THREE.SphereGeometry(0.16, 12, 10), dark);
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      addMesh(group, new THREE.SphereGeometry(0.16, 12, 10), material, [
        Math.cos(angle) * 0.26,
        Math.sin(angle) * 0.26,
        0,
      ]);
    }
    eyes(group, hex, 0.18, 0.02, 0.06);
  } else {
    throw new Error(`Unknown shape ${shape}`);
  }

  // Tilt the face up a little so a high camera still sees the avatar shape.
  group.rotation.x = -0.28;
  return group;
}
