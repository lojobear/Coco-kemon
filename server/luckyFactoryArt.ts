import type { Express } from 'express';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createClient } from '@supabase/supabase-js';
import { reward } from '../extras/lucky-factory/src/rewards.js';
import { getPersistentCacheBinding } from './cacheBinding.js';
import { getWorkersAiBinding } from './workersAi.js';
import { FLUX2_KLEIN_512_NEURONS, ImageBudgetExceeded, LuckyArtAlreadyReserved, reserveLuckyImageNeurons, safeImageSpendingEnabled } from './imageSpendingGuard.js';
import { takeAiBudget } from './rateLimit.js';

const auth = createClient(
  'https://lrjszbguvqgdsqvvcoqe.supabase.co',
  'sb_publishable_y7dGWisvgKzLvRVpbzd0zw_BISm05fI',
  {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(8_000) }) },
  },
);
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BASE64 = 2_000_000;
const CACHE_AGE = 365 * 86_400;
type Input = { seed: string; serial: string };
type Art = { data: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; provider: 'cloudflare' };
type Result = { status: number; body: Art | { error: string } };
type Cache = { get(key: string, mode: 'json'): Promise<unknown>; put(key: string, value: string, options: { expirationTtl: number }): Promise<void> };
type WorkersAi = { run(model: string, options: { multipart: { body: ReadableStream<Uint8Array> | null; contentType: string | null } }): Promise<unknown> };
type Dependencies = {
  user(token: string): Promise<string | null>;
  cache(): Cache | null | undefined;
  ai(): WorkersAi | null | undefined;
  safe(): boolean;
  reserve(neurons: number, claimKey: string): Promise<void>;
  throttle(user: string): void;
};
const production: Dependencies = {
  user: async token => { const { data, error } = await auth.auth.getUser(token); return error ? null : data.user?.id ?? null; },
  cache: getPersistentCacheBinding, ai: getWorkersAiBinding, safe: safeImageSpendingEnabled,
  reserve: reserveLuckyImageNeurons, throttle: user => takeAiBudget('lucky-art:' + user, 10),
};
const failure = (status: number, error: string): Result => ({ status, body: { error } });
const budgetFailure = () => failure(429, 'Boop’s Cloudflare allowance is full or could not be verified. No alternate provider was used.');
const offline = () => failure(503, 'Cloudflare artwork is unavailable. Your specimen is still saved. No alternate provider was used.');
const duplicate = () => failure(409, 'Artwork has already been requested for this specimen today. If it is not ready, try again after 00:00 UTC.');
export function parseLuckyArtInput(body: unknown): Input | null {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => key !== 'seed' && key !== 'serial')) return null;
  const { seed, serial } = body as Partial<Input>;
  return typeof seed === 'string' && /^[a-f0-9]{32}$/.test(seed) &&
    typeof serial === 'string' && /^[1-9][0-9]{0,49}$/.test(serial) ? { seed, serial } : null;
}
export function luckyArtPrompt(input: Input) {
  // Regenerate strictly from invented base traits. Never accept a model prompt,
  // user name, item donor name, or other player-controlled natural-language text.
  const item = reward(input.seed, 3, '', input.serial);
  const parts = item.build.slice(0, 6).map((o, i) => i ? o.join + ' a ' + o.part : o.part).join(', ');
  return [
    'Create one collectible 2.5D pixel-art inventory sprite for the Lucky Factory marble machine.',
    'Object: a ' + item.form + ' made of ' + item.material + ', with ' + item.mark + ' markings.',
    'Distinct small assembly detail: ' + parts + '.',
    'Keep the ' + item.form + ' silhouette recognizable. Three-quarter angle, handcrafted 32-bit pixel art, precise square pixel clusters, crisp edges and clear centered silhouette.',
    'Solid pure #FF00FF background, with clear empty margins. No ground, pedestal, text, props, hands, scenery, logo, or border.',
  ].join('\n');
}
function mime(bytes: Uint8Array): Art['mimeType'] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([137,80,78,71,13,10,26,10].every((v, i) => v === bytes[i])) return 'image/png';
  if ([82,73,70,70].every((v, i) => v === bytes[i]) && [87,69,66,80].every((v, i) => v === bytes[i+8])) return 'image/webp';
  return null;
}
function artFromData(value: unknown): Art | null {
  if (typeof value !== 'string' || value.length < 80 || value.length > MAX_BASE64) return null;
  const encoded = value.replace(/^data:image\/(jpeg|png|webp);base64,/, '');
  if (encoded.length < 80 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  const type = mime(Buffer.from(encoded.slice(0, 24), 'base64'));
  return type ? { data: encoded, mimeType: type, provider: 'cloudflare' } : null;
}
async function normalizeArt(value: unknown): Promise<Art | null> {
  if (value instanceof Response) {
    if (!value.ok) return null;
    const type = value.headers.get('content-type') || '';
    if (type.includes('json')) return normalizeArt(await value.json());
    const arr = new Uint8Array(await value.arrayBuffer());
    if (arr.length > MAX_BASE64 * 3 / 4) return null;
    return artFromData(Buffer.from(arr).toString('base64'));
  }
  if (value instanceof ReadableStream) return normalizeArt(new Response(value));
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    const bytes = value instanceof ArrayBuffer ? Buffer.from(value) : Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    return bytes.length <= MAX_BASE64 * 3 / 4 ? artFromData(bytes.toString('base64')) : null;
  }
  if (value && typeof value === 'object') {
    const payload = value as { image?: unknown; result?: { image?: unknown } };
    return artFromData(payload.image ?? payload.result?.image);
  }
  return artFromData(value);
}
export function createLuckyArtService(deps: Dependencies = production) {
  const pending = new Map<string, Promise<Result>>();
  return async (body: unknown, authorization?: string): Promise<Result> => {
    const token = authorization?.match(/^Bearer ([^\s]+)$/)?.[1];
    if (!token || token.length > 8_000) return failure(401, 'Sign in to Boop to create Cloudflare artwork.');
    const input = parseLuckyArtInput(body);
    if (!input) return failure(400, 'Send only a valid Lucky Factory specimen seed and serial.');
    let user: string | null;
    try { user = await deps.user(token); } catch { return offline(); }
    if (!user) return failure(401, 'Your sign-in has expired. Sign in again to create Cloudflare artwork.');
    const cache = deps.cache();
    if (!cache?.get || !cache.put) return offline();
    const claim = createHash('sha256').update(user).update(':').update(input.seed).digest('hex');
    const key = 'boop:lucky-art:v1:' + claim;
    const existing = pending.get(key);
    if (existing) return existing;
    const job = (async (): Promise<Result> => {
      try {
        const cached = await cache.get(key, 'json') as Partial<Art> | null;
        if (cached?.provider === 'cloudflare') {
          const value = artFromData(cached.data);
          if (value) return { status: 200, body: value };
        }
      } catch { return offline(); }
      const ai = deps.ai();
      if (!deps.safe() || !ai?.run) return offline();
      try { deps.throttle(user); } catch { return failure(429, 'Too many artwork requests. Try again in a minute.'); }
      try { await deps.reserve(FLUX2_KLEIN_512_NEURONS, claim); }
      catch (error) {
        if (error instanceof LuckyArtAlreadyReserved) return duplicate();
        return error instanceof ImageBudgetExceeded ? budgetFailure() : offline();
      }
      const form = new FormData();
      form.append('prompt', luckyArtPrompt(input));
      form.append('width', '512');
      form.append('height', '512');
      form.append('guidance', '4.5');
      const serialized = new Response(form);
      try {
        const generated = await normalizeArt(await ai.run(MODEL, {
          multipart: { body: serialized.body, contentType: serialized.headers.get('content-type') },
        }));
        if (!generated) return offline();
        try { await cache.put(key, JSON.stringify(generated), { expirationTtl: CACHE_AGE }); }
        catch { /* A Durable Object claim still prevents another charge today. */ }
        return { status: 200, body: generated };
      } catch (error) {
        return /(?:3036|4006).*(?:daily|allocation|neuron)|used up your daily free allocation/i.test(String(error)) ? budgetFailure() : offline();
      }
    })();
    pending.set(key, job);
    try { return await job; } finally { pending.delete(key); }
  };
}
export function registerLuckyFactoryArt(app: Express) {
  const serve = createLuckyArtService();
  app.post('/api/lucky-factory/art', async (req, res) => {
    const result = await serve(req.body, req.get('Authorization'));
    res.set('Cache-Control', 'no-store').status(result.status).json(result.body);
  });
}
