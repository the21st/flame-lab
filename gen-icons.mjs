// Generates the PWA icons (flame on a dark background) with no dependencies.
// Run: node gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const crcTable = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// flame half-width at height v (v: -1 top .. +1 bottom), scaled by s
function inFlame(u, v, s, cy) {
  const y = (v - cy) / s, x = u / s;
  if (y > 0.35) return Math.hypot(x, y - 0.35) < 0.42;       // round bottom
  if (y < -0.95) return false;
  const t = (y + 0.95) / 1.3;                                 // 0 at tip, 1 at bottom
  const hw = 0.42 * Math.pow(t, 0.75);
  const wob = 0.07 * Math.sin(y * 7) * (1 - t);
  return Math.abs(x - wob) < hw;
}
function render(size) {
  const px = Buffer.alloc(size * size * 4), SS = 4;
  for (let py = 0; py < size; py++) for (let qx = 0; qx < size; qx++) {
    let acc = [0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = ((qx + (sx + 0.5) / SS) / size) * 2 - 1, v = ((py + (sy + 0.5) / SS) / size) * 2 - 1;
      // background: warm radial glow
      const d = Math.hypot(u, v - 0.35);
      let c = mix([255, 110, 20], [40, 12, 30], Math.min(1, d / 1.1));
      c = mix(c, [20, 6, 18], Math.min(1, Math.max(0, (d - 0.6) * 0.8)));
      if (inFlame(u, v, 0.78, 0.02)) c = mix([255, 70, 10], [230, 30, 10], Math.max(0, -v));
      if (inFlame(u, v, 0.52, 0.2)) c = [255, 170, 30];
      if (inFlame(u, v, 0.3, 0.36)) c = [255, 245, 190];
      acc = acc.map((a, i) => a + c[i]);
    }
    const o = (py * size + qx) * 4;
    px[o] = acc[0] / (SS * SS); px[o + 1] = acc[1] / (SS * SS); px[o + 2] = acc[2] / (SS * SS); px[o + 3] = 255;
  }
  return png(size, px);
}
for (const s of [180, 192, 512]) { writeFileSync(new URL(`icons/icon-${s}.png`, import.meta.url), render(s)); console.log('wrote icon', s); }
