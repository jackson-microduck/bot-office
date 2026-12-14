import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { createMemoryStore } from '../server/store.js';

const PASSWORD = 'test-office-password';
const REPORT_KEY = 'test-report-key';

async function listen(options = {}) {
  const store = options.store ?? createMemoryStore();
  const app = await createApp({
    password: PASSWORD,
    reportKey: REPORT_KEY,
    store,
    rateLimit: options.rateLimit ?? 20,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    store,
    base: `http://127.0.0.1:${port}`,
    async close() {
      app.locals.stop();
      await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    },
  };
}

function cookieFrom(res) {
  const raw = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  const joined = raw.join(';') || res.headers.get('set-cookie') || '';
  const match = /office_session=([^;]+)/.exec(joined);
  return match ? match[1] : '';
}

test('health check is public and state is not', async () => {
  const api = await listen();
  try {
    const health = await fetch(`${api.base}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });
    const state = await fetch(`${api.base}/api/state`);
    assert.equal(state.status, 401);
    const body = await state.json();
    assert.deepEqual(body, { error: 'unauthorized' });
    assert.equal(JSON.stringify(body).includes('Math'), false);
  } finally {
    await api.close();
  }
});

test('login cookie unlocks reads and logout locks them again', async () => {
  const api = await listen();
  try {
    const wrong = await fetch(`${api.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'nope' }),
    });
    assert.equal(wrong.status, 401);

    const login = await fetch(`${api.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    assert.equal(login.status, 200);
    const cookie = cookieFrom(login);
    assert.ok(cookie);

    const state = await fetch(`${api.base}/api/state`, { headers: { cookie: `office_session=${cookie}` } });
    assert.equal(state.status, 200);
    const body = await state.json();
    assert.equal(body.persistence, 'memory');
    assert.equal(body.usage, null);
    assert.ok(body.bots.every((bot) => bot.unknown && bot.status === 'idle'));

    const logout = await fetch(`${api.base}/api/logout`, { method: 'POST' });
    const cleared = cookieFrom(logout);
    const again = await fetch(`${api.base}/api/state`, {
      headers: { cookie: `office_session=${cleared || 'gone'}` },
    });
    assert.equal(again.status, 401);
  } finally {
    await api.close();
  }
});

test('reports require the report key and update the feed', async () => {
  const api = await listen();
  try {
    const missing = await fetch(`${api.base}/api/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bot: 'Math', status: 'started', text: 'Chapter 4' }),
    });
    assert.equal(missing.status, 401);

    const badBot = await fetch(`${api.base}/api/report`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({ bot: 'Riding', status: 'started', text: 'nope' }),
    });
    assert.equal(badBot.status, 400);

    const badStatus = await fetch(`${api.base}/api/report`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({ bot: 'Math', status: 'busy', text: 'nope' }),
    });
    assert.equal(badStatus.status, 400);

    const report = await fetch(`${api.base}/api/report`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({ bot: 'JJ😂', status: 'started', text: 'Checking chat' }),
    });
    assert.equal(report.status, 200);

    const handoff = await fetch(`${api.base}/api/report`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({
        bot: 'Desky',
        status: 'done',
        text: 'Ready for review',
        handoff_to: 'Osmo · Bot Manager',
      }),
    });
    assert.equal(handoff.status, 200);

    const login = await fetch(`${api.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    const cookie = cookieFrom(login);
    const state = await fetch(`${api.base}/api/state`, { headers: { cookie: `office_session=${cookie}` } });
    const body = await state.json();
    assert.equal(body.bots.find((bot) => bot.id === 'jj').status, 'started');
    assert.equal(body.bots.find((bot) => bot.id === 'jj').text, 'Checking chat');
    const desky = body.bots.find((bot) => bot.id === 'desky');
    assert.equal(desky.status, 'done');
    assert.equal(desky.handoffTo, 'osmo');
    assert.equal(body.feed.length, 2);
  } finally {
    await api.close();
  }
});

test('usage report is hidden until sent and rejected when malformed', async () => {
  const api = await listen();
  try {
    const bad = await fetch(`${api.base}/api/usage`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({ percent_left: 140, resets_at: 'tomorrow' }),
    });
    assert.equal(bad.status, 400);

    const ok = await fetch(`${api.base}/api/usage`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${REPORT_KEY}`,
      },
      body: JSON.stringify({ percent_left: 72.5, resets_at: '2026-12-21T06:00:00Z' }),
    });
    assert.equal(ok.status, 200);

    const login = await fetch(`${api.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    const state = await fetch(`${api.base}/api/state`, {
      headers: { cookie: `office_session=${cookieFrom(login)}` },
    });
    const body = await state.json();
    assert.equal(body.usage.percentLeft, 72.5);
    assert.equal(body.usage.resetsAt, '2026-12-21T06:00:00.000Z');
  } finally {
    await api.close();
  }
});

test('too many bad passwords get a 429', async () => {
  const api = await listen({ rateLimit: 2 });
  try {
    for (let i = 0; i < 2; i += 1) {
      const res = await fetch(`${api.base}/api/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'wrong' }),
      });
      assert.equal(res.status, 401);
    }
    const blocked = await fetch(`${api.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: PASSWORD }),
    });
    assert.equal(blocked.status, 429);
  } finally {
    await api.close();
  }
});
