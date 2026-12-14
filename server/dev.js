import { spawn } from 'node:child_process';

// Local development: API on PORT (default 8787) and Vite on 5173.
// OFFICE_PASSWORD and REPORT_KEY still have to be set in the environment.

const port = process.env.PORT || '8787';
const server = spawn(process.execPath, ['server/index.js'], {
  stdio: 'inherit',
  env: { ...process.env, PORT: port },
});
const vite = spawn('npx', ['vite', '--host', '0.0.0.0', '--port', '5173'], {
  stdio: 'inherit',
  env: process.env,
});

function stop(code) {
  server.kill('SIGTERM');
  vite.kill('SIGTERM');
  process.exit(code);
}

server.on('exit', (code) => stop(code ?? 0));
vite.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
