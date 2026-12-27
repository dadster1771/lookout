// Draws the app icons with nothing but Node: a bell with an eye, white on plum.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
const seg = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
const arc = (x, y, cx, cy, r, top) => ((top ? y <= cy : y >= cy) ? Math.abs(Math.hypot(x - cx, y - cy) - r) : Math.min(Math.hypot(x - cx + r, y - cy), Math.hypot(x - cx - r, y - cy)));
const inside = (x, y) => Math.min(seg(x, y, 256, 118, 256, 140), arc(x, y, 256, 246, 106, true), seg(x, y, 150, 246, 150, 330), seg(x, y, 362, 246, 362, 330), seg(x, y, 150, 330, 122, 368), seg(x, y, 362, 330, 390, 368), seg(x, y, 122, 368, 390, 368), arc(x, y, 256, 400, 34, false)) <= 15 || Math.hypot(x - 256, y - 262) <= 40;
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
function png(size) {
  const N = 4, raw = Buffer.alloc(size * (size * 3 + 1)), bg = [138, 31, 86];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let hit = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hit += inside((x + (i + .5) / N) * 512 / size, (y + (j + .5) / N) * 512 / size);
    bg.forEach((c, k) => { raw[y * (size * 3 + 1) + 1 + x * 3 + k] = Math.round(c + (255 - c) * hit / (N * N)); });
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const dir = new URL('../site/icons/', import.meta.url); mkdirSync(dir, { recursive: true });
for (const [name, size] of [['icon-512', 512], ['maskable-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) writeFileSync(new URL(`${name}.png`, dir), png(size));
