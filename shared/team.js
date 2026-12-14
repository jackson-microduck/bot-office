// Bot Office roster. This is the file to edit.
//
// Rooms (also the floor and wall colors):
//   casual   green
//   homework blue
//   managing orange
//
// Avatar shape is how the little robot is built. Avatar color is its main color.
// Valid shapes: tablet, sparkle, clover, star, pumpkin, teardrop, house, cloud,
//   hex, wedge, flower, square, roundedSquare
// Valid colors: green, black, violet, orange, brown, yellow, blue, cyan, gray, placeholder
//
// Bots that don't have a real profile icon yet use shape "roundedSquare" and
// color "placeholder" (light gray). Change those two fields when you have one.
//
// lead: the overall lead. They get the glass corner office.
// roomLead: the lead of one room (a slightly bigger desk, not the glass office).

export const AVATAR_COLORS = {
  green: '#2f9e44',
  black: '#232323',
  violet: '#7b4bce',
  orange: '#ef8a2a',
  brown: '#8a5a32',
  yellow: '#e6b325',
  blue: '#3a78e0',
  cyan: '#1ec2d4',
  gray: '#8d939c',
  placeholder: '#d5d8de',
};

export const SHAPES = [
  'tablet',
  'sparkle',
  'clover',
  'star',
  'pumpkin',
  'teardrop',
  'house',
  'cloud',
  'hex',
  'wedge',
  'flower',
  'square',
  'roundedSquare',
];

export const ROOMS = {
  casual: {
    id: 'casual',
    name: 'Casual',
    carpet: 'CASUAL',
    floor: '#8fce86',
    wall: '#5ea356',
    bench: '#3f8f45',
    ink: '#1c5428',
  },
  homework: {
    id: 'homework',
    name: 'Homework',
    carpet: 'HOMEWORK',
    floor: '#a9c7e8',
    wall: '#5d92c9',
    bench: '#2d6aab',
    ink: '#1a3f72',
  },
  managing: {
    id: 'managing',
    name: 'Managing',
    carpet: 'MANAGING',
    floor: '#f0c48a',
    wall: '#e0963d',
    bench: '#d67c22',
    ink: '#7a3f10',
  },
};

export const BOTS = [
  // Casual (green room)
  { id: 'jj', name: 'JJ😂', short: 'JJ', room: 'casual', shape: 'tablet', color: 'green' },
  { id: 'mailo', name: 'Mailo📧', short: 'Mailo', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'roly', name: 'ROLY', short: 'ROLY', room: 'casual', shape: 'square', color: 'blue' },
  { id: 'prop', name: 'Prop🚁', short: 'Prop', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'maker', name: 'Maker', short: 'Maker', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'spokes', name: 'Spokes🚲', short: 'Spokes', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'mono', name: 'Mono🤑', short: 'Mono', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'pricey', name: 'Pricey', short: 'Pricey', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'drip', name: 'Drip👕', short: 'Drip', room: 'casual', shape: 'hex', color: 'green' },
  { id: 'listey', name: 'listey', short: 'listey', room: 'casual', shape: 'wedge', color: 'green' },
  { id: 'barista', name: 'Barista', short: 'Barista', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'shopping-crew', name: 'Shopping Crew', short: 'Shop', room: 'casual', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'roxy', name: 'Roxy', short: 'Roxy', room: 'casual', shape: 'pumpkin', color: 'orange' },
  { id: 'coco', name: 'Coco', short: 'Coco', room: 'casual', shape: 'flower', color: 'gray' },
  { id: 'helix', name: 'Helix', short: 'Helix', room: 'casual', shape: 'sparkle', color: 'black' },

  // Homework (blue room). Alex is the room lead.
  { id: 'alex', name: 'Alex', short: 'Alex', room: 'homework', shape: 'cloud', color: 'blue', roomLead: true },
  { id: 'math', name: 'Math', short: 'Math', room: 'homework', shape: 'hex', color: 'blue' },
  { id: 'english', name: 'English', short: 'English', room: 'homework', shape: 'wedge', color: 'cyan' },
  { id: 'science', name: 'Science', short: 'Science', room: 'homework', shape: 'clover', color: 'violet' },
  { id: 'geo', name: 'Geo', short: 'Geo', room: 'homework', shape: 'house', color: 'yellow' },
  { id: 'bible', name: 'Bible', short: 'Bible', room: 'homework', shape: 'star', color: 'orange' },
  { id: 'school', name: 'School', short: 'School', room: 'homework', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'miles', name: 'Miles', short: 'Miles', room: 'homework', shape: 'square', color: 'brown' },
  { id: 'cody', name: 'Cody', short: 'Cody', room: 'homework', shape: 'teardrop', color: 'yellow' },

  // Managing (orange room). Osmo is the overall lead and sits in the glass office.
  { id: 'osmo', name: 'Osmo · Bot Manager', short: 'Osmo', room: 'managing', shape: 'teardrop', color: 'brown', lead: true },
  { id: 'micro-duck', name: 'Micro Duck Manager', short: 'Duck', room: 'managing', shape: 'roundedSquare', color: 'placeholder' },
  { id: 'desky', name: 'Desky🏢', short: 'Desky', room: 'managing', shape: 'house', color: 'cyan' },
];

export function stripEmoji(value) {
  return String(value)
    .normalize('NFKC')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\uFE0F/g, '');
}

export function normKey(value) {
  return stripEmoji(value)
    .toLowerCase()
    .replace(/[·•|]/g, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function keysFor(bot) {
  return [normKey(bot.name), normKey(bot.short), normKey(bot.id)];
}

const LOOKUP = new Map();
for (const bot of BOTS) {
  for (const key of keysFor(bot)) {
    if (!key || LOOKUP.has(key)) continue;
    LOOKUP.set(key, bot);
  }
}

export function colorHex(name) {
  const hex = AVATAR_COLORS[name];
  if (!hex) {
    throw new Error(`Unknown avatar color "${name}". Edit shared/team.js.`);
  }
  return hex;
}

export function resolveBot(input) {
  if (typeof input !== 'string') return null;
  const key = normKey(input);
  if (!key) return null;
  return LOOKUP.get(key) || null;
}

export function validateTeam(bots = BOTS) {
  const errors = [];
  const ids = new Set();
  const keys = new Map();
  let leads = 0;
  for (const bot of bots) {
    if (!bot.id || ids.has(bot.id)) errors.push(`bad or duplicate id ${bot.id}`);
    ids.add(bot.id);
    if (!ROOMS[bot.room]) errors.push(`${bot.id} has unknown room ${bot.room}`);
    if (!SHAPES.includes(bot.shape)) errors.push(`${bot.id} has unknown shape ${bot.shape}`);
    if (!AVATAR_COLORS[bot.color]) errors.push(`${bot.id} has unknown color ${bot.color}`);
    if (!bot.name || !bot.short) errors.push(`${bot.id} needs a name and a short name`);
    if (bot.lead) leads += 1;
    for (const key of keysFor(bot)) {
      if (!key) continue;
      const owner = keys.get(key);
      if (owner && owner !== bot.id) errors.push(`name key "${key}" is used by more than one bot`);
      keys.set(key, bot.id);
    }
  }
  if (leads !== 1) errors.push(`expected exactly 1 overall lead, found ${leads}`);
  const rooms = new Set(bots.map((b) => b.room));
  for (const id of Object.keys(ROOMS)) {
    if (!rooms.has(id)) errors.push(`room ${id} has no bots`);
  }
  if (errors.length) {
    throw new Error(`Team config: ${errors.join('; ')}`);
  }
  return true;
}
