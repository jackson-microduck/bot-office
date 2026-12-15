import { BOTS, ROOMS, colorHex } from '../../shared/team.js';
import { feedWarning, markerKind, statusBucket, statusLabel } from '../../shared/status.js';
import { createOffice } from './scene.js';
import { createSimulation } from './sim.js';

const gate = document.querySelector('#gate');
const gateForm = document.querySelector('#gate-form');
const gateError = document.querySelector('#gate-error');
const app = document.querySelector('#app');
const view = document.querySelector('#view');
const labelHost = document.querySelector('#labels');
const feedList = document.querySelector('#feed-list');
const teamList = document.querySelector('#team-list');
const filtersEl = document.querySelector('#filters');
const card = document.querySelector('#card');
const simFlag = document.querySelector('#sim-flag');
const warningEl = document.querySelector('#warning');
const simulateBtn = document.querySelector('#simulate');
const countsEl = document.querySelector('#counts');
const metaEl = document.querySelector('#meta');
const activityTitle = document.querySelector('#activity-title');
const teamCountEl = document.querySelector('#team-count');
const listBtn = document.querySelector('#list-view');
const cleanBtn = document.querySelector('#clean-view');
const nowCaption = document.querySelector('#now-caption');

const names = new Map(BOTS.map((bot) => [bot.id, bot]));
const params = new URLSearchParams(location.search);
const wantSim = params.get('simulate') === '1';

const FILTERS = [
  ['all', 'All', null],
  ['working', 'Working', 'work'],
  ['waiting', 'Waiting', 'wait'],
  ['error', 'Error', 'error'],
  ['idle', 'Idle', 'clear'],
  ['none', 'No report', 'clear'],
];

let office = null;
let simulation = null;
let latest = null;
let selected = null;
let hover = null;
let pointerDown = null;
let failingSince = Number(sessionStorage.getItem('office-fail') || 0) || null;
let timeChoice = sessionStorage.getItem('office-time')
  || (sessionStorage.getItem('office-night') === '1' ? 'night' : 'day');
let camChoice = sessionStorage.getItem('office-cam')
  || (sessionStorage.getItem('office-lock') === '1' ? 'fixed' : 'rotate');
let filter = 'all';
let clean = false;
const seenFeed = new Set();
let feedPrimed = false;

function ago(ms, now = Date.now()) {
  if (!ms) return '';
  const seconds = Math.max(0, Math.round((now - ms) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function clockPT(ms) {
  if (!ms) return '';
  return `${new Date(ms).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Los_Angeles',
  })} PT`;
}

function laPhase(date = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(date));
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

function resolvedPhase() {
  return timeChoice === 'now' ? laPhase() : timeChoice;
}

function showGate(message) {
  app.hidden = true;
  gate.hidden = false;
  gateError.textContent = message || '';
}

function activeState() {
  if (simulation?.running) return simulation.snapshot();
  return latest;
}

function pillClass(bot) {
  if (!bot || bot.unknown) return 'none';
  if (bot.stale) return 'stale';
  if (bot.status === 'started' || bot.status === 'milestone') return 'working';
  return bot.status || 'idle';
}

function pillText(bot) {
  if (!bot || bot.unknown) return 'No report';
  if (bot.stale) return 'Stale';
  return statusLabel(bot.status);
}

function taskLine(bot, profile) {
  const room = ROOMS[profile.room]?.name || profile.room;
  if (!bot || bot.unknown) return `${room} · No report yet`;
  if (bot.text) return `${room} · ${bot.text}`;
  return `${room} · ${pillText(bot)}`;
}

function renderWarning() {
  const now = Date.now();
  const text = feedWarning({
    now,
    failingSince,
    heartbeatAt: latest?.heartbeatAt ?? null,
    serverNow: latest?.serverNow ?? null,
  });
  warningEl.hidden = !text;
  warningEl.textContent = text || '';
}

function renderCounts(bots) {
  const counts = { working: 0, waiting: 0, error: 0, idle: 0, none: 0 };
  for (const bot of bots) counts[statusBucket(bot)] += 1;
  countsEl.replaceChildren();
  const bits = [
    ['work', counts.working, 'working'],
    ['wait', counts.waiting, 'waiting'],
    ['error', counts.error, 'error'],
    ['clear', counts.idle, 'idle'],
    ['clear', counts.none, 'no report'],
  ];
  for (const [kind, n, label] of bits) {
    const span = document.createElement('span');
    const dot = document.createElement('i');
    dot.className = `status-circle ${kind}`;
    if (kind === 'error') dot.textContent = '!';
    span.append(dot, document.createTextNode(` ${n} ${label}`));
    countsEl.append(span);
  }
  return counts;
}

function renderFilters(counts) {
  filtersEl.replaceChildren();
  for (const [id, label, kind] of FILTERS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chip';
    button.setAttribute('aria-pressed', filter === id ? 'true' : 'false');
    if (kind) {
      const dot = document.createElement('i');
      dot.className = `status-circle ${kind}`;
      if (kind === 'error') dot.textContent = '!';
      button.append(dot);
    }
    button.append(document.createTextNode(label));
    const num = document.createElement('b');
    num.textContent = id === 'all' ? String(BOTS.length) : String(counts[id] || 0);
    button.append(num);
    button.addEventListener('click', () => {
      filter = id;
      render();
    });
    filtersEl.append(button);
  }
}

function renderTeam(bots) {
  const scroll = teamList.scrollTop;
  teamList.replaceChildren();
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  for (const profile of BOTS) {
    const bot = byId.get(profile.id);
    const bucket = statusBucket(bot);
    if (filter !== 'all' && bucket !== filter) continue;
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'bot-row';
    if (selected === profile.id) row.classList.add('on');
    const swatch = document.createElement('i');
    swatch.className = 'swatch';
    swatch.style.background = colorHex(profile.color);
    const dot = document.createElement('i');
    const kind = markerKind(bot);
    dot.className = `status-circle ${kind}`;
    if (kind === 'error') dot.textContent = '!';
    const who = document.createElement('span');
    who.className = 'who';
    const title = document.createElement('strong');
    title.textContent = profile.name;
    if (profile.lead) {
      const badge = document.createElement('em');
      badge.className = 'lead-badge';
      badge.textContent = 'LEAD';
      title.append(badge);
    }
    const sub = document.createElement('small');
    sub.textContent = taskLine(bot, profile);
    who.append(title, sub);
    const pill = document.createElement('span');
    pill.className = `pill ${pillClass(bot)}`;
    pill.textContent = pillText(bot);
    row.append(swatch, dot, who, pill);
    row.addEventListener('click', () => {
      showCard(profile.id);
      office?.focus(profile.id);
    });
    teamList.append(row);
  }
  teamList.scrollTop = scroll;
}

function renderFeed(state, simulating) {
  const lines = state?.feed || [];
  const scroll = feedList.scrollTop;
  feedList.replaceChildren();
  if (!lines.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No reports yet. Every bot stays idle until it checks in.';
    feedList.append(empty);
    return;
  }
  for (const line of lines.slice(0, 40)) {
    const row = document.createElement('article');
    row.className = 'feed-line';
    if (feedPrimed && !seenFeed.has(line.id)) row.classList.add('fresh');
    seenFeed.add(line.id);
    const profile = names.get(line.botId);
    const top = document.createElement('div');
    top.className = 'feed-top';
    const dot = document.createElement('i');
    const kind = markerKind({ status: line.status, unknown: false });
    dot.className = `status-circle ${kind === 'clear' && line.status === 'done' ? 'clear' : kind}`;
    if (kind === 'error') dot.textContent = '!';
    const title = document.createElement('b');
    title.textContent = line.name || profile?.name || line.botId;
    const pill = document.createElement('span');
    pill.className = `pill ${line.status === 'started' || line.status === 'milestone' ? 'working' : line.status}`;
    pill.textContent = statusLabel(line.status);
    const body = document.createElement('span');
    body.className = 'feed-text';
    body.textContent = line.text || '';
    top.append(dot, title, pill, body);
    const sub = document.createElement('div');
    sub.className = 'feed-sub';
    const when = document.createElement('span');
    when.textContent = clockPT(line.createdAt);
    sub.append(when);
    if (simulating) {
      const tag = document.createElement('span');
      tag.className = 'sim-tag';
      tag.textContent = 'Simulated';
      sub.append(tag);
    }
    row.append(top, sub);
    feedList.append(row);
  }
  feedList.scrollTop = scroll;
  feedPrimed = true;
}

function renderMeta(state, bots) {
  const last = bots.reduce((max, bot) => Math.max(max, bot.updatedAt || 0), 0);
  const usage = state?.usage
    ? `Usage ${Math.round(state.usage.percentLeft)}% left`
    : 'Usage no data yet';
  const online = failingSince ? 'Office reconnecting' : 'Office online';
  const update = last ? `last bot update ${ago(last)}` : 'no reports yet';
  metaEl.textContent = `${online} · ${update} · ${usage}`;
}

function showCard(id) {
  const state = activeState();
  const bot = state?.bots?.find((row) => row.id === id);
  const profile = names.get(id);
  if (!bot || !profile) {
    card.hidden = true;
    return;
  }
  selected = id;
  card.hidden = false;
  document.querySelector('#card-name').textContent = profile.name;
  document.querySelector('#card-lead').hidden = !profile.lead;
  document.querySelector('#card-room').textContent = ROOMS[profile.room]?.name || '';
  const status = document.querySelector('#card-status');
  status.className = `pill ${pillClass(bot)}`;
  status.textContent = pillText(bot);
  document.querySelector('#card-msg').textContent = bot.unknown || !bot.text ? 'Nothing yet' : bot.text;
  document.querySelector('#card-when').textContent = bot.unknown || !bot.updatedAt
    ? 'No report yet'
    : `Updated ${ago(bot.updatedAt)}`;
  office?.setFullName(hover || selected);
  placeCard();
}

function placeCard() {
  if (!selected || card.hidden || !office) return;
  const narrow = window.innerWidth <= 800;
  if (narrow) {
    card.style.left = '';
    card.style.top = '';
    return;
  }
  const point = office.project(selected);
  if (!point) return;
  const width = 210;
  const left = Math.min((view.clientWidth || window.innerWidth) - width - 8, Math.max(8, point.x + 12));
  const top = Math.min((view.clientHeight || window.innerHeight) - 150, Math.max(8, point.y - 20));
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

function render() {
  const state = activeState();
  const simulating = Boolean(simulation?.running);
  simFlag.hidden = !simulating;
  simulateBtn.textContent = simulating ? 'Stop simulation' : 'Simulate work';
  simulateBtn.classList.toggle('is-stop', simulating);
  activityTitle.textContent = simulating ? 'ACTIVITY · SIMULATED' : 'ACTIVITY';
  teamCountEl.textContent = String(BOTS.length);
  const bots = state?.bots || BOTS.map((bot) => ({
    id: bot.id,
    status: 'idle',
    unknown: true,
    stale: false,
    text: '',
    updatedAt: null,
  }));
  const counts = renderCounts(bots);
  renderFilters(counts);
  renderTeam(bots);
  renderMeta(state, bots);
  renderFeed(state, simulating);
  if (office && state) {
    office.sync(state.bots);
    office.setUsage(state.usage, simulating);
  }
  renderWarning();
  if (selected) showCard(selected);
  else office?.setFullName(hover);
}

async function poll() {
  try {
    const res = await fetch('/api/state', { headers: { accept: 'application/json' } });
    if (res.status === 401) {
      showGate();
      return;
    }
    if (!res.ok) throw new Error('feed');
    latest = await res.json();
    failingSince = null;
    sessionStorage.removeItem('office-fail');
    render();
  } catch {
    if (!failingSince) {
      failingSince = Date.now();
      sessionStorage.setItem('office-fail', String(failingSince));
    }
    renderWarning();
  }
}

function applyTime() {
  const phase = resolvedPhase();
  office?.setTime(phase);
  nowCaption.hidden = timeChoice !== 'now';
  if (timeChoice === 'now') {
    const label = phase === 'day' ? 'Day' : phase === 'evening' ? 'Evening' : 'Night';
    nowCaption.textContent = `Now · ${label} (LA time)`;
  }
  for (const button of document.querySelectorAll('#time-seg button')) {
    button.setAttribute('aria-pressed', button.dataset.time === timeChoice ? 'true' : 'false');
  }
}

function applyCam() {
  office?.setRotate(camChoice === 'rotate');
  for (const button of document.querySelectorAll('#cam-seg button')) {
    button.setAttribute('aria-pressed', button.dataset.cam === camChoice ? 'true' : 'false');
  }
}

function startOffice() {
  if (office) return;
  office = createOffice(view, labelHost);
  simulation = createSimulation(office.placed);
  applyTime();
  applyCam();
  const canvas = view.querySelector('canvas');
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
    canvas.classList.add('dragging');
  });
  function selectAt(x, y) {
    const id = office.pick(x, y);
    if (id) showCard(id);
    else {
      selected = null;
      card.hidden = true;
      office.setFullName(null);
    }
  }
  window.addEventListener('pointerup', () => canvas.classList.remove('dragging'));
  canvas.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    pointerDown = null;
    if (dx * dx + dy * dy > 144) return;
    selectAt(event.clientX, event.clientY);
  });
  canvas.addEventListener('touchend', (event) => {
    const touch = event.changedTouches[0];
    if (!touch || !pointerDown) return;
    const dx = touch.clientX - pointerDown.x;
    const dy = touch.clientY - pointerDown.y;
    pointerDown = null;
    if (dx * dx + dy * dy > 144) return;
    selectAt(touch.clientX, touch.clientY);
  }, { passive: true });
  canvas.addEventListener('pointermove', (event) => {
    const id = office.pick(event.clientX, event.clientY);
    canvas.style.cursor = id ? 'pointer' : '';
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (id === hover) {
      if (selected) placeCard();
      return;
    }
    hover = id;
    office.setFullName(hover || selected);
    if (hover) showCard(hover);
    else if (!pointerDown) {
      selected = null;
      card.hidden = true;
    }
  });
  window.__office = {
    positions: () => office.positions(),
    project: (id) => office.project(id),
    startSim: () => {
      simulation.start();
      render();
    },
    stopSim: () => {
      simulation.stop();
      render();
    },
    setNight: (on) => {
      timeChoice = on ? 'night' : 'day';
      applyTime();
    },
  };
  if (wantSim) simulation.start();
}

async function enterOffice() {
  gate.hidden = true;
  app.hidden = false;
  try {
    startOffice();
  } catch (error) {
    showGate('This browser could not start the 3D office.');
    console.error(error);
    return;
  }
  await poll();
  if (wantSim && simulation && !simulation.running) simulation.start();
  render();
}

gateForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  gateError.textContent = '';
  const password = new FormData(gateForm).get('password');
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.status === 401) {
      gateError.textContent = "That password didn't match.";
      return;
    }
    if (!res.ok) {
      gateError.textContent = 'The office could not check the password.';
      return;
    }
    await enterOffice();
  } catch {
    gateError.textContent = 'Can\'t reach the office. If this is a free Render site, it may be waking up. Try again in a minute.';
  }
});

simulateBtn.addEventListener('click', () => {
  if (!simulation) return;
  if (simulation.running) simulation.stop();
  else simulation.start();
  render();
});

for (const button of document.querySelectorAll('#time-seg button')) {
  button.addEventListener('click', () => {
    timeChoice = button.dataset.time;
    sessionStorage.setItem('office-time', timeChoice);
    applyTime();
  });
}

for (const button of document.querySelectorAll('#cam-seg button')) {
  button.addEventListener('click', () => {
    camChoice = button.dataset.cam;
    sessionStorage.setItem('office-cam', camChoice);
    applyCam();
  });
}

document.querySelector('#reset-view').addEventListener('click', () => {
  clean = false;
  cleanBtn.setAttribute('aria-pressed', 'false');
  office?.resetView();
});

cleanBtn.addEventListener('click', () => {
  clean = !clean;
  cleanBtn.setAttribute('aria-pressed', clean ? 'true' : 'false');
  office?.setClean(clean);
});

listBtn.addEventListener('click', () => {
  if (window.matchMedia('(max-width: 800px)').matches) {
    const open = app.classList.toggle('list-open');
    listBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
    placeCard();
  } else {
    document.querySelector('#panel').scrollTo({ top: 0, behavior: 'smooth' });
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  selected = null;
  latest = null;
  simulation?.stop();
  showGate();
});

window.addEventListener('resize', () => placeCard());

setInterval(poll, 3000);
setInterval(() => {
  if (timeChoice === 'now') applyTime();
}, 60_000);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

fetch('/api/state')
  .then((res) => {
    if (res.ok) return enterOffice();
    showGate();
    return null;
  })
  .catch(() => {
    showGate('Can\'t reach the office. If this is a free Render site, it may be waking up. Try again in a minute.');
  });
