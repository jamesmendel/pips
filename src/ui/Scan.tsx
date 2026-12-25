import { useEffect, useRef, useState } from 'preact/hooks';
import type { ScanResult, TileReader } from '../reader/types';
import { cameraProblem, openCamera, type Camera } from './camera';

/** Plenty for reading and checking, while a full-size phone photo can take 200 MB. */
const LONGEST_SIDE = 3072;

async function fitPhoto(photo: ImageBitmap): Promise<ImageBitmap> {
  const shrink = LONGEST_SIDE / Math.max(photo.width, photo.height);
  if (shrink >= 1) return photo;
  try {
    return await createImageBitmap(photo, {
      resizeWidth: Math.round(photo.width * shrink),
      resizeHeight: Math.round(photo.height * shrink),
      resizeQuality: 'high',
    });
  } finally {
    photo.close();
  }
}

interface Props {
  name: string;
  reader: TileReader;
  onResult(photo: ImageBitmap, result: ScanResult): void;
  onType(): void;
  onCancel(): void;
}

export function Scan({ name, reader, onResult, onType, onCancel }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const camera = useRef<Camera | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const [cameraState, setCameraState] = useState<'starting' | 'live' | 'off'>('starting');
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState('');
  const [cameraNotice, setCameraNotice] = useState('');

  useEffect(() => {
    alive.current = true;
    reader.load().catch(() => {}); // Reported when a photo is read.
    return () => void (alive.current = false);
  }, [reader]);

  // The camera runs only while this screen is open and in view.
  useEffect(() => {
    let turn = 0;
    const stop = () => {
      turn++;
      camera.current?.stop();
      camera.current = null;
    };
    const start = async () => {
      stop();
      const mine = turn;
      setCameraState('starting');
      setCameraNotice('');
      try {
        const opened = await openCamera();
        if (mine !== turn) return opened.stop();
        camera.current = opened;
        video.current!.srcObject = opened.stream;
        await video.current!.play().catch(() => {});
        if (mine === turn) setCameraState('live');
      } catch (error) {
        if (mine !== turn) return;
        setCameraState('off');
        setCameraNotice(cameraProblem(error));
      }
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? void start() : stop());
    void start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, []);

  /** One photo at a time, however often the button is tapped. */
  const scan = async (take: () => Promise<ImageBitmap>, ifNoPhoto: string) => {
    if (busy.current) return;
    busy.current = true;
    setReading(true);
    setProblem('');
    let photo: ImageBitmap | null = null;
    let message = ifNoPhoto;
    try {
      photo = await fitPhoto(await take());
      message = 'The photo could not be read. Try another one, or type the score.';
      const result = await reader.read(photo);
      if (alive.current) return onResult(photo, result);
      photo.close();
    } catch (error) {
      console.error(error);
      photo?.close();
      if (alive.current) setProblem(message);
    } finally {
      busy.current = false;
      if (alive.current) setReading(false);
    }
  };

  const choose = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // So the same file can be chosen again.
    if (file)
      void scan(
        () => createImageBitmap(file, { imageOrientation: 'from-image' }),
        'That file could not be opened as a photo. Choose a different one.',
      );
  };

  const isLive = cameraState !== 'off';
  const choosePhoto = (
    <label class={isLive ? 'choose' : 'button choose main'}>
      Choose photo
      <input type="file" accept="image/*" class="visually-hidden" disabled={reading} onChange={choose} />
    </label>
  );

  return (
    <main class={`screen scan ${isLive ? 'is-live' : ''}`}>
      <h1>{`Scan ${name}'s tiles`}</h1>
      <p class="guidance">
        Turn every tile face up on a surface that isn't white. Shoot from straight above, with every centre line showing.
      </p>
      <div class={`viewfinder ${cameraState === 'off' ? 'is-off' : ''}`}>
        <video ref={video} playsInline muted autoplay />
        {reading && <p class="reading" role="status">Counting pips…</p>}
      </div>
      {(problem || cameraNotice) && <p class="notice" role="alert">{problem || cameraNotice}</p>}
      {isLive && (
        <button
          type="button"
          class="button main"
          disabled={cameraState !== 'live' || reading}
          onClick={() => void scan(() => camera.current!.capture(video.current!), 'The camera did not give a picture. Try again.')}
        >
          Take photo
        </button>
      )}
      {!isLive && choosePhoto}
      <div class="player-more">
        {isLive && choosePhoto}
        <button type="button" onClick={onType}>Type score</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </main>
  );
}
