import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function crc32(buf) {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, crc]);
}

function png(size, rgba) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function draw(size, inset) {
  const rgba = Buffer.alloc(size * size * 4);
  const set = (x, y, r, g, b) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = 255;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) set(x, y, 30, 58, 42);
  }
  const bandTop = Math.floor(size * 0.62);
  const bandH = Math.floor(size * 0.1);
  const colors = [
    [143, 206, 134],
    [169, 199, 232],
    [240, 196, 138],
  ];
  colors.forEach((color, index) => {
    for (let y = bandTop + index * bandH; y < bandTop + (index + 1) * bandH; y += 1) {
      for (let x = inset; x < size - inset; x += 1) set(x, y, color[0], color[1], color[2]);
    }
  });
  const cx = size / 2;
  const body = size * 0.22;
  const top = size * 0.18;
  for (let y = Math.floor(top + body * 0.35); y < top + body * 1.35; y += 1) {
    for (let x = Math.floor(cx - body * 0.55); x < cx + body * 0.55; x += 1) set(x, y, 30, 194, 212);
  }
  for (let row = 0; row < body * 0.55; row += 1) {
    const half = (row / (body * 0.55)) * body * 0.7;
    const y = Math.floor(top + row);
    for (let x = Math.floor(cx - half); x < cx + half; x += 1) set(x, y, 30, 194, 212);
  }
  const eyeY = Math.floor(top + body * 0.7);
  const eyeR = Math.max(2, size * 0.018);
  for (const side of [-1, 1]) {
    const eyeX = cx + side * body * 0.22;
    for (let y = -eyeR; y <= eyeR; y += 1) {
      for (let x = -eyeR; x <= eyeR; x += 1) {
        if (x * x + y * y <= eyeR * eyeR) set(Math.floor(eyeX + x), Math.floor(eyeY + y), 28, 36, 32);
      }
    }
  }
  return rgba;
}

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'public', 'icons');
mkdirSync(dir, { recursive: true });

function write(name, size, inset) {
  writeFileSync(path.join(dir, name), png(size, draw(size, inset)));
}

write('icon-192.png', 192, 0);
write('icon-512.png', 512, 0);
write('icon-512-maskable.png', 512, Math.floor(512 * 0.12));
write('apple-touch-icon.png', 180, 0);
console.log('icons written');
