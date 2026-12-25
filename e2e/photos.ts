import sharp from 'sharp';
import { renderScene } from '../tests/support/render';
import type { Scene } from '../tests/support/scene';

export async function jpeg(scene: Scene): Promise<Buffer> {
  const { data, width, height } = await renderScene(scene);
  return sharp(Buffer.from(data), { raw: { width, height, channels: 4 } }).jpeg({ quality: 88 }).toBuffer();
}
