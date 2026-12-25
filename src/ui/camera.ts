export interface Camera {
  stream: MediaStream;
  /** The current frame, at the camera's full resolution. */
  capture(video: HTMLVideoElement): Promise<ImageBitmap>;
  stop(): void;
}

export async function openCamera(): Promise<Camera> {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera access', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
  });
  return {
    stream,
    async capture(video) {
      if (!video.videoWidth) throw new Error('The camera has no picture yet.');
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [video.videoWidth, video.videoHeight];
      canvas.getContext('2d')!.drawImage(video, 0, 0);
      return createImageBitmap(canvas);
    },
    stop: () => stream.getTracks().forEach((t) => t.stop()),
  };
}

export function cameraProblem(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError')
    return 'The camera is blocked for this site. Allow it in your browser settings, or add the tiles by hand.';
  if (name === 'NotFoundError') return 'No camera was found. Add the tiles by hand instead.';
  return 'The camera could not start here. Add the tiles by hand instead.';
}
