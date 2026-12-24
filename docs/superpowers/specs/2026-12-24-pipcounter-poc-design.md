# Pipcounter proof of concept: design

Date: 2026-12-24. Status: approved 2026-12-24.

Items marked **(my call)** were filled in by Claude, not requested by James.

## Intent

A Mexican Train scorekeeper that runs in a phone browser. At the end of each
round, one scorekeeper photographs each player's leftover tiles, checks the
count, and saves it. The aim (as Claude reads it) is to remove slow,
error-prone hand counting.

The proof of concept answers one question: **is classic image processing good
enough on James's real tiles, or do we need a trained model?** The app around
it should be usable for a real game, and replacing the reader must not mean
rewriting the app.

## Goals

- Score a complete game on one phone, from entering names to a winner.
- Scan one player's face-up tiles and get an editable, visible tally.
- Never add a scanned score without the scorekeeper confirming it.
- Swap the tile reader by adding one module and changing one line.
- Measure any reader on the same photos with the same command.
- No server-side code. Photos never leave the phone.

## Non-goals

- Scanning the game board, live sessions, accounts, or several devices.
- Live counting on moving video.
- Training a model (the follow-up if classic processing falls short).
- Sets other than double-12 with coloured pips; numeral tiles.
- History of past games. One game is kept at a time.

## Anti-goals

- A wrong count that looks certain. Doubtful tiles must be visibly flagged.
- Correcting a scan being slower than counting by hand.

## Constraints

- iPhone Safari and Android Chrome. Desktop is optional.
- Camera access needs HTTPS (or localhost), so real phones need the static
  files on an HTTPS host. Choosing a host and deploying are not in this work.
- Development is on Linux with no phone. Apple's iOS simulator needs a Mac, so
  Playwright's WebKit build stands in for Safari. It is not identical to it.
- Node.js is not installed and is needed to build and test.
- **Departure from the brief:** it asks for hardware acceleration. This reader
  runs as WebAssembly on the CPU, in a background thread, and does not use the
  GPU. One still photo should not need it. A trained reader would use the GPU
  through WebGPU.

## Approaches

| Option | For | Against |
|---|---|---|
| **A. Classic processing (chosen)** | No training, soonest to work | Weaker against glare and patterned tables; anchoring on the divider should reduce this |
| B. One trained model reads everything | Copes best with messy photos | Can be confidently wrong on 10/11/12 |
| C. Trained model finds tiles, separate step reads them | Robust, and cross-checks itself | Most parts to build |

James chose classic processing first, as a proof of concept, on condition that
the engine can be replaced by a trained one without much pain.

## Structure

```
UI screens ──> game rules + storage      (know nothing about images)
    │
    └──> TileReader interface ──> classic reader (now)
                              └─> trained reader (later)
```

### The reader boundary

```ts
interface TileReader {
  readonly id: string;
  load(): Promise<void>;                        // fetch and warm up
  read(photo: ImageBitmap): Promise<ScanResult>;
  dispose(): void;
}

interface ScanResult {
  readerId: string;
  photoSize: { width: number; height: number };
  tiles: DetectedTile[];
  elapsedMs: number;
}

interface DetectedTile {
  corners: [Point, Point, Point, Point];        // clockwise, photo pixels
  halves: [HalfReading, HalfReading];           // [0] borders corners 0-1
  needsReview: boolean;
}

interface HalfReading {
  value: number;                                // 0-12
  reasons: ReviewReason[];                      // empty when confident
}

type ReviewReason =
  | 'unclear-count' | 'unknown-layout' | 'colour-mismatch' | 'partly-hidden';
```

Rules that keep it replaceable:

1. Only one file, the reader registry, names a concrete reader.
2. The reader decides `needsReview`. Raw confidence scores stay inside it,
   because their scale differs between engines.
3. Threads, WebAssembly, model files, thresholds and the colour palette are
   private to the reader.
4. The reader reports tiles, not scores. Totals and house rules belong to the
   game rules.
5. A shared contract test suite runs against every reader, including a fake one
   used for UI tests.
6. If a photo contains no tiles, `read` returns an empty list. It rejects only
   when the reader itself fails.

### Classic reader pipeline

The reader is anchored on the centre divider (James's idea). It relies on three
physical facts he gave: all tiles lie on one plane, camera warping is minimal,
and every divider has the same size and colour.

1. **Prepare.** Shrink the photo to at most 2048 px on the long edge and even
   out lighting.
2. **Find divider candidates.** Look for short, straight bars of the right
   proportions at any angle. Be generous here; false candidates are expected.
3. **Agree on one divider.** Find the size and colour shared by the largest
   consistent group of candidates and reject the rest. Colour is learned within
   each photo, so warm or dim lighting shifts every divider together. Size may
   vary smoothly across the photo, which gives the camera tilt.
4. **Work out the plane.** With enough well-spread dividers, fit one tilt
   correction for the whole photo. With few, assume an overhead view and use
   the common divider size as the scale.
5. **Predict each tile.** A divider's centre, angle and length give the tile's
   position, rotation and size, and so where its edges and pips should be.
   Confirm with the tile face and edges, adjusting slightly for best fit. This
   rejects lookalikes such as gaps between tiles, and pairs that overlap.
6. **Read by pattern.** Straighten each half and measure whether a pip is
   present at each expected position. Score all 13 known layouts (0-12) and
   take the best. A narrow lead over the runner-up means `unclear-count`.
7. **Cross-check.** Count pips independently as round blobs, and compare pip
   colour with the palette. A different count, or a clear colour mismatch, flags
   the tile (dark colours are weak evidence, see below). The pattern match
   remains the value shown.
8. **Look for misses.** Search for tile-sized faces with no accepted divider,
   for example where glare hides it. Read them from their outline and always
   flag them.

A blank half has no pips, but its tile still has a divider, so blanks and the
double-blank are found like any other tile.

The divider's proportions, pip layouts and palette are brand-specific. They
live in one tile-geometry file private to the reader, starting from the values
below and refined with overhead photos.

#### James's set, from `reference/train_set.jpg`

White, thick, round-cornered tiles. The divider is a solid black bar, roughly
80% of the tile's width and 12 times as long as it is thick (estimates), and
stops short of the edges. Pips are recessed, and many carry a small bright
glint that must not split one pip into two.

"Column" means a line of pips running away from the divider.

| Value | Layout | Apparent colour |
|---|---|---|
| 0 | none | - |
| 1 | centre | light blue |
| 2 | two opposite corners | dark green |
| 3 | diagonal | plum |
| 4 | corners | grey |
| 5 | corners and centre | navy |
| 6 | two outer columns of 3 | yellow |
| 7 | as 6, plus centre | dark slate blue |
| 8 | 3 x 3 without the centre | dark green |
| 9 | 3 x 3 | dark purple |
| 10 | two outer columns of 4, plus 2 in the middle column (ends) | orange |
| 11 | two outer columns of 4, plus 3 in the middle column | black |
| 12 | three columns of 4 | grey |

What follows from this:

- Colour clearly separates 10, 11 and 12, so the palette check is on from the
  start.
- The dark colours (2, 5, 7, 8, 9, 11) may look alike in poor light. Colour is
  weak evidence there and must not flag a tile by itself. In particular, 8
  and 9 are told apart by the centre pip.
- Black pips share the divider's colour, and a blurred row of dark pips can
  resemble a bar. Divider detection must therefore test shape: solid,
  straight-edged, and with clear tile face at both ends.
- Tile sides are visible at an angle, so the top face must be told from the
  side when confirming edges.

This picture is a product shot: angled, compressed, with small and partly
hidden tiles. It supplies geometry and starting colours, not an accuracy test.

Photo-taking guidance shown in the app: shoot from above with every divider
visible, on a plain surface that is not white. Small gaps between tiles help but should not be
required.

### Technology (my call)

TypeScript, Vite and Preact for the app; OpenCV.js (WebAssembly) in a Web
Worker for the reader, loaded when first needed; a service worker for offline
use; Vitest and Playwright for tests. The game is saved in `localStorage`.
Photos are held in memory only and dropped once a score is saved.

## Screens (my call, outlined to James earlier)

**Setup.** 2-8 names, no blanks or duplicates. Double-blank counts as 0 (default)
or 50. If a game is in progress, offer to resume it; starting a new one asks
for confirmation before replacing it.

**Round.** Shows the round and its engine: 13 rounds, from 12 down to 0.

```
Round 3 of 13 · engine 10
  Ana       34   saved
  Ben        0   went out
  Chris     [ Scan ]  [ Type ]  [ Went out ]
```

Each scan is tied to the round and player it was opened from. The next round
unlocks when every player has a score. The game can be ended early.

**Scan.** Rear camera preview and a shutter button. "Choose photo" is always
available and is the fallback when camera permission is refused.

**Check.** The photo with every tile outlined.

```
  Chris · round 3
  [7|4]  [12|3]  [!10|6]      ! = please check
  Total 42
  [ Retake ]   [ Add tile ]   [ Save 42 ]
```

- Tap a tile to change either number or remove it.
- Flagged tiles look different by more than colour alone, and say why.
- Saving with flagged tiles is allowed; the button says how many are unchecked.
- Every tile exists once in a set. If one appears twice in a scan, or was
  already saved for another player this round, show a warning without blocking.
- No tiles found: offer retake, add by hand, or type the total.

**Scoreboard.** Points per round and totals, lowest total leading. Any saved
score can be reopened and edited; its tiles are kept, its photo is not. Ties
share the win.

## Errors

| Problem | Behaviour |
|---|---|
| Camera refused or missing | Explain, and offer Choose photo and Type |
| Reader fails to load or crashes | Say so; typing scores still works |
| Storage unavailable or full | Warn that the game won't survive closing |
| Saved game unreadable | Say so, and offer a new game; don't crash |

Safari may clear a site's storage after about a week without use, so a game
paused for longer could be lost unless the app is added to the home screen.

## Testing

- **Game rules:** unit tests for totals, double-blank, ties, edits and resuming.
- **Reader:** contract tests, plus computer-drawn tiles covering all 91 tiles,
  rotation, slight camera tilt, touching tiles, hidden dividers, stray
  divider-like lines, uneven light and blur.
- **App:** Playwright runs a full game in mobile Chrome with a simulated camera
  feed, and in WebKit at iPhone size using Choose photo.
- **Evaluation command:** runs a reader over a folder of labelled photos and
  prints tiles found, tiles read correctly, wrong tiles that were *not*
  flagged, and time taken.

Drawn tiles prove the code works. They say nothing about accuracy on real
photos.

## Deciding whether to keep the classic reader (my call)

This needs about 30 real photos: 5-10 for tuning, and at least 20 kept aside
for the verdict. Keep the classic reader if, on the set-aside photos:

- at least 9 in 10 scans need no more than one correction, and
- no more than 1 in 20 scans has a wrong tile that was not flagged.

Otherwise move to a trained reader, reusing the interface, tests, photos and
evaluation command. Speed target: a result within 2 seconds on a mid-range
phone, which can only be confirmed on a real one.

## Done means

- A full game can be played through in both test browsers, including offline
  after the first load.
- The contract tests pass for both the classic and the fake reader.
- The evaluation command works on drawn images and accepts real photos.
- James has a short checklist for trying it on a real phone.

## Left to the builder

Visual styling, thresholds, file layout inside each module, exact wording.
