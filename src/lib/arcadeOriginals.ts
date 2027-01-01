import { emojiKey } from './emojiGeometry';

const originals = new Map([
  ['mentos geyser', 'mentos-geyser'],
  ['crush (drink)', 'crush-drink'],
  ['crush (action)', 'crush-action'],
  ['crush (romance)', 'crush-romance'],
  ['crush (compaction)', 'crush-compaction'],
]);

/** Public originals never enter the player's private cloud cache automatically. */
export function arcadeOriginal(name: string): string | undefined {
  const asset = originals.get(emojiKey(name));
  return asset ? `/arcade/${asset}.png` : undefined;
}

/** Explicitly applying an original uses the usual upload/save path. */
export async function loadArcadeOriginal(name: string): Promise<string> {
  const path = arcadeOriginal(name);
  if (!path) throw new Error('This discovery has no original artwork.');
  const response = await fetch(path);
  const file = await response.blob();
  if (!response.ok || file.type !== 'image/png' || file.size > 74982) {
    throw new Error('Original artwork unavailable. Your saved sprite is unchanged.');
  }
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the original artwork.'));
    reader.readAsDataURL(file);
  });
}
