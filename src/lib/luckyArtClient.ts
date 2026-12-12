import { cloud } from './cloudSave';

type LuckyArtResponse = { data?: unknown; mimeType?: unknown; provider?: unknown; error?: unknown };
const pending = new Map<string, Promise<string>>();
export const validLuckyArtRequest = (seed: unknown, serial: unknown): seed is string =>
  typeof seed === 'string' && /^[a-f0-9]{32}$/.test(seed) &&
  typeof serial === 'string' && /^[1-9][0-9]{0,49}$/.test(serial);

export function requestLuckyArt(seed: string, serial: string): Promise<string> {
  const key = seed + ':' + serial;
  const previous = pending.get(key);
  if (previous) return previous;
  const work = (async () => {
    const session = cloud && (await cloud.auth.getSession()).data.session;
    if (!session) throw new Error('Sign in to Boop for Cloudflare artwork.');
    const response = await fetch('/api/lucky-factory/art', {
      method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(65_000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
      body: JSON.stringify({ seed, serial }),
    });
    const result: LuckyArtResponse = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error.slice(0,180) : 'Cloudflare artwork is unavailable.');
    if (result.provider !== 'cloudflare' || typeof result.data !== 'string' || result.data.length > 2_500_000 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(result.data) || typeof result.mimeType !== 'string' ||
        !/^image\/(?:png|jpeg|webp)$/.test(result.mimeType)) {
      throw new Error('The Cloudflare image response could not be verified.');
    }
    const { normalizeGeneratedImage } = await import('./elementEmoji');
    return normalizeGeneratedImage(result.data, result.mimeType, 'tactics');
  })().finally(() => pending.delete(key));
  pending.set(key, work);
  return work;
}
