import { BOTS } from '../../shared/team.js';

// Office is 62m wide (x) and 48m deep (z). The camera sits on the +z side.
// The waiting bench is the center of the building, split into three colored sections.

export const OFFICE = { x: 0, z: 0, w: 62, d: 48, cx: 31, cz: 24 };

export const GLASS = {
  x0: 49.2,
  x1: 61.45,
  z0: 0.55,
  z1: 14.65,
  doorX0: 53.5,
  doorX1: 56.9,
};

const BENCH_Z = 24;

function row(xs, z) {
  return xs.map((x) => ({ x, z, face: 0 }));
}

function spread(x0, x1, count, z) {
  if (count <= 0) return [];
  if (count === 1) return [{ x: (x0 + x1) / 2, z, face: 0 }];
  const step = (x1 - x0) / (count - 1);
  return Array.from({ length: count }, (_, i) => ({ x: x0 + step * i, z, face: 0 }));
}

// Desk spots are where the robot sits. The desk itself is built just north of that.
const DESKS = {
  casual: [
    ...row([8, 13, 18, 23, 28, 33, 38], 8.5),
    ...row([8, 13, 18, 23, 28, 33, 38, 42.2], 13.3),
  ],
  homework: [...row([5, 11, 17, 23, 29], 38.7), ...row([5, 11, 17, 23], 43.1)],
  managing: [{ x: 51.2, z: 36.2, face: 0 }, { x: 57.2, z: 42.2, face: 0 }],
};

const LEAD_DESK = { x: 55.2, z: 8.4, face: 0, leadOnly: true };

const SEATS = {
  casual: [...row([5.5, 10, 14.5, 19, 23.5, 28, 32.5, 37], 16.7), ...row([7.5, 12, 16.5, 21, 25.5, 30, 34.5], 18.8)],
  homework: spread(3.4, 28.6, 9, 34.5),
  managing: [
    { x: 36.6, z: 36.2, face: 0 },
    { x: 36.6, z: 41.2, face: 0 },
    { x: 40.6, z: 44.6, face: 0 },
  ],
};

// Center bench. Wider green section because Casual has the most bots.
const BENCH = {
  casual: spread(13.2, 27.6, 15, BENCH_Z),
  homework: spread(29.8, 40.2, 9, BENCH_Z),
  managing: spread(43.2, 50.4, 3, BENCH_Z),
};

export const BENCHES = [
  { room: 'casual', x0: 12.4, x1: 28.3, z: BENCH_Z },
  { room: 'homework', x0: 29.2, x1: 40.8, z: BENCH_Z },
  { room: 'managing', x0: 41.6, x1: 52.2, z: BENCH_Z },
];

export const LETTERS = [
  { room: 'casual', text: 'CASUAL', x: 22, z: 3.15, w: 16, d: 3.3 },
  { room: 'homework', text: 'HOMEWORK', x: 15.5, z: 31.15, w: 18, d: 3.2 },
  { room: 'managing', text: 'MANAGING', x: 46, z: 31.4, w: 14, d: 3.1 },
];

export const FLOORS = [
  { room: 'casual', x: 22, z: 10.1, w: 44.15, d: 20.35 },
  { room: 'casual', x: 14.6, z: 24, w: 29.3, d: 8.45 },
  { room: 'homework', x: 16, z: 38.15, w: 32.15, d: 20.15 },
  { room: 'homework', x: 35, z: 24, w: 12.15, d: 8.45 },
  { room: 'managing', x: 53, z: 24, w: 18.15, d: 48.2 },
  { room: 'managing', x: 38, z: 38.15, w: 12.15, d: 20.15 },
  { room: 'managing', x: 42.6, z: 24, w: 3.3, d: 8.45 },
];

export const WALLS = [
  // Outer shell, colored by the room it faces.
  { room: 'casual', x: 22, z: 0.12, w: 44, d: 0.24, h: 2.6 },
  { room: 'managing', x: 53, z: 0.12, w: 18, d: 0.24, h: 2.6 },
  { room: 'homework', x: 16, z: 47.88, w: 32, d: 0.24, h: 2.6 },
  { room: 'managing', x: 47, z: 47.88, w: 30, d: 0.24, h: 2.6 },
  { room: 'casual', x: 0.12, z: 10, w: 0.24, d: 20, h: 2.6 },
  { room: 'casual', x: 0.12, z: 24, w: 0.24, d: 8, h: 2.6 },
  { room: 'homework', x: 0.12, z: 38, w: 0.24, d: 20, h: 2.6 },
  { room: 'managing', x: 61.88, z: 24, w: 0.24, d: 48, h: 2.6 },

  // Casual / managing split, with a doorway on the south end (z 15–20).
  { room: 'managing', x: 44, z: 7.5, w: 0.22, d: 15, h: 2.5 },

  // Homework / managing split, with a doorway on the north end (z 28–33).
  { room: 'homework', x: 32, z: 40.5, w: 0.22, d: 15, h: 2.5 },

  // Room edges toward the center bench. Wide gaps line up with each bench section.
  { room: 'casual', x: 6, z: 20, w: 12, d: 0.2, h: 2.45 },
  { room: 'casual', x: 37, z: 20, w: 14, d: 0.2, h: 2.45 },
  { room: 'homework', x: 13, z: 28, w: 26, d: 0.2, h: 2.45 },
];

export function glassBlocks() {
  const midZ = (GLASS.z0 + GLASS.z1) / 2;
  const depth = GLASS.z1 - GLASS.z0;
  return [
    // West glass, full length. The door is on the south wall.
    { x: GLASS.x0, z: midZ, w: 0.16, d: depth },
    // South glass, left of the door.
    {
      x: (GLASS.x0 + GLASS.doorX0) / 2,
      z: GLASS.z1,
      w: GLASS.doorX0 - GLASS.x0,
      d: 0.16,
    },
    // South glass, right of the door.
    {
      x: (GLASS.doorX1 + GLASS.x1) / 2,
      z: GLASS.z1,
      w: GLASS.x1 - GLASS.doorX1,
      d: 0.16,
    },
  ];
}

export function collisionRects() {
  return [...WALLS.map((w) => ({ x: w.x, z: w.z, w: w.w, d: w.d })), ...glassBlocks()];
}

function extra(room, index, z) {
  return { x: 4 + (index % 8) * 1.3, z, face: 0, extra: true, room };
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
        desk = DESKS[room][deskIndex] || extra(room, deskIndex, 12);
        deskIndex += 1;
      }
      const seat = SEATS[room][index] || extra(room, index, 46);
      const bench = BENCH[room][index] || { x: BENCHES.find((b) => b.room === room).x0 + 0.6, z: BENCH_Z, face: 0 };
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
