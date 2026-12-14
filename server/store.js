import pg from 'pg';
import { BOTS } from '../shared/team.js';
import { effectiveStatus } from '../shared/status.js';

const FEED_LIMIT = 80;

function present(storeBots, feed, usage, heartbeatAt, now) {
  const byId = new Map(storeBots.map((row) => [row.botId, row]));
  const bots = BOTS.map((bot) => {
    const row = byId.get(bot.id) || null;
    const view = effectiveStatus(row, now);
    return {
      id: bot.id,
      name: bot.name,
      status: view.status,
      unknown: view.unknown,
      stale: view.stale,
      text: view.text,
      handoffTo: view.handoffTo,
      updatedAt: view.updatedAt,
    };
  });
  return {
    serverNow: now,
    heartbeatAt,
    usage,
    bots,
    feed: feed.slice(0, FEED_LIMIT),
  };
}

export function createMemoryStore() {
  let heartbeatAt = Date.now();
  const rows = new Map();
  const feed = [];
  let seq = 1;
  let usage = null;

  return {
    kind: 'memory',
    async beat(now = Date.now()) {
      heartbeatAt = now;
    },
    async addReport({ botId, status, text, handoffTo }, now = Date.now()) {
      const row = { botId, status, text, handoffTo: handoffTo || null, updatedAt: now };
      rows.set(botId, row);
      const line = {
        id: seq,
        botId,
        status,
        text,
        handoffTo: handoffTo || null,
        createdAt: now,
      };
      seq += 1;
      feed.unshift(line);
      if (feed.length > FEED_LIMIT) feed.length = FEED_LIMIT;
      return line;
    },
    async setUsage({ percentLeft, resetsAt }, now = Date.now()) {
      usage = { percentLeft, resetsAt, updatedAt: now };
      return usage;
    },
    async getState(now = Date.now()) {
      return present([...rows.values()], feed, usage, heartbeatAt, now);
    },
    async close() {},
  };
}

function pgOptions(connectionString) {
  const url = new URL(connectionString);
  const sslmode = url.searchParams.get('sslmode');
  const host = url.hostname;
  const neon = host.endsWith('neon.tech');
  if (sslmode) url.searchParams.delete('sslmode');
  const useSsl = neon || (sslmode && sslmode !== 'disable');
  return {
    connectionString: url.toString(),
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 3,
    connectionTimeoutMillis: 10000,
  };
}

async function migrate(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bot_status (
      bot_id TEXT PRIMARY KEY,
      status TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      handoff_to TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS feed_lines (
      id BIGSERIAL PRIMARY KEY,
      bot_id TEXT NOT NULL,
      status TEXT NOT NULL,
      text TEXT NOT NULL DEFAULT '',
      handoff_to TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS usage_report (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      percent_left DOUBLE PRECISION NOT NULL,
      resets_at TIMESTAMPTZ NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS office_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function ms(value) {
  if (!value) return null;
  return new Date(value).getTime();
}

export function createPgStore(pool) {
  return {
    kind: 'postgres',
    async beat(now = Date.now()) {
      await pool.query(
        `INSERT INTO office_meta (key, value) VALUES ('heartbeat', $1)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [String(now)],
      );
    },
    async addReport({ botId, status, text, handoffTo }, now = Date.now()) {
      const at = new Date(now);
      await pool.query(
        `INSERT INTO bot_status (bot_id, status, text, handoff_to, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (bot_id) DO UPDATE
           SET status = EXCLUDED.status,
               text = EXCLUDED.text,
               handoff_to = EXCLUDED.handoff_to,
               updated_at = EXCLUDED.updated_at`,
        [botId, status, text, handoffTo || null, at],
      );
      const inserted = await pool.query(
        `INSERT INTO feed_lines (bot_id, status, text, handoff_to, created_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [botId, status, text, handoffTo || null, at],
      );
      await pool.query(
        `DELETE FROM feed_lines
         WHERE id NOT IN (SELECT id FROM feed_lines ORDER BY id DESC LIMIT $1)`,
        [FEED_LIMIT],
      );
      return {
        id: Number(inserted.rows[0].id),
        botId,
        status,
        text,
        handoffTo: handoffTo || null,
        createdAt: now,
      };
    },
    async setUsage({ percentLeft, resetsAt }, now = Date.now()) {
      const at = new Date(now);
      const resets = new Date(resetsAt);
      await pool.query(
        `INSERT INTO usage_report (id, percent_left, resets_at, updated_at)
         VALUES (1, $1, $2, $3)
         ON CONFLICT (id) DO UPDATE
           SET percent_left = EXCLUDED.percent_left,
               resets_at = EXCLUDED.resets_at,
               updated_at = EXCLUDED.updated_at`,
        [percentLeft, resets, at],
      );
      return { percentLeft, resetsAt: resets.toISOString(), updatedAt: now };
    },
    async getState(now = Date.now()) {
      const [botsResult, feedResult, usageResult, beatResult] = await Promise.all([
        pool.query('SELECT bot_id, status, text, handoff_to, updated_at FROM bot_status'),
        pool.query(
          `SELECT id, bot_id, status, text, handoff_to, created_at
           FROM feed_lines ORDER BY id DESC LIMIT $1`,
          [FEED_LIMIT],
        ),
        pool.query('SELECT percent_left, resets_at, updated_at FROM usage_report WHERE id = 1'),
        pool.query(`SELECT value FROM office_meta WHERE key = 'heartbeat'`),
      ]);
      const storeBots = botsResult.rows.map((row) => ({
        botId: row.bot_id,
        status: row.status,
        text: row.text,
        handoffTo: row.handoff_to,
        updatedAt: ms(row.updated_at),
      }));
      const feed = feedResult.rows.map((row) => ({
        id: Number(row.id),
        botId: row.bot_id,
        status: row.status,
        text: row.text,
        handoffTo: row.handoff_to,
        createdAt: ms(row.created_at),
      }));
      const usageRow = usageResult.rows[0];
      const usage = usageRow
        ? {
            percentLeft: Number(usageRow.percent_left),
            resetsAt: new Date(usageRow.resets_at).toISOString(),
            updatedAt: ms(usageRow.updated_at),
          }
        : null;
      const heartbeatAt = beatResult.rows[0] ? Number(beatResult.rows[0].value) : now;
      return present(storeBots, feed, usage, heartbeatAt, now);
    },
    async close() {
      await pool.end();
    },
  };
}

export async function openStore() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    const store = createMemoryStore();
    await store.beat();
    return store;
  }
  const pool = new pg.Pool(pgOptions(databaseUrl));
  try {
    await pool.query('SELECT 1');
    await migrate(pool);
  } catch (error) {
    await pool.end().catch(() => {});
    const reason = error instanceof Error ? error.message : 'connection failed';
    throw new Error(`DATABASE_URL is set but Postgres did not connect (${reason}).`);
  }
  const store = createPgStore(pool);
  await store.beat();
  return store;
}
