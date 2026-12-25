import { useState } from 'preact/hooks';
import { loadKeys, saveKeys, type Keys } from '../game/storage';
import { HalfTile } from './Domino';

/** One choice for the whole app, kept here too in case the browser won't store it. */
let chosen: Keys | null = null;

export function useKeys(): [Keys, () => void] {
  const [keys, setKeys] = useState<Keys>(() => (chosen ??= loadKeys()));
  return [
    keys,
    () => {
      chosen = keys === 'pips' ? 'numbers' : 'pips';
      saveKeys(chosen);
      setKeys(chosen);
    },
  ];
}

export const KeysSwitch = ({ keys, onSwitch }: { keys: Keys; onSwitch(): void }) => (
  <button type="button" onClick={onSwitch}>{keys === 'pips' ? 'Show numbers' : 'Show pips'}</button>
);

/** Every half a tile can have, as numbers or as the pips themselves. */
export function Numbers({ name, value, keys, onPick }: { name: string; value: number | null; keys: Keys; onPick(v: number): void }) {
  return (
    <div role="group" aria-label={name} class={`numbers ${keys === 'pips' ? 'as-pips' : ''}`}>
      {Array.from({ length: 13 }, (_, v) => (
        <button type="button" key={v} aria-label={String(v)} aria-pressed={v === value} onClick={() => onPick(v)}>
          {keys === 'pips' ? <HalfTile value={v} /> : v}
        </button>
      ))}
    </div>
  );
}
