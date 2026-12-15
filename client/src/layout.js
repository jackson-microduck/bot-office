import { BOTS } from '../../shared/team.js';

// One compact building, about 32m by 17m. The camera sits on the +z side.
// Rooms share interior walls and doorways. Waiting benches are short (2–3 seats)
// and sit in the lounge just outside the lead's glass office.

export const OFFICE = { x: 0, z: 0, w: 32, d: 17, cx: 16, cz: 8.5 };

export const GLASS = {
  x0: 14.4,
  x1: 21.9,
  z0: 0.42,
  z1: 7.65,
  doorX0: 17.15,
  doorX1: 19.05,
};

// Saturated carpets. Avatar colors stay in shared/team.js.
export const CARPETS = {
  casual: { floor: '#1f8f49', ink: '#0d4a26', line: '#176e38' },
  homework: { floor: '#1d64b0', ink: '#0c3a68', line: '#164e88' },
  managing: { floor: '#e08a22', ink: '#7a4210', line: '#c47316' },
  lounge: { floor: '#d9782e', ink: '#6d3814', line: '#b85f22' },
  lead: { floor: '#4c2038', ink: '#f0d4c8', line: '#3a182c' },
  wood: { floor: '#b86a30', ink: '#6a3818', line: '#a05c28' },
  tile: { floor: '#e7e0d2', ink: '#b7ad9c', line: '#cfc6b6' },
};

const WALL_H = 1.02;

export const WALLS = [
  // Outer shell. Tan, short, one building.
  { x: 16, z: 0.14, w: 32, d: 0.28, h: 1.08 },
  { x: 16, z: 16.86, w: 32, d: 0.28, h: 1.08 },
  { x: 0.14, z: 8.5, w: 0.28, d: 17, h: 1.08 },
  { x: 31.86, z: 8.5, w: 0.28, d: 17, h: 1.08 },

  // North rooms | south rooms. Gaps are the casual door, the glass front, and the managing door.
  { x: 2.85, z: 8.5, w: 5.3, d: 0.22, h: WALL_H },
  { x: 11.05, z: 8.5, w: 6.7, d: 0.22, h: WALL_H },
  { x: 22.65, z: 8.5, w: 1.5, d: 0.22, h: WALL_H },
  { x: 30.05, z: 8.5, w: 3.5, d: 0.22, h: WALL_H },

  // Homework | lounge, with a doorway in the middle.
  { x: 14.28, z: 9.95, w: 0.22, d: 2.5, h: WALL_H },
  { x: 14.28, z: 15.45, w: 0.22, d: 2.5, h: WALL_H },
];

export const FLOORS = [
  { id: 'casual', x: 7.2, z: 4.3, w: 14.2, d: 8.2 },
  { id: 'lead', x: 18.15, z: 4.05, w: 7.7, d: 7.5 },
  { id: 'managing', x: 26.85, z: 4.3, w: 10.1, d: 8.2 },
  { id: 'homework', x: 7.2, z: 12.65, w: 14.2, d: 8.3 },
  { id: 'lounge', x: 23.15, z: 12.35, w: 17.5, d: 9.1 },
];

export const LETTERS = [
  { room: 'casual', text: 'CASUAL', x: 6.3, z: 1.05, w: 6.4, d: 1.15 },
  { room: 'homework', text: 'HOMEWORK', x: 6.5, z: 15.35, w: 7.6, d: 1.15 },
  { room: 'managing', text: 'MANAGING', x: 26.4, z: 1.15, w: 6.2, d: 1.1 },
];

export const ZONE_LABELS = [
  { text: 'Casual', x: 7.1, z: 4.4, dot: CARPETS.casual.floor },
  { text: 'Homework', x: 7.1, z: 12.4, dot: CARPETS.homework.floor },
  { text: 'Managing', x: 26.6, z: 4.6, dot: CARPETS.managing.floor },
  { text: 'Lead Office', x: 18.1, z: 3.3, dot: '#ef8a2a' },
  { text: 'Lounge', x: 20.5, z: 14.6, dot: CARPETS.lounge.floor },
];

function row(xs, z) {
  return xs.map((x) => ({ x, z, face: 0 }));
}

const DESK_X = [1.75, 4.4, 7.05, 9.7, 12.35];

const DESKS = {
  casual: [...row(DESK_X, 1.95), ...row(DESK_X, 4.3), ...row(DESK_X, 6.65)],
  homework: [...row(DESK_X, 11.05), ...row(DESK_X.slice(0, 4), 13.7)],
  managing: [
    { x: 24.8, z: 4.5, face: 0 },
    { x: 27.2, z: 4.5, face: 0 },
  ],
};

const LEAD_DESK = { x: 18.05, z: 2.55, face: 0, leadOnly: true };

function spot(x, z, face, seat, color) {
  return { x, z, face, seat, color };
}

// Lounge seats. Sofa and cafe spots match the furniture built in the scene.
const SEATS = {
  casual: [
    spot(16.45, 14.4, 0, 'sofa'),
    spot(17.2, 14.4, 0, 'sofa'),
    spot(17.95, 14.4, 0, 'sofa'),
    spot(16.45, 15.9, Math.PI, 'sofa'),
    spot(17.2, 15.9, Math.PI, 'sofa'),
    spot(17.95, 15.9, Math.PI, 'sofa'),
    spot(20.1, 14.5, 0.55, 'chair', '#1f6f86'),
    spot(20.1, 15.85, -0.45, 'chair', '#1f6f86'),
    spot(22.15, 15.3, Math.PI, 'chair', '#c45a28'),
    spot(23.5, 14.35, 0.35, 'chair', '#c45a28'),
    spot(15.55, 13.55, 0.7, 'chair', '#24262e'),
    spot(15.55, 15.15, 1.1, 'chair', '#24262e'),
    spot(19.7, 13.35, 0.2, 'chair', '#24262e'),
    spot(22.4, 13.45, 0.1, 'chair', '#24262e'),
    spot(24.6, 13.35, 0.3, 'chair', '#24262e'),
  ],
  homework: [
    spot(25.5, 13.65, Math.PI / 2, 'cafe'),
    spot(27.1, 13.65, -Math.PI / 2, 'cafe'),
    spot(26.3, 12.85, 0, 'cafe'),
    spot(26.3, 14.45, Math.PI, 'cafe'),
    spot(28.6, 15.3, Math.PI / 2, 'cafe'),
    spot(30.15, 15.3, -Math.PI / 2, 'cafe'),
    spot(29.35, 14.5, 0, 'cafe'),
    spot(29.35, 16.1, Math.PI, 'cafe'),
    spot(23.15, 15.9, 0.4, 'chair', '#24262e'),
  ],
  managing: [
    spot(28.45, 11.3, 0, 'chair', '#24262e'),
    spot(29.95, 11.3, 0, 'chair', '#24262e'),
    spot(29.95, 12.5, Math.PI, 'chair', '#24262e'),
  ],
};

function cluster(x, z, cols, count, dx, dz) {
  const spots = [];
  for (let i = 0; i < count; i += 1) {
    spots.push({
      x: x + (i % cols) * dx,
      z: z + Math.floor(i / cols) * dz,
      face: 0,
    });
  }
  const xs = spots.map((s) => s.x);
  const min = Math.min(...xs);
  const max = Math.max(...xs);
  return {
    spots,
    x0: min - 0.08,
    x1: max + 0.08,
    z,
    cx: (min + max) / 2,
    w: Math.min(2.15, max - min + 0.55),
  };
}

const BENCH_GROUPS = {
  casual: cluster(16.35, 9.85, 3, 15, 0.95, 0.7),
  homework: cluster(19.55, 9.85, 3, 9, 0.9, 0.7),
  managing: cluster(22.7, 10.05, 3, 3, 0.95, 0.7),
};

export const BENCHES = ['casual', 'homework', 'managing'].map((room) => {
  const group = BENCH_GROUPS[room];
  return { room, x0: group.x0, x1: group.x1, z: group.z, cx: group.cx, w: group.w };
});

export const SOFA = [
  { x: 17.2, z: 14.4, rot: 0, color: '#1c6e86', seats: 3 },
  { x: 17.2, z: 15.9, rot: Math.PI, color: '#245e78', seats: 3 },
];

export const CAFE = [
  { x: 26.3, z: 13.65 },
  { x: 29.35, z: 15.3 },
];

export function glassBlocks() {
  const depth = GLASS.z1 - GLASS.z0;
  const midZ = (GLASS.z0 + GLASS.z1) / 2;
  return [
    { x: GLASS.x0, z: midZ, w: 0.14, d: depth },
    { x: GLASS.x1, z: midZ, w: 0.14, d: depth },
    {
      x: (GLASS.x0 + GLASS.doorX0) / 2,
      z: GLASS.z1,
      w: GLASS.doorX0 - GLASS.x0,
      d: 0.14,
    },
    {
      x: (GLASS.doorX1 + GLASS.x1) / 2,
      z: GLASS.z1,
      w: GLASS.x1 - GLASS.doorX1,
      d: 0.14,
    },
  ];
}

export function collisionRects() {
  return [...WALLS.map((w) => ({ x: w.x, z: w.z, w: w.w, d: w.d })), ...glassBlocks()];
}

function extra(room, index, z) {
  return { x: 2 + (index % 6) * 1.1, z, face: 0, extra: true, room };
}

export function placeBots(bots = BOTS) {
  const groups = { casual: [], homework: [], managing: [] };
  for (const bot of bots) {
    if (!groups[bot.room]) throw new Error(`No room ${bot.room}`);
    groups[bot.room].push(bot);
  }
  const placed = [];
  for (const room of Object.keys(groups)) {
    let deskIndex = 0;
    groups[room].forEach((bot, index) => {
      let desk;
      if (bot.lead) {
        desk = { ...LEAD_DESK };
      } else {
        desk = DESKS[room][deskIndex] || extra(room, deskIndex, 4);
        deskIndex += 1;
      }
      const seat = SEATS[room][index] || extra(room, index, 14);
      const bench = BENCH_GROUPS[room].spots[index] || {
        x: BENCH_GROUPS[room].x0 + 0.2,
        z: BENCH_GROUPS[room].z,
        face: 0,
      };
      placed.push({
        ...bot,
        desk: { ...desk },
        seat: { ...seat },
        bench: { ...bench },
        roomLead: Boolean(bot.roomLead),
        lead: Boolean(bot.lead),
      });
    });
  }
  return placed;
}
