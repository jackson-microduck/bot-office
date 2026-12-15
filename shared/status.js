// Working status is stale after 10 minutes.
// A warning shows only when the feed has failed, or gone quiet, for 45 minutes.
// Idle on its own is normal and is not a warning.

export const STALE_MS = 10 * 60 * 1000;
export const QUIET_MS = 45 * 60 * 1000;
export const HEARTBEAT_MS = 5 * 60 * 1000;

export const REPORT_STATUSES = ['started', 'milestone', 'waiting', 'error', 'done', 'idle'];

const WORKING = new Set(['started', 'milestone']);

export function effectiveStatus(row, now) {
  if (!row) {
    return {
      status: 'idle',
      unknown: true,
      stale: false,
      text: '',
      handoffTo: null,
      updatedAt: null,
    };
  }
  const age = now - row.updatedAt;
  if (WORKING.has(row.status) && age > STALE_MS) {
    return {
      status: 'stale',
      unknown: false,
      stale: true,
      text: row.text || '',
      handoffTo: null,
      updatedAt: row.updatedAt,
      rawStatus: row.status,
    };
  }
  return {
    status: row.status,
    unknown: false,
    stale: false,
    text: row.text || '',
    handoffTo: row.status === 'done' ? row.handoffTo || null : null,
    updatedAt: row.updatedAt,
    rawStatus: row.status,
  };
}

export function statusLabel(status) {
  switch (status) {
    case 'started':
    case 'milestone':
      return 'Working';
    case 'waiting':
      return 'Waiting on you';
    case 'error':
      return 'Error';
    case 'done':
      return 'Done';
    case 'stale':
      return 'Stale';
    case 'idle':
    default:
      return 'Idle';
  }
}

/**
 * @returns {string|null} warning text, or null when the feed is fine
 */
export function feedWarning({ now, failingSince, heartbeatAt, serverNow }) {
  if (failingSince != null && now - failingSince >= QUIET_MS) {
    return 'The office feed has been unreachable for 45 minutes. Status might be out of date.';
  }
  if (heartbeatAt != null && serverNow != null && serverNow - heartbeatAt >= QUIET_MS) {
    return 'The office feed has been quiet for 45 minutes. Status might be out of date.';
  }
  return null;
}

export function cleanText(value) {
  if (value == null) return '';
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length > 160) return null;
  return text;
}

// Jackson's status circle: clear ring when idle, green when working,
// red when he is needed, red with "!" on an error.
export function markerKind(view) {
  if (!view || view.unknown) return 'clear';
  if (view.status === 'started' || view.status === 'milestone') return 'work';
  if (view.status === 'waiting') return 'wait';
  if (view.status === 'error') return 'error';
  return 'clear';
}

// Filter chips and the header counts. Done and stale sit with idle.
export function statusBucket(view) {
  if (!view || view.unknown) return 'none';
  if (view.status === 'started' || view.status === 'milestone') return 'working';
  if (view.status === 'waiting') return 'waiting';
  if (view.status === 'error') return 'error';
  return 'idle';
}
