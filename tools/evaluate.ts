/** Measures a reader on labelled photos: npm run evaluate -- <folder> [--reader classic] */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, parse } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type { Tile } from '../src/game/rules';
import { loadCv } from '../src/reader/classic/cv';
import type { RgbaImage } from '../src/reader/classic/geometry';
import { readTiles } from '../src/reader/classic/readTiles';
import type { DetectedTile } from '../src/reader/types';
import { scorePhoto, summarise, type PhotoScore } from './score';

type NodeReader = (photo: RgbaImage) => Promise<DetectedTile[]>;

/** Add a new engine here to compare it on the same photos. */
const READERS: Record<string, NodeReader> = {
  classic: async (photo) => readTiles((await loadCv()).cv, photo),
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readLabel(file: string): Tile[] {
  if (!existsSync(file)) fail(`Missing label: ${file}`);
  let tiles: unknown;
  try {
    tiles = JSON.parse(readFileSync(file, 'utf8')).tiles;
  } catch {
    fail(`Not valid JSON: ${file}`);
  }
  const isValue = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 12;
  if (!Array.isArray(tiles) || !tiles.every((t) => Array.isArray(t) && t.length === 2 && t.every(isValue)))
    fail(`Expected {"tiles": [[7,4],[12,3]]} with numbers 0-12 in ${file}`);
  return tiles as Tile[];
}

async function loadPhoto(file: string): Promise<RgbaImage> {
  const { data, info } = await sharp(file)
    .rotate() // follow the phone's orientation tag
    .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { reader: { type: 'string', default: 'classic' } },
});
const folder = positionals[0] ?? fail('Usage: npm run evaluate -- <folder> [--reader classic]');
const reader = READERS[values.reader] ?? fail(`Unknown reader "${values.reader}". Known: ${Object.keys(READERS).join(', ')}`);
if (!existsSync(folder)) fail(`No such folder: ${folder}`);
const photos = readdirSync(folder).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
if (photos.length === 0) fail(`No JPEG, PNG or WebP photos in ${folder}`);

const scores: PhotoScore[] = [];
const times: number[] = [];
for (const name of photos) {
  const expected = readLabel(join(folder, `${parse(name).name}.json`));
  const photo = await loadPhoto(join(folder, name));
  const started = performance.now();
  const tiles = await reader(photo);
  times.push(performance.now() - started);
  const s = scorePhoto(expected, tiles);
  scores.push(s);
  const flagged = tiles.filter((t) => t.needsReview).length;
  console.log(
    `${name}: found ${s.found}/${s.expected}, correct ${s.correct}, flagged ${flagged}, corrections ${s.corrections}` +
      (s.silentWrong ? `, WRONG WITHOUT A FLAG ${s.silentWrong}` : ''),
  );
}

const total = (pick: (s: PhotoScore) => number) => scores.reduce((sum, s) => sum + pick(s), 0);
const percent = (v: number) => `${Math.round(v * 1000) / 10}%`;
const { easyShare, silentShare, verdict } = summarise(scores);
console.log(`
Reader: ${values.reader}, ${photos.length} photos
Tiles found:                        ${total((s) => s.found)} of ${total((s) => s.expected)}
Tiles correct:                      ${total((s) => s.correct)}
Tiles missed:                       ${total((s) => Math.max(0, s.expected - s.found))}
Scans needing at most one fix:      ${percent(easyShare)} (target 90% or more)
Scans with an unflagged wrong tile: ${percent(silentShare)} (target 5% or less)
Median time on this computer:       ${Math.round(times.sort((a, b) => a - b)[times.length >> 1])} ms
Verdict: ${verdict}`);
process.exit(0);
