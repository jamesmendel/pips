import type { Page } from '@playwright/test';

/** Points a stand-in camera at a picture, in any browser. Lasts until the page reloads. */
export async function pointCameraAt(page: Page, picture: Buffer, type: string) {
  await page.evaluate(
    async ([data, mime]) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const view = await createImageBitmap(new Blob([bytes], { type: mime }));
      const define = (on: object, name: string, what: PropertyDescriptor) =>
        Object.defineProperty(on, name, { configurable: true, ...what });
      define(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
      const video = HTMLVideoElement.prototype;
      define(video, 'srcObject', { set() {}, get: () => null });
      define(video, 'play', { value: async () => {} });
      define(video, 'videoWidth', { get: () => view.width });
      define(video, 'videoHeight', { get: () => view.height });
      const w = window as unknown as { realDraw?: CanvasRenderingContext2D['drawImage'] };
      const real = (w.realDraw ??= CanvasRenderingContext2D.prototype.drawImage) as (...args: unknown[]) => void;
      CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, source: unknown, ...rest: unknown[]) {
        real.call(this, source instanceof HTMLVideoElement ? view : source, ...rest);
      } as CanvasRenderingContext2D['drawImage'];
    },
    [picture.toString('base64'), type] as const,
  );
}

/** Opens the camera for a player and takes a photo of the picture. */
export async function photograph(page: Page, name: string, picture: Buffer, type: string) {
  await pointCameraAt(page, picture, type);
  await page.getByRole('button', { name: `Scan ${name}'s tiles` }).click();
  await page.waitForTimeout(450); // Longer than a double tap.
  await page.getByRole('button', { name: 'Take photo' }).click();
  await page.waitForTimeout(450); // The next button can appear in the same spot.
}
