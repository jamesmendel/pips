import sharp from 'sharp';
import { loadCv } from '../../src/reader/classic/cv';
import type { RgbaImage } from '../../src/reader/classic/geometry';
import { random, sceneSvg, tiltMatrix, type Scene } from './scene';

/** A finished photo of the scene. */
export async function renderScene(scene: Scene): Promise<RgbaImage> {
  const { width, height } = scene;
  const next = random((scene.seed ?? 1) + 1000);
  let data = await sharp(Buffer.from(sceneSvg(scene))).ensureAlpha().raw().toBuffer();

  if (scene.tiltDegrees) {
    const { cv } = await loadCv();
    const src = cv.matFromArray(height, width, cv.CV_8UC4, data as unknown as number[]);
    const dst = new cv.Mat();
    const m = cv.matFromArray(3, 3, cv.CV_64F, tiltMatrix(scene));
    cv.warpPerspective(src, dst, m, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());
    data = Buffer.from(dst.data);
    for (const mat of [src, dst, m]) mat.delete();
  }
  if (scene.blur) {
    data = await sharp(data, { raw: { width, height, channels: 4 } }).blur(scene.blur).raw().toBuffer();
  }

  const warmth = scene.warmth ?? 0;
  const gain = [1, 1 - 0.25 * warmth, 1 - 0.6 * warmth];
  const noise = scene.noise ?? 3;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const n = noise ? (next() + next() + next() - 1.5) * 2 * noise : 0;
    for (let c = 0; c < 3; c++) out[i + c] = data[i + c] * gain[c] + n;
    out[i + 3] = 255;
  }
  return { data: out, width, height };
}
