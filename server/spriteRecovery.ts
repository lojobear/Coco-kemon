import type { Express } from 'express';
import { cloudflareNeuronUsage } from './cloudflareNeuronUsage.js';
import { emojiKey } from '../src/lib/emojiGeometry.js';
import { readPersistentJson } from './persistentCache.js';
import { publicFailure, ApiFailure, type GeminiImageResult } from './gemini.js';
import { ARCADE_SPRITE_ENGINE_VERSION, SPRITE_ENGINE_VERSION } from './emoji.js';
import { clientId, takeAiBudget } from './rateLimit.js';
import { BOOP_DAILY_IMAGE_NEURON_LIMIT, getImageNeuronsUsed } from './imageSpendingGuard.js';

const CACHE_NAMESPACE = 'element-sprite-v9';
const MAX_BATCH = 40;
type RecoveryInput = { name: string; shiny: boolean };
export function recoveryKey(name: string, shiny: boolean): string {
  return `${shiny ? 'shiny:' : ''}${emojiKey(name)}`;
}
export function serverSpriteKey(name: string, shiny: boolean) {
  return `${SPRITE_ENGINE_VERSION}:${recoveryKey(name, shiny)}`;
}
export function normalizeRecoveryInput(v: unknown): RecoveryInput | null {
  if (!v || typeof v !== 'object') return null;
  const obj = v as { name?: unknown; shiny?: unknown };
  if (typeof obj.name !== 'string' || typeof obj.shiny !== 'boolean') return null;
  const name = obj.name.normalize('NFKC').trim().replace(/\s+/g,' ');
  if (!name || name.length > 160 || /[\x00-\x1f]/.test(name)) return null;
  return { name, shiny: obj.shiny };
}
const validImage = (v: unknown): v is GeminiImageResult => {
  const x = v as GeminiImageResult | undefined;
  return Boolean(x && typeof x.data === 'string' && x.data.length > 100 &&
    x.data.length < 16_000_000 && typeof x.mimeType === 'string' &&
    /^image\/(?:png|jpe?g|webp)$/i.test(x.mimeType));
};
async function findRecoveryArt(name: string, shiny: boolean) {
  const result = await readPersistentJson<GeminiImageResult>(CACHE_NAMESPACE, serverSpriteKey(name, shiny));
  if (validImage(result)) return result;
  const legacyKey = `${ARCADE_SPRITE_ENGINE_VERSION}:${recoveryKey(name, shiny)}`;
  const legacy = await readPersistentJson<GeminiImageResult>(CACHE_NAMESPACE, legacyKey);
  return validImage(legacy) ? legacy : null;
}
/** Legacy clients can check shared art without adding generation jobs. */
export async function lookupRecoveryBatch(values: unknown) {
  if (!Array.isArray(values) || values.length > MAX_BATCH) throw new ApiFailure(400, 'Send up to 40 discoveries per batch.');
  const seen = new Set<string>();
  const ready: string[] = [];
  for (const value of values) {
    const input = normalizeRecoveryInput(value);
    if (!input) continue;
    const key = recoveryKey(input.name, input.shiny);
    if (seen.has(key)) continue;
    seen.add(key);
    if (await findRecoveryArt(input.name, input.shiny)) ready.push(key);
  }
  return ready;
}
export function nextUtcReset(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()+1) + 5000;
}
export async function getRecoveryBudget() {
  const used = await getImageNeuronsUsed();
  return { used: Math.min(BOOP_DAILY_IMAGE_NEURON_LIMIT, used),
    limit: BOOP_DAILY_IMAGE_NEURON_LIMIT,
    remaining: Math.max(0, BOOP_DAILY_IMAGE_NEURON_LIMIT - used), resetAt:nextUtcReset() };
}
export function registerSpriteRecoveryRoutes(app: Express) {
  app.get('/api/sprite-recovery/metered-usage', cloudflareNeuronUsage);
  app.post('/api/sprite-recovery/sync', async (req,res) => {
    try {
      takeAiBudget(clientId(req), 4);
      res.json({ ready: await lookupRecoveryBatch(req.body?.tasks), added: 0, waiting: 0 });
    } catch(error) {const e=publicFailure(error);res.status(e.status).json({error:e.error});}
  });
  app.post('/api/sprite-recovery/ready', async (req,res) => {
    try {
      takeAiBudget(clientId(req), 1);
      res.json({ ready: await lookupRecoveryBatch(req.body?.tasks) });
    } catch(error){const e=publicFailure(error);res.status(e.status).json({error:e.error});}
  });
  app.get('/api/sprite-recovery/status', async (_req,res) => {
    try {
      const budget=await getRecoveryBudget();
      // Shared public cache, not an individual user's private collection.
      res.json({budget,backgroundEnabled:false,cadenceMinutes:0});
    } catch{res.status(503).json({error:'Recovery status unavailable'});}
  });
}
