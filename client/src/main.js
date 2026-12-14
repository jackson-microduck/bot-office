import { BOTS } from '../../shared/team.js';
import { feedWarning, statusLabel } from '../../shared/status.js';
import { createOffice } from './scene.js';
import { createSimulation } from './sim.js';

const gate = document.querySelector('#gate');
const gateForm = document.querySelector('#gate-form');
const gateError = document.querySelector('#gate-error');
const app = document.querySelector('#app');
const view = document.querySelector('#view');
const labelHost = document.querySelector('#labels');
const feedEl = document.querySelector('#feed');
const feedList = document.querySelector('#feed-list');
const card = document.querySelector('#card');
const simFlag = document.querySelector('#sim-flag');
const warningEl = document.querySelector('#warning');
const simulateBtn = document.querySelector('#simulate');
const dayBtn = document.querySelector('#daynight');
const lockBtn = document.querySelector('#lock');
const feedToggle = document.querySelector('#feed-toggle');

const names = new Map(BOTS.map((bot) => [bot.id, bot]));
const params = new URLSearchParams(location.search);
const wantSim = params.get('simulate') === '1';

let office = null;
let simulation = null;
let latest = null;
let selected = null;
let hover = null;
let pointerDown = null;
let failingSince = Number(sessionStorage.getItem('office-fail') || 0) || null;
let night = sessionStorage.getItem('office-night') === '1';
let locked = sessionStorage.getItem('office-lock') === '1';

function clock(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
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

function renderFeed(state) {
  const lines = state?.feed || [];
  feedList.replaceChildren();
  if (!lines.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No reports yet. Every bot stays idle until it checks in.';
    feedList.appendChild(empty);
    return;
  }
  for (const line of lines.slice(0, 40)) {
    const row = document.createElement('article');
    row.className = 'feed-line';
    const who = line.name || names.get(line.botId)?.name || line.botId;
    const title = document.createElement('b');
    title.textContent = `${clock(line.createdAt)} · ${who} · ${statusLabel(line.status)}`;
    const body = document.createElement('span');
    body.textContent = line.text || '';
    row.append(title, body);
    feedList.appendChild(row);
  }
}

function taskText(bot) {
  if (!bot || bot.unknown || !bot.text) return 'No report yet';
  return bot.text;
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
  const status = bot.unknown ? 'Idle' : statusLabel(bot.status);
  document.querySelector('#card-status').textContent = bot.stale ? 'Stale' : status;
  document.querySelector('#card-task').textContent = taskText(bot);
  const when = clock(bot.updatedAt);
  document.querySelector('#card-msg').textContent = bot.unknown
    ? 'Nothing yet'
    : `${when ? `${when} · ` : ''}${bot.text || 'No message'}`;
  office?.setFullName(hover || selected);
  placeCard();
}

function placeCard() {
  if (!selected || card.hidden) return;
  const narrow = window.innerWidth < 800;
  if (narrow) {
    card.style.left = '';
    card.style.top = '';
    return;
  }
  const point = office?.project(selected);
  if (!point) return;
  const width = 280;
  const left = Math.min(window.innerWidth - width - 12, Math.max(12, point.x + 16));
  const top = Math.min(window.innerHeight - 180, Math.max(60, point.y - 20));
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
}

function render() {
  const state = activeState();
  const simulating = Boolean(simulation?.running);
  simFlag.hidden = !simulating;
  simulateBtn.textContent = simulating ? 'Stop simulation' : 'Simulate Work';
  document.body.classList.toggle('simulating', simulating);
  if (office && state) {
    office.sync(state.bots);
    office.setUsage(state.usage, simulating);
  }
  renderFeed(state);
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

function startOffice() {
  if (office) return;
  office = createOffice(view, labelHost);
  simulation = createSimulation(office.placed);
  office.setNight(night);
  office.setLocked(locked);
  dayBtn.textContent = night ? 'Day' : 'Night';
  lockBtn.textContent = locked ? 'Unlock camera' : 'Lock camera';
  lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
  const canvas = view.querySelector('canvas');
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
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
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const id = office.pick(event.clientX, event.clientY);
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
      night = on;
      office.setNight(on);
    },
  };
  if (wantSim) {
    simulation.start();
  }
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

dayBtn.addEventListener('click', () => {
  night = !night;
  sessionStorage.setItem('office-night', night ? '1' : '0');
  office?.setNight(night);
  dayBtn.textContent = night ? 'Day' : 'Night';
});

lockBtn.addEventListener('click', () => {
  locked = !locked;
  sessionStorage.setItem('office-lock', locked ? '1' : '0');
  office?.setLocked(locked);
  lockBtn.textContent = locked ? 'Unlock camera' : 'Lock camera';
  lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
});

feedToggle.addEventListener('click', () => {
  feedEl.classList.toggle('open');
  const feedOpen = feedEl.classList.contains('open');
  card.classList.toggle('with-feed', feedOpen);
  feedToggle.textContent = feedOpen ? 'Hide feed' : 'Feed';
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

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// Open straight into the office when the password cookie is still good.
fetch('/api/state')
  .then((res) => {
    if (res.ok) return enterOffice();
    showGate();
    return null;
  })
  .catch(() => {
    showGate('Can\'t reach the office. If this is a free Render site, it may be waking up. Try again in a minute.');
  });
