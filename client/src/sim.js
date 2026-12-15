// A fake work day that runs only in the browser. It never writes to the server.

const LOOP = 48;

const SCRIPT = [
  { t: 0, id: 'jj', status: 'started', text: 'Opening the group chat' },
  { t: 0, id: 'roly', status: 'started', text: 'Planning game night' },
  { t: 0, id: 'maker', status: 'started', text: 'Sketching a build' },
  { t: 0, id: 'drip', status: 'started', text: 'Sorting outfits' },
  { t: 0, id: 'listey', status: 'started', text: 'Updating the list' },
  { t: 0, id: 'helix', status: 'error', text: 'A page blocked the login' },
  { t: 0, id: 'mailo', status: 'waiting', text: 'Need you before I send this' },
  { t: 0, id: 'mono', status: 'waiting', text: 'Can I place this order?' },
  { t: 0, id: 'alex', status: 'started', text: 'Reading the worksheet' },
  { t: 0, id: 'math', status: 'waiting', text: 'Stuck on problem 4' },
  { t: 0, id: 'english', status: 'started', text: 'Marking the paragraph' },
  { t: 0, id: 'science', status: 'started', text: 'Checking the lab notes' },
  { t: 0, id: 'geo', status: 'started', text: 'Labeling the map' },
  { t: 0, id: 'bible', status: 'waiting', text: 'Which chapter should I open?' },
  { t: 0, id: 'osmo', status: 'started', text: 'Reviewing the team' },
  { t: 0, id: 'desky', status: 'started', text: 'Watching the office' },
  { t: 0, id: 'micro-duck', status: 'waiting', text: 'Need a yes before I ping them' },
  { t: 0, id: 'school', status: 'started', text: 'Packing the folder' },
  { t: 6, id: 'roxy', status: 'done', text: 'Handing the flyer to Alex', handoffTo: 'alex' },
  { t: 14, id: 'science', status: 'milestone', text: 'Finished the first trial' },
  { t: 14, id: 'jj', status: 'milestone', text: 'Group chat is sorted' },
  { t: 22, id: 'math', status: 'started', text: 'Trying problem 4 again' },
  { t: 22, id: 'mailo', status: 'started', text: 'Sending it now' },
  { t: 30, id: 'desky', status: 'done', text: 'Posted the status board', handoffTo: 'osmo' },
  { t: 40, id: 'helix', status: 'started', text: 'Trying the page again' },
];

export function createSimulation(bots) {
  const byId = new Map(bots.map((bot) => [bot.id, bot]));
  let running = false;
  let startedAt = 0;

  function snapshot(now = performance.now()) {
    if (!running) return null;
    const elapsed = ((now - startedAt) % (LOOP * 1000)) / 1000;
    // The loop clock is performance.now(). The feed and header show wall-clock time.
    const loopStart = Date.now() - elapsed * 1000;
    const latest = new Map();
    const feed = [];
    for (const event of SCRIPT) {
      if (event.t > elapsed) continue;
      const createdAt = loopStart + event.t * 1000;
      latest.set(event.id, {
        id: event.id,
        status: event.status,
        text: event.text,
        handoffTo: event.handoffTo || null,
        updatedAt: createdAt,
        unknown: false,
        stale: false,
      });
      const bot = byId.get(event.id);
      feed.push({
        id: `${event.id}-${event.t}`,
        botId: event.id,
        name: bot?.name || event.id,
        status: event.status,
        text: event.text,
        handoffTo: event.handoffTo || null,
        createdAt,
      });
    }
    feed.sort((a, b) => b.createdAt - a.createdAt);
    const views = bots.map((bot) => {
      return (
        latest.get(bot.id) || {
          id: bot.id,
          status: 'idle',
          text: '',
          handoffTo: null,
          updatedAt: null,
          unknown: false,
          stale: false,
        }
      );
    });
    const wall = Date.now();
    const resets = new Date(wall + 5 * 24 * 60 * 60 * 1000).toISOString();
    return {
      simulating: true,
      bots: views,
      feed,
      usage: { percentLeft: 64, resetsAt: resets, updatedAt: wall },
    };
  }

  return {
    start(now = performance.now()) {
      running = true;
      startedAt = now;
    },
    stop() {
      running = false;
    },
    get running() {
      return running;
    },
    snapshot,
  };
}
