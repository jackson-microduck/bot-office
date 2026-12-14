import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

test('the site is an installable standalone app', () => {
  const html = readFileSync(path.join(root, 'client/index.html'), 'utf8');
  assert.match(html, /manifest\.webmanifest/);
  assert.match(html, /apple-mobile-web-app-capable/);
  assert.match(html, /apple-touch-icon/);
  const manifest = JSON.parse(readFileSync(path.join(root, 'client/public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
  for (const icon of manifest.icons) {
    assert.ok(readFileSync(path.join(root, 'client/public', icon.src)));
  }
  assert.ok(readFileSync(path.join(root, 'client/public/icons/apple-touch-icon.png')));
  const worker = readFileSync(path.join(root, 'client/public/sw.js'), 'utf8');
  assert.match(worker, /\/api\//);
  const yaml = readFileSync(path.join(root, 'render.yaml'), 'utf8');
  assert.match(yaml, /npm install && npm run build/);
  assert.match(yaml, /npm start/);
  assert.match(yaml, /OFFICE_PASSWORD/);
  assert.match(yaml, /REPORT_KEY/);
});
