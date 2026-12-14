import { createApp } from './app.js';
import { openStore } from './store.js';

const store = await openStore();
const app = await createApp({ store });
const port = Number(process.env.PORT) || 8787;

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Bot Office listening on 0.0.0.0:${port} (${store.kind})`);
});

function shutdown() {
  app.locals.stop?.();
  server.close(() => {
    store.close().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
