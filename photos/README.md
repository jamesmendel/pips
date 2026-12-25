# Test photos

Real photos of your tiles, used to measure and tune the reader. Images here
stay on this computer: git ignores them.

- `tuning/`: 5-10 photos used to adjust the reader.
- `verdict/`: 20 or more photos kept aside for the final decision. Never tune on these.

## Taking them

- Straight down from above, with every tile face-up and every divider visible.
- 5-15 loose tiles per photo, at any angle, on your usual table (not white).
- The light you normally play in. Include a few dim or messy ones.
- JPEG. If an iPhone saves HEIC, set Settings > Camera > Formats to Most Compatible.

## Labelling them

Beside `IMG_1.jpg`, add `IMG_1.json` listing each tile, in any order:

```json
{ "tiles": [[7, 4], [12, 3], [0, 0]] }
```

## Measuring

```bash
npm run evaluate -- photos/tuning
```
