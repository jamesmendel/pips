# Pips!

Keeps score in Mexican Train. At the end of a round, the scorekeeper photographs
each player's leftover tiles; the app reads them, shows what it saw, and adds
the total once it has been checked.

**Use it: https://jamesmendel.com/pips/**

It is a set of static files. Photos never leave the phone, the game is stored in
the browser, and it works offline after the first visit (about 4 MB to download).

## Run it

Needs Node.js 24.

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes the finished app to `dist/`. Any static host can serve
that folder. Phones only allow camera access over HTTPS.

`npm run phone` serves it over HTTPS to phones on the same Wi-Fi, with a certificate
made on your computer (the phone will warn about it).

Every push to `main` is published. [docs/deploying.md](docs/deploying.md) has the steps.

## Test it

| Command | What it checks |
|---|---|
| `npm test` | Scoring, storage, and the tile reader on drawn photos |
| `npm run test:browser` | The tile reader inside Chromium and WebKit |
| `npm run e2e` | Whole games at phone size, scanning, and offline use |
| `npm run check` | All of the above, one after another |
| `npm run evaluate -- photos/tuning` | Accuracy on real photos; see [photos/README.md](photos/README.md) |

The browser tests need Playwright's browsers: `npx playwright install chromium webkit`.

Drawn photos prove the code works. Only real photos can show how accurate it is.

## How it fits together

- `src/game/`: rules and storage. Knows nothing about photos.
- `src/ui/`: screens. Talks to the reader only through `src/reader/types.ts`.
- `src/reader/classic/`: the current reader. It finds the bar across the middle of
  each tile, works out scale and tilt from the bars, predicts where every pip
  should be, and matches the known patterns. Pip colour and a separate count
  flag anything doubtful.

## Replace the reader

1. Write a class that implements `TileReader` from `src/reader/types.ts`.
2. Return it from `createReader` in `src/reader/registry.ts`. Nothing else in the app changes.
3. Run the shared tests on it: call `readerContract` as `src/reader/classic/classic.browser.test.ts` does.
4. Add it to `READERS` in `tools/evaluate.ts` to compare it on the same photos.

## A different domino set

Tile proportions, pip layouts and colours are in `src/reader/classic/geometry.ts`.

Design and plan: `docs/superpowers/`. Tile reading uses [OpenCV.js](https://github.com/TechStark/opencv-js) (Apache 2.0).
