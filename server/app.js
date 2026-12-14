import path from 'node:path';
import { timingSafeEqual, createHmac, createHash } from 'node:crypto';
import express from 'express';
import { resolveBot, validateTeam } from '../shared/team.js';
import { REPORT_STATUSES, cleanText, STALE_MS, QUIET_MS, HEARTBEAT_MS } from '../shared/status.js';
import { createMemoryStore } from './store.js';

const COOKIE = 'office_session';
const MAX_AGE = 60 * 60 * 24 * 30;

function digest(value) {
  return createHash('sha256').update(String(value), 'utf8').digest();
}

export function safeEqual(a, b) {
  const left = digest(a);
  const right = digest(b);
  return timingSafeEqual(left, right);
}

function sessionToken(password) {
  return createHmac('sha256', password).update('bot-office-session-v1').digest('hex');
}

function readCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

function cookieSecure(req) {
  const proto = req.get('x-forwarded-proto');
  return proto === 'https' || req.secure === true;
}

function sendCookie(res, req, token) {
  const bits = [
    `${COOKIE}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${MAX_AGE}`,
  ];
  if (cookieSecure(req)) bits.push('Secure');
  res.setHeader('Set-Cookie', bits.join('; '));
}

function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'local';
}

export async function createApp(options = {}) {
  validateTeam();
  const password = options.password ?? process.env.OFFICE_PASSWORD;
  const reportKey = options.reportKey ?? process.env.REPORT_KEY;
  if (!password || !reportKey) {
    throw new Error('Set OFFICE_PASSWORD and REPORT_KEY in the environment. They are not stored in the repo.');
  }
  const store = options.store ?? createMemoryStore();
  if (!options.store) await store.beat();
  const expectedSession = sessionToken(password);
  const limit = options.rateLimit ?? 12;
  const attempts = new Map();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20kb' }));

  function tooMany(req) {
    if (!limit) return false;
    const now = Date.now();
    const ip = clientIp(req);
    const row = attempts.get(ip);
    if (!row || now - row.start > 15 * 60 * 1000) {
      attempts.set(ip, { start: now, count: 1 });
      return;
    }
    row.count += 1;
  }

  function blocked(req) {
    if (!limit) return false;
    const row = attempts.get(clientIp(req));
    if (!row || Date.now() - row.start > 15 * 60 * 1000) return false;
    return row.count >= limit;
  }

  function authed(req) {
    const cookies = readCookies(req.get('cookie'));
    const got = cookies[COOKIE];
    if (!got) return false;
    return safeEqual(got, expectedSession);
  }

  function requireRead(req, res, next) {
    if (!authed(req)) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    next();
  }

  function requireReport(req, res, next) {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
    if (!match || !safeEqual(match[1], reportKey)) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    next();
  }

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/login', (req, res) => {
    const given = req.body?.password;
    if (typeof given !== 'string') {
      res.status(400).json({ error: 'password required' });
      return;
    }
    if (blocked(req)) {
      res.status(429).json({ error: 'too many tries' });
      return;
    }
    if (!safeEqual(given, password)) {
      tooMany(req);
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    sendCookie(res, req, expectedSession);
    res.json({ ok: true });
  });

  app.post('/api/logout', (_req, res) => {
    clearCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/state', requireRead, async (_req, res, next) => {
    try {
      const state = await store.getState(Date.now());
      res.json({
        ...state,
        persistence: store.kind,
        staleMs: STALE_MS,
        quietMs: QUIET_MS,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/report', requireReport, async (req, res, next) => {
    try {
      const body = req.body || {};
      const bot = resolveBot(body.bot);
      if (!bot) {
        res.status(400).json({ error: 'unknown bot' });
        return;
      }
      if (!REPORT_STATUSES.includes(body.status)) {
        res.status(400).json({ error: 'bad status' });
        return;
      }
      const text = cleanText(body.text);
      if (text == null) {
        res.status(400).json({ error: 'text must be a short string' });
        return;
      }
      let handoffTo = null;
      if (body.handoff_to != null && body.handoff_to !== '') {
        if (body.status !== 'done') {
          res.status(400).json({ error: 'handoff_to is only allowed when status is done' });
          return;
        }
        const target = resolveBot(body.handoff_to);
        if (!target) {
          res.status(400).json({ error: 'unknown handoff_to' });
          return;
        }
        if (target.id === bot.id) {
          res.status(400).json({ error: 'a bot cannot hand off to itself' });
          return;
        }
        handoffTo = target.id;
      }
      await store.addReport({ botId: bot.id, status: body.status, text, handoffTo });
      console.log(`report bot=${bot.id} status=${body.status}`);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/usage', requireReport, async (req, res, next) => {
    try {
      const percent = Number(req.body?.percent_left);
      const resetsAt = req.body?.resets_at;
      if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
        res.status(400).json({ error: 'percent_left must be a number from 0 to 100' });
        return;
      }
      const parsed = typeof resetsAt === 'string' ? Date.parse(resetsAt) : Number.NaN;
      if (!Number.isFinite(parsed)) {
        res.status(400).json({ error: 'resets_at must be a date time' });
        return;
      }
      await store.setUsage({ percentLeft: percent, resetsAt: new Date(parsed).toISOString() });
      console.log('usage report stored');
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });

  const dist = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'dist');
  app.use(
    express.static(dist, {
      index: 'index.html',
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js') || filePath.endsWith('.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );
  app.get('/', (_req, res) => {
    res.sendFile(path.join(dist, 'index.html'), (error) => {
      if (error) res.status(404).type('text').send('Bot Office is not built yet. Run npm run build.');
    });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'bad json' });
      return;
    }
    console.error(error instanceof Error ? error.message : 'server error');
    if (!res.headersSent) res.status(500).json({ error: 'server error' });
  });

  const timer = setInterval(() => {
    store.beat().catch((error) => {
      console.error(error instanceof Error ? error.message : 'heartbeat failed');
    });
  }, HEARTBEAT_MS);
  timer.unref?.();

  app.locals.store = store;
  app.locals.stop = () => {
    clearInterval(timer);
  };

  return app;
}
