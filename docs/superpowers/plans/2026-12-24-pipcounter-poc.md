# Pipcounter Proof of Concept Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-browser Mexican Train scorekeeper that reads a player's leftover tiles from a photo, using a tile reader that can be replaced.

**Architecture:** A static Preact app. Game rules and storage know nothing about images. Screens talk to a `TileReader` interface; the classic implementation runs OpenCV.js in a Web Worker around a pure `readTiles` function, so the same code runs in the browser, in Node tests and in the evaluation command. The reader finds centre dividers first and predicts everything else from them.

**Tech Stack:** TypeScript, Vite, Preact, `@techstark/opencv-js`, `vite-plugin-pwa`, Vitest (Node and browser mode), Playwright, `sharp` (development only)

**Spec:** `docs/superpowers/specs/2026-12-24-pipcounter-poc-design.md`

## Global Constraints

- iPhone Safari and Android Chrome. Desktop is optional.
- No server-side code. Photos never leave the phone; no analytics, web fonts or CDN requests.
- Double-12 set with coloured pips only; 2-8 players; 13 rounds, engine 12 down to 0.
- Never add a scanned score without confirmation.
- Only `src/reader/registry.ts` may import a concrete reader.
- Photos live in memory only. Only the game goes in `localStorage`.
- Photos are shrunk to at most 2048 px on the long edge before processing.
- Raw confidence, thresholds and palette never leave `src/reader/classic/`.
- TypeScript `strict`. Commit after each task, ending messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Do not deploy, or create a remote repository.

## Review Focus

1. A photo saved sideways with an EXIF rotation tag: tiles are read and outlined the right way up (Task 7).
2. Double-tapping the shutter or Save: one scan, one score (Task 10).
3. Leaving the scan screen or switching apps: camera stops, and restarts on return (Task 10).
4. A big hand of 30 small tiles: all found (Task 7).
5. Reloading during Check: the unsaved scan is lost, but the game and saved scores remain (Task 11).

## File Structure

| Path | Responsibility |
|---|---|
| `src/game/rules.ts` | Game state, scoring, standings, duplicates |
| `src/game/storage.ts` | Save and load one game |
| `src/reader/types.ts` | The reader boundary, exactly as in the spec |
| `src/reader/registry.ts` | Chooses the reader |
| `src/reader/fake.ts` | Scripted reader for UI tests |
| `src/reader/classic/geometry.ts` | Set measurements, layouts, palette |
| `src/reader/classic/cv.ts` | Loads OpenCV.js |
| `src/reader/classic/dividers.ts` | Finds and agrees on dividers |
| `src/reader/classic/plane.ts` | Tilt correction and tile prediction |
| `src/reader/classic/halves.ts` | Reads one straightened half |
| `src/reader/classic/readTiles.ts` | Runs the pipeline on raw pixels |
| `src/reader/classic/worker.ts`, `index.ts` | Worker, and the `TileReader` wrapper |
| `src/ui/*.tsx` | One file per screen, plus `App.tsx` |
| `tests/support/scene.ts` | Draws synthetic domino photos |
| `tools/evaluate.ts` | Accuracy report on labelled photos |
| `e2e/*.spec.ts` | Whole-app tests |

---

### Task 1: Project setup and game rules

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `.gitignore`, `src/game/rules.ts`; Test `src/game/rules.test.ts`

**Interfaces - Produces:**

```ts
type Tile = [number, number];
type Score = { kind: 'tiles'; tiles: Tile[] } | { kind: 'typed'; points: number } | { kind: 'out' };
interface Game {
  version: 1; players: string[]; doubleBlank: 0 | 50;
  round: number;                    // 0-12, the round being played
  scores: (Score | null)[][];       // [round][player], always 13 rows
  finished: boolean;
}
function newGame(players: string[], doubleBlank: 0 | 50): Game;   // trims; throws Error on invalid names
function engineFor(round: number): number;
function pointsFor(score: Score, doubleBlank: 0 | 50): number;
function setScore(game: Game, round: number, player: number, score: Score): Game;
function canAdvance(game: Game): boolean;
function advance(game: Game): Game;       // after round 12, sets finished
function endGame(game: Game): Game;
function standings(game: Game): { player: number; total: number; leading: boolean }[]; // lowest first
function duplicateTiles(game: Game, round: number, player: number, tiles: Tile[]):
  { tile: Tile; where: 'this-scan' | number }[];                  // number = other player's index
```

All functions return new objects and never mutate.

- [ ] **Step 1: Install tools.** Install nvm from its official repository, then Node 24 LTS, in the home folder (no sudo). Run `git init -b main`. Scaffold the files above with scripts `dev`, `build`, `test` (Node project), `test:browser`, `e2e`, `evaluate`, `typecheck`. Ignore `node_modules`, `dist`, `photos/`, test output.
- [ ] **Step 2: Check the browsers.** Run `npx playwright install chromium webkit`, then launch each and load `about:blank`. Expected: both start. Ubuntu 26.04 may not be supported by WebKit builds, and missing system libraries need sudo: if either fails, stop and tell James rather than dropping WebKit.
- [ ] **Step 3: Write the failing tests**

```ts
const g = () => newGame(['Ana', 'Ben'], 0);
test('rejects bad names', () => {
  for (const p of [['Ana'], ['Ana', ' '], ['Ana', 'ana'], Array.from({ length: 9 }, (_, i) => `P${i}`)])
    expect(() => newGame(p, 0)).toThrow();
});
test('engines run 12 to 0', () => { expect([engineFor(0), engineFor(12)]).toEqual([12, 0]); });
test('double blank uses the house rule', () => {
  const s: Score = { kind: 'tiles', tiles: [[0, 0], [7, 4]] };
  expect(pointsFor(s, 0)).toBe(11);
  expect(pointsFor(s, 50)).toBe(61);
  expect(pointsFor({ kind: 'out' }, 50)).toBe(0);
});
test('advances only when everyone has a score', () => {
  let x = setScore(g(), 0, 0, { kind: 'out' });
  expect(canAdvance(x)).toBe(false);
  x = setScore(x, 0, 1, { kind: 'typed', points: 9 });
  expect(advance(x).round).toBe(1);
});
test('ties share the lead', () => {
  expect(standings(g()).every(s => s.leading)).toBe(true);
});
test('editing an old round changes totals', () => {
  let x = setScore(g(), 0, 0, { kind: 'typed', points: 30 });
  x = setScore(x, 0, 0, { kind: 'typed', points: 5 });
  expect(standings(x).find(s => s.player === 0)!.total).toBe(5);
});
test('finds duplicates in either orientation', () => {
  const x = setScore(g(), 0, 0, { kind: 'tiles', tiles: [[7, 4]] });
  expect(duplicateTiles(x, 0, 1, [[4, 7]])).toEqual([{ tile: [4, 7], where: 0 }]);
  expect(duplicateTiles(x, 0, 1, [[1, 2], [2, 1]])).toEqual([{ tile: [2, 1], where: 'this-scan' }]);
  expect(duplicateTiles(x, 1, 1, [[4, 7]])).toEqual([]);
});
```

- [ ] **Step 4:** Run `npm test`. Expected: FAIL, `rules` not found.
- [ ] **Step 5:** Implement `src/game/rules.ts` to the signatures.
- [ ] **Step 6:** Run `npm test && npm run typecheck && npm run build`. Expected: all pass.
- [ ] **Step 7:** Commit everything, including `docs/` and `reference/`: `feat: project setup and game rules`.

### Task 2: Reader boundary, fake reader and contract tests

**Files:** Create `src/reader/types.ts`, `src/reader/fake.ts`, `src/reader/registry.ts`; Test `src/reader/contract.ts`, `src/reader/fake.browser.test.ts`

**Interfaces - Produces:** `TileReader`, `ScanResult`, `DetectedTile`, `HalfReading`, `ReviewReason`, `Point = { x: number; y: number }`, copied from the spec. Also:

```ts
function createReader(): TileReader;                       // registry; VITE_READER = 'classic' (default) | 'fake'
class FakeReader implements TileReader { constructor(next?: DetectedTile[] | Error) }
function readerContract(name: string, make: () => TileReader,
  samples: { blank: () => Promise<ImageBitmap>; oneTile: () => Promise<ImageBitmap> }): void;
```

By default the fake returns 7|4, 12|3 and a flagged 10|6 (`unclear-count` on the 10).

- [ ] **Step 1:** Write `readerContract`, asserting: `load()` twice is harmless; `blank` gives `tiles: []`; `oneTile` gives exactly one tile; `photoSize` equals the input size; every corner lies within the photo with 5 px tolerance; values are integers 0-12; `needsReview` is true whenever any half has reasons; **the input bitmap is still drawable after `read`**; two `read` calls started together both resolve; `read` after `dispose` rejects.
- [ ] **Step 2:** Run it on `FakeReader` with `npm run test:browser` in Chromium and WebKit. Expected: FAIL.
- [ ] **Step 3:** Implement the three source files. Until Task 7, the registry returns the fake for both settings. The fake returns no tiles for an all-white photo.
- [ ] **Step 4:** Run again. Expected: PASS in both browsers.
- [ ] **Step 5:** Commit `feat: replaceable tile reader boundary`.

### Task 3: Tile geometry and synthetic photos

**Files:** Create `src/reader/classic/geometry.ts`, `tests/support/scene.ts`; Test `tests/support/scene.test.ts`

**Interfaces - Produces:**

```ts
// Unit: divider length = 1. u runs along the divider from its centre; v runs away from it.
const GEOMETRY = { tileWidth: 1.25, tileLength: 2.5, dividerThickness: 1 / 12, pipRadius: 0.13, smallPipRadius: 0.11 };
const COLS = [-0.38, 0, 0.38]; const ROWS3 = [0.27, 0.625, 0.98]; const ROWS4 = [0.22, 0.49, 0.76, 1.03];
function layoutFor(value: number): { u: number; v: number; r: number }[];   // small radius for 10-12
type ColourClass = 'blue' | 'plum' | 'yellow' | 'orange' | 'grey' | 'dark';
const COLOUR_CLASS: Record<number, ColourClass>;  // 1 blue, 3 plum, 6 yellow, 10 orange, 4 & 12 grey, rest dark

interface RgbaImage { data: Uint8ClampedArray; width: number; height: number }
interface SceneTile { tile: Tile; x: number; y: number; angle: number; hideDivider?: boolean }
interface Scene { width: number; height: number; unit: number; tiles: SceneTile[]; surface?: 'plain' | 'wood';
  strayBars?: number; blur?: number; lightFalloff?: number; warmth?: number; tiltDegrees?: number }
function renderScene(scene: Scene): Promise<RgbaImage>;   // SVG rasterised by sharp, tilt by OpenCV
function randomScene(seed: number, count: number, options?: Partial<Scene>): Scene;  // seeded, no overlaps
```

Measurements were estimated from `reference/train_set.jpg`. Layout notes: in 2 and 3 the pip nearest the divider is on the positive-u side when v points down. 10 has middle pips at the first and last `ROWS4`; 11 adds one at v = 0.625. Draw each pip with a glint and each tile with rounded corners. `strayBars` draws dark bars on the surface with proportions like a divider's but varied lengths.

- [ ] **Step 1:** Write tests: `layoutFor(n).length === n` for 0-12; no two pips in a layout overlap; every pip lies inside its half; a rendered 6|0 scene has yellow at a known 6-pip position and white in the centre of the blank half.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Run tests, then render all 13 values to a PNG and compare it by eye with `reference/train_set.jpg`. Expected: PASS, and layouts match the picture.
- [ ] **Step 5:** Commit `feat: tile geometry and synthetic scenes`.

### Task 4: Divider detection

**Files:** Create `src/reader/classic/cv.ts`, `src/reader/classic/dividers.ts`; Test `src/reader/classic/dividers.test.ts`

**Interfaces - Consumes:** `RgbaImage`, `renderScene`. **Produces:**

```ts
function loadCv(): Promise<CV>;       // works in Node and in a module worker; resolves once
interface Divider { centre: Point; angle: number; length: number; thickness: number; lab: [number, number, number] }
function findCandidates(cv: CV, img: RgbaImage): Divider[];
function agreeOnDivider(candidates: Divider[]): Divider[];
```

Algorithm. *Candidates:* adaptive dark threshold, contours, `minAreaRect`; keep length/thickness 7-18, length at least 25 px, fill at least 0.8, and brighter tile face just beyond both ends and both long sides. *Agreement:* group candidates whose lengths are within a factor of 1.35 and whose Lab colours are within 25; keep the largest group, breaking ties by mean fill. Starting thresholds may be tuned against the tests. Free every OpenCV `Mat` in `finally`.

- [ ] **Step 1: Write failing tests**
  - `finds every divider at any angle`: 12 tiles, angles every 15 degrees; 12 dividers, centres within 3 px, angles within 2 degrees (modulo 180).
  - `ignores stray bars`: 8 tiles, `strayBars: 6`, wood surface; exactly 8 after agreement.
  - `does not mistake rows of dark pips`: 9|9, 11|11 and 12|12 with `blur: 2`; exactly 3.
  - `works in warm uneven light`: `warmth: 0.4, lightFalloff: 0.4`; all 8 found.
  - `single tile`: one divider. `empty table`: `[]`.
- [ ] **Step 2:** Run `npm test -- dividers`. Expected: FAIL.
- [ ] **Step 3:** Implement `cv.ts` and `dividers.ts`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: find centre dividers`.

### Task 5: Plane fitting and tile prediction

**Files:** Create `src/reader/classic/plane.ts`; Test `src/reader/classic/plane.test.ts`

**Interfaces - Consumes:** `Divider`, `GEOMETRY`. **Produces:**

```ts
interface Plane { toFlat(p: Point): Point; toPhoto(p: Point): Point; unit: number }  // unit = flat divider length
function fitPlane(dividers: Divider[], width: number, height: number): Plane;
interface TilePose { corners: [Point, Point, Point, Point]; place(half: 0 | 1, u: number, v: number): Point }
function predictTile(divider: Divider, plane: Plane): TilePose;   // photo pixels, clockwise corners
```

Algorithm. Scale coordinates to [-1, 1]. The correction has four parameters: two perspective terms (bottom row of the homography) and two affine terms (stretch and shear). Minimise the variance of log divider length after correction, plus a small penalty pulling parameters to zero, with a short Nelder-Mead search. With fewer than 6 dividers, or all of them within a quarter of the photo's area, use no correction and the median length. `place` puts half 0 on the side of corners 0-1; for both halves v points away from the divider, and u is rotated, not mirrored.

- [ ] **Step 1: Write failing tests**
  - `flat photo stays flat`: 10 dividers, no tilt; mapped points move by less than 1% of the unit.
  - `recovers tilt`: 12 tiles, `tiltDegrees: 15`; predicted corners within 6% of the unit of the true ones.
  - `three dividers`: uses the median length, no correction.
  - `toPhoto undoes toFlat` within 0.01 px.
  - `corners are clockwise, and corners 0-1 border half 0`.
- [ ] **Step 2:** Run `npm test -- plane`. Expected: FAIL.
- [ ] **Step 3:** Implement `plane.ts`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: predict tiles from dividers`.

### Task 6: Reading one half

**Files:** Create `src/reader/classic/halves.ts`; Test `src/reader/classic/halves.test.ts`

**Interfaces - Consumes:** `TilePose`, `layoutFor`, `COLOUR_CLASS`. **Produces:**

```ts
function straightenHalf(cv: CV, img: RgbaImage, pose: TilePose, half: 0 | 1): RgbaImage;  // 125x125, 100 px per unit, v down
function readHalf(cv: CV, patch: RgbaImage, dividerLab: [number, number, number]):
  { reading: HalfReading; fit: number; faceFraction: number };
```

Algorithm. *Mask:* pixels far in Lab from the tile face colour (the bright mode of the patch), with holes filled so glints do not split pips. *Pattern:* overlap (intersection over union) between the mask and each layout drawn as discs, taking the best shift within 0.06 units; accept either diagonal for 2 and 3. A mask smaller than half a pip means 0. *Flags:*

- lead over the runner-up below 0.08, or round-blob count differs from the value: `unclear-count`
- best overlap below 0.5: `unknown-layout`
- less than 75% of non-pip area is tile face: `partly-hidden`
- `colour-mismatch`: observed or expected class is blue, yellow or orange and they differ; or the value is 11 or 12 and the pips are respectively clearly lighter than, or as dark as, the divider. No other colour difference may flag a tile.

- [ ] **Step 1: Write failing tests**
  - `reads 0-12 without flags`, at blur 0 and 1.5.
  - `accepts slight misplacement`: patch shifted by 0.05 units.
  - `flags orange pips in a 12 layout` as `colour-mismatch`.
  - `does not flag an 8 with purple pips` or `a 9 with green pips`.
  - `flags a covered corner` as `partly-hidden`.
  - `flags a 9 with a smeared centre pip`: value 8 or 9, reasons not empty.
- [ ] **Step 2:** Run `npm test -- halves`. Expected: FAIL.
- [ ] **Step 3:** Implement `halves.ts`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat: read pips by layout`.

### Task 7: The complete classic reader

**Files:** Create `src/reader/classic/readTiles.ts`, `worker.ts`, `index.ts`; Modify `src/reader/registry.ts`; Test `src/reader/classic/readTiles.test.ts`, `src/reader/classic/classic.browser.test.ts`

**Interfaces - Consumes:** Tasks 2-6. **Produces:**

```ts
function readTiles(cv: CV, img: RgbaImage): DetectedTile[];     // pure, input already at most 2048 px
class ClassicReader implements TileReader {}                    // id 'classic'
```

`readTiles` runs dividers, plane, prediction, both halves. Drop predictions where under half the area is tile face. Where two tiles overlap by more than 20%, keep the better fit. Then look for bright regions within 20% of the predicted tile size that no tile covers, read them from their outline, set `needsReview` and add `partly-hidden`. With no dividers there is no scale, so return `[]`.

`ClassicReader.read` makes its own shrunken bitmap copy and transfers the copy to the worker, leaving the caller's bitmap intact. Requests carry an id. Corners are scaled back to photo pixels. A worker crash rejects every pending read.

- [ ] **Step 1: Write failing tests (Node)**
  - `reads all 91 tiles`: across several scenes, every tile exact, none flagged.
  - `reads 20 random scenes`: 5-15 tiles, wood, blur up to 1.5, falloff up to 0.3, tilt up to 10; exact match.
  - `reads touching tiles`: a 2 x 4 block with no gaps.
  - `reads 30 small tiles` in one 2048 px photo.
  - `flags a tile whose divider is hidden`, still found, with 6 normal tiles present.
  - `empty table and stray bars only` gives `[]`.
- [ ] **Step 2:** Run `npm test -- readTiles`. Expected: FAIL.
- [ ] **Step 3:** Implement `readTiles.ts` and run again. Expected: PASS.
- [ ] **Step 4:** Write browser tests: `readerContract('classic', ...)`; and `reads a photo with EXIF orientation 6`, where a JPEG made with `sharp` is opened by `createImageBitmap(file, { imageOrientation: 'from-image' })`, values are right and corners match the upright image.
- [ ] **Step 5:** Implement `worker.ts` and `index.ts`; make `classic` the registry default. Run `npm run test:browser`. Expected: PASS in Chromium and WebKit.
- [ ] **Step 6:** Commit `feat: classic tile reader`.

### Task 8: Evaluation command

**Files:** Create `tools/evaluate.ts`, `tools/score.ts`, `photos/README.md` (force-added past the ignore rule); Test `tools/score.test.ts`

**Interfaces - Consumes:** `readTiles`. **Produces:**

```ts
interface PhotoScore { found: number; expected: number; correct: number; corrections: number; silentWrong: number }
function scorePhoto(expected: Tile[], got: DetectedTile[]): PhotoScore;
```

Labels sit beside each photo: `IMG_1.jpg` and `IMG_1.json` containing `{"tiles": [[7,4],[12,3]]}`. Match tiles as unordered pairs, counting repeats. `corrections` is the larger of unmatched expected and unmatched read tiles. `silentWrong` counts unmatched read tiles with `needsReview: false`. The command takes a table of Node-runnable readers keyed by id, so a trained one is added with one line.

Usage: `npm run evaluate -- <folder> [--reader classic]`. It prints one row per photo, then totals: tiles found, tiles correct, scans needing at most one correction (target 90%), scans with a silent wrong tile (target at most 5%), missed tiles, median time, and KEEP or REPLACE. With fewer than 20 photos it prints `not enough photos for a verdict` instead.

- [ ] **Step 1:** Write `scorePhoto` tests: perfect; swapped halves count as correct; one flagged wrong tile (`corrections: 1, silentWrong: 0`); one unflagged wrong tile (`silentWrong: 1`); one missed tile (`corrections: 1`).
- [ ] **Step 2:** Run `npm test -- score`. Expected: FAIL. Implement both tools, reading EXIF rotation through `sharp`. Run again. Expected: PASS.
- [ ] **Step 3:** Generate 20 synthetic labelled photos in the scratch area and evaluate them. Expected: 100% correct, verdict KEEP.
- [ ] **Step 4:** Write `photos/README.md`: overhead shots, 5-15 loose tiles, usual table and lighting; `photos/tuning` (5-10) and `photos/verdict` (20 or more, never used for tuning); images stay out of git.
- [ ] **Step 5:** Commit `feat: reader evaluation command`.

### Task 9: Storage, setup, round and scoreboard screens

**Files:** Create `src/game/storage.ts`, `src/ui/App.tsx`, `Setup.tsx`, `Round.tsx`, `Scoreboard.tsx`, `TypeScore.tsx`, `src/ui/styles.css`; Test `src/game/storage.test.ts`, `e2e/game.spec.ts`

**Interfaces - Consumes:** Task 1. **Produces:**

```ts
function loadGame(): { status: 'none' } | { status: 'ok'; game: Game } | { status: 'unreadable' };
function saveGame(game: Game): boolean;    // false if storage is unavailable or full
type Screen = { at: 'setup' } | { at: 'round' } | { at: 'scores' }
  | { at: 'type' | 'scan' | 'check'; round: number; player: number };
```

Key `pipcounter.game`. Validate shape and `version` on load. Save after every change. Load the frontend-design skill before styling. Touch targets at least 44 px, usable at 320 px wide, inputs at least 16 px so iPhones do not zoom.

- [ ] **Step 1:** Write storage tests: round trip; invalid JSON and wrong version give `unreadable`; a throwing `setItem` gives `false`.
- [ ] **Step 2:** Write `e2e/game.spec.ts`, run on Pixel (Chromium) and iPhone (WebKit) profiles with typed scores only: play 13 rounds and see the winner; reload in round 3 and resume; start a new game over an old one only after confirming; edit a round 1 score from the scoreboard; end early; tied players both shown as winners; Next round disabled until all scores are in; unreadable save shows a message and offers a new game; when `setItem` throws, a warning says the game won't survive closing and play continues.
- [ ] **Step 3:** Run `npm test && npm run e2e`. Expected: FAIL.
- [ ] **Step 4:** Implement. Scan buttons exist but open the Type screen until Task 10.
- [ ] **Step 5:** Run again. Expected: PASS. Look at screenshots of each screen at phone size and fix visible problems.
- [ ] **Step 6:** Commit `feat: play a game with typed scores`.

### Task 10: Scan and check screens

**Files:** Create `src/ui/Scan.tsx`, `src/ui/Check.tsx`, `src/ui/TileEditor.tsx`, `src/ui/camera.ts`; Modify `src/ui/App.tsx`; Test `e2e/scan.spec.ts`

**Interfaces - Consumes:** `createReader`, `duplicateTiles`, `setScore`. **Produces:**

```ts
interface Camera { stream: MediaStream; capture(): Promise<ImageBitmap>; stop(): void }
function openCamera(): Promise<Camera>;     // facingMode environment, ideal 3840x2160
type CheckTile = { tile: Tile; corners?: DetectedTile['corners']; reasons: ReviewReason[]; checked: boolean };
```

The outline overlay is an SVG using photo pixels as its `viewBox`. Flagged tiles get a dashed outline, a `!` and a plain-language reason. Editing a tile, or tapping "Looks right", marks it checked. Save reads `Save 42`, or `Save 42 (1 unchecked)`. Reopening a saved scan shows its tiles without a photo. Hold one reader for the app's lifetime and start `load()` when Scan first opens.

- [ ] **Step 1: Write failing tests** against a build with `VITE_READER=fake`, on both profiles unless noted:
  - default tiles show total 42 with one unchecked; nothing is on the scoreboard until Save.
  - changing 10|6 to 9|6 gives `Save 41` with no unchecked count.
  - remove and add a tile; the total follows.
  - a tile saved for Ana shows a named warning in Ben's scan, and Save still works.
  - double-clicking the shutter (Chromium) and Save results in one scan and one score.
  - camera refused: message, Choose photo and Type available.
  - reader failure: message, Type still works. No tiles: Retake, Add tile and Type offered.
  - leaving Scan ends the video track; hiding the page stops it and showing the page restarts it (Chromium).
- [ ] **Step 2:** Run `npm run e2e -- scan`. Expected: FAIL.
- [ ] **Step 3:** Implement the four files and connect them in `App.tsx`. Show the photo guidance from the spec on Scan.
- [ ] **Step 4:** Run again. Expected: PASS. Look at the Check screen with 3 and 20 tiles and fix visible problems.
- [ ] **Step 5:** Commit `feat: scan and check tiles`.

### Task 11: Offline use, full run and phone checklist

**Files:** Modify `vite.config.ts`; Create `public/` icons, `e2e/full.spec.ts`, `docs/phone-checklist.md`, `README.md`

**Interfaces - Consumes:** everything. **Produces:** a production build in `dist/`.

Use `vite-plugin-pwa` with the reader and its WebAssembly in the precache; raise `maximumFileSizeToCacheInBytes` to fit. Use relative asset paths so any static host works. An update waits for the next launch and never reloads during a game.

- [ ] **Step 1: Write failing tests** on the production build with the classic reader:
  - Chromium: a synthetic scene as an `.mjpeg` fake camera feed; scan, check, save; the score is exact.
  - WebKit: the same through Choose photo.
  - both: load once, wait for the service worker, go offline, reload, scan successfully. If Playwright's WebKit cannot run service workers, report that and add it to the phone checklist.
  - reload on Check: the game resumes with earlier scores intact.
  - no request leaves the app's origin during a full scan.
- [ ] **Step 2:** Run `npm run e2e -- full`. Expected: FAIL.
- [ ] **Step 3:** Implement the offline setup.
- [ ] **Step 4:** Run `npm run typecheck && npm test && npm run test:browser && npm run build && npm run e2e`. Expected: all pass.
- [ ] **Step 5:** Write `docs/phone-checklist.md`: serving over HTTPS, camera permission, one scan of 5 and one of 15 tiles, time to result (target 2 seconds), rotation, airplane mode, closing and resuming, adding to the home screen so Safari keeps the game. Write `README.md`: how to run, test, evaluate, and add a new reader.
- [ ] **Step 6:** Commit `feat: offline app and phone checklist`.

## After the plan

Accuracy on real tiles stays unknown until James adds photos. Tune `geometry.ts` and thresholds on `photos/tuning`, then run the evaluation once on `photos/verdict`.
