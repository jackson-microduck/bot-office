import test from 'node:test';
import assert from 'node:assert/strict';
import { BOTS, resolveBot, validateTeam } from '../shared/team.js';
import { STALE_MS, QUIET_MS, effectiveStatus, feedWarning, markerKind, statusBucket } from '../shared/status.js';
import { createMemoryStore } from '../server/store.js';
import { BENCHES, GLASS, OFFICE, collisionRects, placeBots } from '../client/src/layout.js';
import { createNav } from '../client/src/nav.js';
import { buildShape } from '../client/src/shapes.js';

test('team config matches the three rooms and avatar rules', () => {
  validateTeam();
  assert.equal(new Set(BOTS.map((bot) => bot.room)).size, 3);
  assert.equal(BOTS.filter((bot) => bot.lead).map((bot) => bot.id).join(), 'osmo');
  assert.equal(BOTS.find((bot) => bot.id === 'alex').roomLead, true);
  assert.equal(BOTS.find((bot) => bot.id === 'desky').name, 'Desky🏢');
  assert.equal(BOTS.find((bot) => bot.id === 'desky').shape, 'house');
  assert.equal(BOTS.find((bot) => bot.id === 'desky').color, 'cyan');
  assert.equal(BOTS.find((bot) => bot.id === 'osmo').shape, 'teardrop');
  assert.equal(BOTS.find((bot) => bot.id === 'jj').shape, 'tablet');
  assert.equal(BOTS.find((bot) => bot.id === 'helix').color, 'black');
  for (const id of ['mono', 'spokes', 'prop', 'shopping-crew', 'mailo', 'barista', 'pricey', 'micro-duck', 'school', 'maker']) {
    const bot = BOTS.find((row) => row.id === id);
    assert.equal(bot.shape, 'roundedSquare', id);
    assert.equal(bot.color, 'placeholder', id);
  }
  assert.equal(BOTS.some((bot) => bot.name === 'Riding'), false);
});

test('bot names resolve with or without emoji', () => {
  assert.equal(resolveBot('JJ😂').id, 'jj');
  assert.equal(resolveBot('jj').id, 'jj');
  assert.equal(resolveBot('Desky🏢').id, 'desky');
  assert.equal(resolveBot('Desky').id, 'desky');
  assert.equal(resolveBot('Osmo · Bot Manager').id, 'osmo');
  assert.equal(resolveBot('osmo').id, 'osmo');
  assert.equal(resolveBot('Micro Duck Manager').id, 'micro-duck');
  assert.equal(resolveBot('Mailo📧').id, 'mailo');
  assert.equal(resolveBot('Nope'), null);
});

test('working status goes stale after 10 minutes and other statuses stay', () => {
  const started = { status: 'started', text: 'Reading', handoffTo: null, updatedAt: 0 };
  assert.equal(effectiveStatus(started, STALE_MS).stale, false);
  assert.equal(effectiveStatus(started, STALE_MS + 1).status, 'stale');
  assert.equal(effectiveStatus({ ...started, status: 'milestone' }, STALE_MS + 5).status, 'stale');
  assert.equal(effectiveStatus({ ...started, status: 'waiting' }, STALE_MS * 3).status, 'waiting');
  assert.equal(effectiveStatus({ ...started, status: 'error' }, STALE_MS * 3).status, 'error');
  assert.equal(effectiveStatus(null, 0).unknown, true);
  assert.equal(effectiveStatus(null, 0).status, 'idle');
});

test('feed warning waits 45 minutes', () => {
  assert.equal(feedWarning({ now: 1000, failingSince: null, heartbeatAt: 1000, serverNow: 1000 }), null);
  assert.equal(feedWarning({ now: QUIET_MS - 1, failingSince: 0, heartbeatAt: 0, serverNow: 0 }), null);
  assert.match(feedWarning({ now: QUIET_MS, failingSince: 0, heartbeatAt: 0, serverNow: 0 }), /unreachable/);
  assert.match(
    feedWarning({ now: 0, failingSince: null, heartbeatAt: 0, serverNow: QUIET_MS }),
    /quiet/,
  );
});

test('memory store keeps reports and marks stale working rows', async () => {
  const store = createMemoryStore();
  await store.addReport({ botId: 'math', status: 'started', text: 'Problem 4' }, 1_000);
  await store.addReport({ botId: 'bible', status: 'waiting', text: 'Which chapter?' }, 1_000);
  const fresh = await store.getState(1_000);
  assert.equal(fresh.bots.find((bot) => bot.id === 'math').status, 'started');
  assert.equal(fresh.bots.find((bot) => bot.id === 'coco').unknown, true);
  assert.equal(fresh.feed[0].botId, 'bible');
  const later = await store.getState(1_000 + STALE_MS + 5);
  assert.equal(later.bots.find((bot) => bot.id === 'math').status, 'stale');
  assert.equal(later.bots.find((bot) => bot.id === 'bible').status, 'waiting');
  assert.equal(later.usage, null);
  await store.setUsage({ percentLeft: 40, resetsAt: '2026-12-21T06:00:00.000Z' }, 2_000);
  const used = await store.getState(2_000);
  assert.equal(used.usage.percentLeft, 40);
});

test('status circles are clear, green, or red', () => {
  assert.equal(markerKind(null), 'clear');
  assert.equal(markerKind({ unknown: true, status: 'idle' }), 'clear');
  assert.equal(markerKind({ status: 'idle' }), 'clear');
  assert.equal(markerKind({ status: 'done' }), 'clear');
  assert.equal(markerKind({ status: 'stale' }), 'clear');
  assert.equal(markerKind({ status: 'started' }), 'work');
  assert.equal(markerKind({ status: 'milestone' }), 'work');
  assert.equal(markerKind({ status: 'waiting' }), 'wait');
  assert.equal(markerKind({ status: 'error' }), 'error');
  assert.equal(statusBucket({ unknown: true }), 'none');
  assert.equal(statusBucket({ status: 'started' }), 'working');
  assert.equal(statusBucket({ status: 'waiting' }), 'waiting');
  assert.equal(statusBucket({ status: 'error' }), 'error');
  assert.equal(statusBucket({ status: 'done' }), 'idle');
});

test('each bot has its own desk, lounge seat, and a short bench on its room color', () => {
  const placed = placeBots();
  assert.equal(placed.length, BOTS.length);
  const sections = Object.fromEntries(BENCHES.map((bench) => [bench.room, bench]));
  const desks = new Set();
  const seats = new Set();
  const benches = new Set();
  for (const bench of BENCHES) {
    assert.ok(bench.x1 - bench.x0 < 3.2, `${bench.room} bench stays short`);
    assert.ok(bench.w <= 2.2, `${bench.room} bench mesh is a few seats`);
  }
  for (const bot of placed) {
    const section = sections[bot.room];
    assert.ok(bot.bench.x >= section.x0 - 0.05 && bot.bench.x <= section.x1 + 0.05, bot.id);
    desks.add(`${bot.desk.x},${bot.desk.z}`);
    seats.add(`${bot.seat.x},${bot.seat.z}`);
    benches.add(`${bot.bench.x},${bot.bench.z}`);
  }
  assert.equal(desks.size, placed.length);
  assert.equal(seats.size, placed.length);
  assert.equal(benches.size, placed.length);
  const osmo = placed.find((bot) => bot.id === 'osmo');
  assert.ok(osmo.desk.x > GLASS.x0 && osmo.desk.x < GLASS.x1);
  assert.ok(osmo.desk.z > GLASS.z0 && osmo.desk.z < GLASS.z1);
  const benchCenter = BENCHES.reduce((sum, bench) => sum + (bench.x0 + bench.x1) / 2, 0) / BENCHES.length;
  assert.ok(Math.abs(benchCenter - OFFICE.cx) < 8);
  assert.ok(OFFICE.w / OFFICE.d > 1.5 && OFFICE.w / OFFICE.d < 2.4);
});

test('robots can walk from a desk to the center bench without crossing walls', () => {
  const nav = createNav(collisionRects(), OFFICE);
  const placed = placeBots();
  for (const id of ['osmo', 'alex', 'jj', 'desky']) {
    const bot = placed.find((row) => row.id === id);
    const home = nav.findPath(bot.seat.x, bot.seat.z, bot.desk.x, bot.desk.z);
    assert.ok(home.length >= 2, `${id} seat to desk`);
    for (let i = 1; i < home.length; i += 1) {
      assert.equal(nav.lineClear(home[i - 1].x, home[i - 1].z, home[i].x, home[i].z), true, `${id} home ${i}`);
    }
    const path = nav.findPath(bot.desk.x, bot.desk.z, bot.bench.x, bot.bench.z);
    assert.ok(path.length >= 2, id);
    for (let i = 1; i < path.length; i += 1) {
      assert.equal(
        nav.lineClear(path[i - 1].x, path[i - 1].z, path[i].x, path[i].z),
        true,
        `${id} segment ${i}`,
      );
    }
  }
});

test('every avatar shape builds a matte mesh', () => {
  const shapes = [...new Set(BOTS.map((bot) => bot.shape))];
  assert.ok(shapes.length >= 12);
  for (const shape of shapes) {
    const group = buildShape(shape, '#3a78e0');
    assert.ok(group.children.length > 0, shape);
  }
});
