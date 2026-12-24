import cvModule from '@techstark/opencv-js';

export type CV = typeof cvModule;

let loading: Promise<{ cv: CV }> | undefined;

/**
 * Starts OpenCV once. The module object is itself "thenable" in some builds,
 * so it is passed around inside a wrapper until it is ready.
 */
async function start(): Promise<{ cv: CV }> {
  const raw = cvModule as unknown as CV & { onRuntimeInitialized?: () => void };
  const cv = raw instanceof Promise ? ((await raw) as CV) : raw;
  if (!cv.Mat) await new Promise<void>((resolve) => (raw.onRuntimeInitialized = resolve));
  return { cv };
}

export async function loadCv(): Promise<{ cv: CV }> {
  loading ??= start();
  return loading;
}
