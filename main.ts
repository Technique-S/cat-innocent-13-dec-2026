import { readFile, writeFile, mkdir, stat, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// The grader runs `node /bot/main.ts` with its working directory `/`, so a relative path names nothing:
// resolve the image against this file's own location (/bot/entry.png) instead.
const SRC = new URL('./entry.png', import.meta.url);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const MAX_BYTES = 1_048_576;

function parsePng(buf: Buffer): { width: number; height: number; bitDepth: number; colorType: number } {
  if (buf.length < 24) throw new Error('file too small to be a PNG');
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(sig)) throw new Error('not a PNG (bad signature)');
  if (buf.toString('ascii', 12, 16) !== 'IHDR') throw new Error('missing IHDR');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  return { width, height, bitDepth, colorType };
}

const bytes = await readFile(SRC);
const meta = parsePng(bytes);
if (meta.width !== 1024 || meta.height !== 1024) throw new Error(`expected 1024x1024, got ${meta.width}x${meta.height}`);
if (meta.bitDepth !== 8) throw new Error(`expected 8-bit, got ${meta.bitDepth}`);
if (meta.colorType !== 2 && meta.colorType !== 6) throw new Error(`expected RGB or RGBA, got colorType ${meta.colorType}`);
if (bytes.length > MAX_BYTES) throw new Error(`image is ${bytes.length} bytes, over the 1 MiB cap`);

await mkdir(outDir, { recursive: true });
const dst = join(outDir, 'entry.png');
await writeFile(dst, bytes);
await chmod(dst, 0o644); // the grader reads /output as another user: every file there must be readable by any user
const back = await readFile(dst);
const sha = createHash('sha256').update(bytes).digest('hex');
if (back.length !== bytes.length || !back.equals(bytes)) throw new Error('read-back mismatch after write');
const st = await stat(dst);
if (st.size !== bytes.length) throw new Error('written size differs from source');

console.log(JSON.stringify({
  ok: true,
  src: SRC,
  bytes: bytes.length,
  width: meta.width,
  height: meta.height,
  sha256: sha,
  out: dst,
}));
