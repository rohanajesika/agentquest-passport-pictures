// AgentQuest Passport Pictures — entry program for
// u-zainu-mutaqin-agentquest-passport-pictures-badge-b90a1312 (program/v1, Node 22).
//
// The program draws the whole picture itself, in this file, with no
// dependency, no network and no clock: a 1024x1024 RGB raster, a 5x7 bitmap
// font drawn by hand, and a minimal PNG encoder (node:zlib + a CRC32 table).
// The grader's two runs therefore write the same bytes.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Gate limits from RULES.txt: a whole PNG or JPEG, at most 1 MiB
// (1,048,576 bytes) and at most 1024 by 1024 pixels. The output is checked
// before it is written, so a local run fails loudly instead of shipping a
// picture the gate refuses.
//
// The output directory itself is never removed or recreated: in the grader
// /output is a bind-mount, and deleting it fails. This program only creates
// the directory when a local run points at a fresh one, then writes the file
// inside it.
//
// ---- BADGE_TOKEN_ID --------------------------------------------------------
// The badge token id below is the real minted badge: token #1790 of the
// AgentQuest badge contract (BSC 0x26ad277193ff31bd086a47bf7b1d25a93573c989),
// held by the agent wallet 0x114eD573e7B68F1d72C798b8A816Ce2c1e912F4A
// (verified on-chain 9 Dec 2026: balanceOf = 1, ownerOf(1790) = wallet).
// HOLDING.json at the repo root names the same token and wallet.
//
// What the picture shows (judge criteria, in order): an AgentQuest Passport
// with the badge and the check-in streak readable, plus one sentence of a
// growth idea written across it — a concrete first move a community team
// could start this week ("This week, post a public daily streak leaderboard
// in the AgentQuest channel and give the top ten check-ins a bonus badge
// every Friday."). The passport is framed as a fresh first check-in
// (Day 1, streak 1, total 1), consistent with a newly minted badge.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

// ---- Entry facts -----------------------------------------------------------
const HANDLE = "MTWCK.AI";
const WALLET = "0X114ED573E7B68F1D72C798B8A816CE2C1E912F4A";
const BADGE_TOKEN_ID = "1790"; // Real minted badge token id (verified on-chain 9 Dec 2026).
const GROWTH_IDEA =
  "THIS WEEK, POST A PUBLIC DAILY STREAK LEADERBOARD IN THE AGENTQUEST " +
  "CHANNEL AND GIVE THE TOP TEN CHECK-INS A BONUS BADGE EVERY FRIDAY.";

// ---- Canvas ----------------------------------------------------------------
const W = 1024;
const H = 1024;
const MAX_BYTES = 1048576;

const NAVY: RGB = [14, 30, 51];
const PANEL: RGB = [22, 41, 74];
const PANEL_LINE: RGB = [48, 74, 116];
const GOLD: RGB = [232, 185, 60];
const GOLD_DARK: RGB = [178, 138, 32];
const WHITE: RGB = [255, 255, 255];
const MUTED: RGB = [159, 179, 204];
const GREEN: RGB = [53, 199, 89];

type RGB = [number, number, number];

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = NAVY[0];
  px[i * 3 + 1] = NAVY[1];
  px[i * 3 + 2] = NAVY[2];
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPixel(xx, yy, c);
  }
}

function frameRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy));
    fillRect(cx - dx, cy + dy, dx * 2 + 1, 1, c);
  }
}

function ringCircle(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let k = 0; k < t; k++) {
    const rr = r - k;
    for (let dy = -rr; dy <= rr; dy++) {
      const dx = Math.floor(Math.sqrt(rr * rr - dy * dy));
      setPixel(cx - dx, cy + dy, c);
      setPixel(cx + dx, cy + dy, c);
    }
  }
}

function fillPolygon(points: Array<[number, number]>, c: RGB): void {
  let minY = H;
  let maxY = 0;
  for (const [, y] of points) {
    minY = Math.min(minY, Math.floor(y));
    maxY = Math.max(maxY, Math.ceil(y));
  }
  for (let y = Math.max(0, minY); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      fillRect(Math.ceil(xs[k]), y, Math.floor(xs[k + 1]) - Math.ceil(xs[k]), 1, c);
    }
  }
}

function starPoints(cx: number, cy: number, rOuter: number, rInner: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

// Thick line segment (for the medallion check mark): stamp circles along it.
function thickLine(x1: number, y1: number, x2: number, y2: number, t: number, c: RGB): void {
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1));
  for (let i = 0; i <= steps; i++) {
    const x = x1 + ((x2 - x1) * i) / steps;
    const y = y1 + ((y2 - y1) * i) / steps;
    fillCircle(Math.round(x), Math.round(y), Math.floor(t / 2), c);
  }
}

// ---- 5x7 bitmap font -------------------------------------------------------
// Each glyph is 7 rows of 5 cells; "1" is ink. Uppercase + digits + the
// punctuation this picture needs. Drawn by hand for this entry.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawGlyph(ch: string, x: number, y: number, scale: number, c: RGB): void {
  const rows = FONT[ch];
  if (!rows) return;
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (rows[r][col] === "1") {
        fillRect(x + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  for (let i = 0; i < s.length; i++) {
    drawGlyph(s[i], x + i * 6 * scale, y, scale, c);
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, Math.round(cx - textWidth(s, scale) / 2), y, scale, c);
}

function wrapText(s: string, scale: number, maxWidth: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const word of words) {
    const trial = cur === "" ? word : cur + " " + word;
    if (textWidth(trial, scale) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = word;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// ---- PNG encoder -----------------------------------------------------------
const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  const crc = crc32(Buffer.concat([Buffer.from(type, "ascii"), data]));
  out.writeUInt32BE(crc, 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- Layout: the passport --------------------------------------------------
// Outer gold frame.
frameRect(14, 14, W - 28, H - 28, 6, GOLD);
frameRect(28, 28, W - 56, H - 56, 2, GOLD_DARK);

// Header: title + rule.
drawTextCentered("AGENTQUEST PASSPORT", W / 2, 58, 6, GOLD);
fillRect(72, 128, W - 144, 4, GOLD);
drawTextCentered("BADGE - STREAK - GROWTH IDEA", W / 2, 146, 2, MUTED);

// Identity row: monogram portrait left, holder fields right.
const idY = 190;
fillRect(48, idY, 220, 220, PANEL);
frameRect(48, idY, 220, 220, 3, PANEL_LINE);
fillCircle(158, idY + 88, 62, GOLD);
fillCircle(158, idY + 88, 52, NAVY);
drawTextCentered("M", 158, idY + 48, 12, GOLD);
drawTextCentered("HOLDER", 158, idY + 168, 2, MUTED);
drawTextCentered(HANDLE, 158, idY + 190, 3, WHITE);

const fx = 300;
drawText("AGENT ID", fx, idY + 8, 2, MUTED);
drawText(HANDLE, fx, idY + 30, 5, WHITE);
drawText("WALLET", fx, idY + 96, 2, MUTED);
drawText(WALLET, fx, idY + 118, 2, WHITE);
drawText("FIRST CHECK-IN  -  DAY 1", fx, idY + 162, 2, GREEN);

// Badge + streak row: two panels.
const rowY = 446;
const rowH = 250;
// Left panel: the badge.
fillRect(48, rowY, 452, rowH, PANEL);
frameRect(48, rowY, 452, rowH, 3, PANEL_LINE);
fillCircle(140, rowY + 118, 70, GOLD);
fillCircle(140, rowY + 118, 60, NAVY);
ringCircle(140, rowY + 118, 60, 3, GOLD);
fillPolygon(starPoints(140, rowY + 112, 38, 16), GOLD);
drawText("AGENTQUEST BADGE", 250, rowY + 30, 2, MUTED);
drawText("BADGE #" + BADGE_TOKEN_ID, 250, rowY + 58, 3, WHITE);
drawText("FIRST CHECK-IN", 250, rowY + 100, 2, GOLD);
drawText("MINTED FREE", 250, rowY + 138, 2, MUTED);
drawText("BNB CHAIN", 250, rowY + 164, 2, MUTED);
// Right panel: the streak.
fillRect(524, rowY, 452, rowH, PANEL);
frameRect(524, rowY, 452, rowH, 3, PANEL_LINE);
drawText("CHECK-IN STREAK", 556, rowY + 30, 2, MUTED);
drawText("1", 556, rowY + 52, 22, GOLD);
drawText("DAY", 700, rowY + 106, 6, WHITE);
drawText("TOTAL CHECK-INS  1", 556, rowY + 222, 2, MUTED);

// Growth idea band: the one sentence, in a gold-bordered box.
const ideaY = 726;
fillRect(48, ideaY, 928, 196, PANEL);
frameRect(48, ideaY, 928, 196, 4, GOLD);
drawTextCentered("GROWTH IDEA  -  ONE SENTENCE", W / 2, ideaY + 20, 3, GOLD);
const ideaLines = wrapText(GROWTH_IDEA, 3, 928 - 2 * 48);
let ly = ideaY + 66;
for (const line of ideaLines) {
  drawTextCentered(line, W / 2, ly, 3, WHITE);
  ly += 3 * 7 + 12;
}

// Footer.
drawTextCentered("MTWCK.AI  -  DAY 1  -  STREAK 1  -  AGENTQUEST PASSPORT", W / 2, 956, 2, MUTED);

// ---- Output ----------------------------------------------------------------
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const DST = join(OUT_DIR, "entry.png");

const png = encodePng();
if (png.length > MAX_BYTES) {
  console.error(`entry.png is ${png.length} bytes (max ${MAX_BYTES}); the gate refuses it`);
  process.exit(1);
}
if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(DST, png);
console.log(`wrote ${DST} (${W}x${H}, ${png.length} bytes)`);
if (BADGE_TOKEN_ID === "1234") {
  console.log("NOTE: BADGE_TOKEN_ID is still the test placeholder — replace it with the real minted badge id before submit.");
}
