import { createClient } from '@supabase/supabase-js';
import { parseSave } from './saveData';

const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
// Public project identifiers; database access is enforced by Supabase Auth and RLS.
const url = env?.VITE_SUPABASE_URL || 'https://lrjszbguvqgdsqvvcoqe.supabase.co';
const key = env?.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_y7dGWisvgKzLvRVpbzd0zw_BISm05fI';
export const cloud = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
}) : null;

export type CloudSave = { payload: unknown; revision: number; updated_at: string };
export const RECOVERY_KEY = 'coco_kemon_before_cloud_load';

async function accountToken(userId: string) {
  if (!cloud) throw new Error('Cloud saves are not configured yet.');
  const { data, error } = await cloud.auth.getSession();
  if (error || !data.session || data.session.user.id !== userId) {
    throw new Error('Your account changed or expired. Sign in again before saving.');
  }
  return data.session.access_token;
}

export const CLOUD_SAVE_MAX_BYTES = 16 * 1024 * 1024;
export const CLOUD_SAVE_TIMEOUT_MS = 60_000;
export function cloudPayloadBytes(payload: unknown): number { return new TextEncoder().encode(JSON.stringify(payload)).length; }
export function validateCloudPayload(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (!json || new TextEncoder().encode(json).length > CLOUD_SAVE_MAX_BYTES) {
    throw new Error('This save exceeds the cloud limit. Export a JSON backup instead.');
  }
  if (![2, 3].includes((payload as { version: number })?.version)) throw new Error('Unsupported cloud save version.');
  parseSave(json);
  return json;
}

export async function readCloudSave(userId: string): Promise<CloudSave | null> {
  if (!cloud) throw new Error('Cloud saves are not configured yet.');
  const token = await accountToken(userId);
  const { data, error } = await cloud.from('game_saves')
    .select('payload, revision, updated_at').eq('user_id', userId)
    .abortSignal(AbortSignal.timeout(CLOUD_SAVE_TIMEOUT_MS)).maybeSingle().setHeader('Authorization', `Bearer ${token}`);
  if (error) throw new Error('Could not read your cloud save. Check your connection and try again.');
  if (data) validateCloudPayload(data.payload);
  return data;
}

/** JSONB reorders object keys, so compare structure rather than serialization. */
export function sameCloudPayload(a:unknown,b:unknown):boolean {
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameCloudPayload(v,b[i]));
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
  const keys=Object.keys(x);
  return keys.length===Object.keys(y).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(y,k)&&sameCloudPayload(x[k],y[k]));
}
export function confirmedCloudWrite(saved:CloudSave|null, payload:unknown, revision:number):boolean {
  return !!saved&&saved.revision===revision+1&&sameCloudPayload(saved.payload,payload);
}
export async function writeCloudSave(json: string, revision: number, userId: string): Promise<CloudSave> {
  if (!cloud) throw new Error('Cloud saves are not configured yet.');
  const payload = JSON.parse(json);
  validateCloudPayload(payload);
  // Retrying with the original revision cannot overwrite a newer save.
  // Reconcile ambiguous outcomes before attempting another write.
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = await accountToken(userId);
    let data: unknown = null;
    let error: { code?: string } | null = null;
    let fallback = typeof CompressionStream === 'undefined';
    if (!fallback) {
      try {
        const body = JSON.stringify({save_payload: payload, expected_revision: revision});
        const compressed = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
        const response = await fetch('/api/cloud-save', {
          method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/gzip'},
          body:compressed,signal:AbortSignal.timeout(CLOUD_SAVE_TIMEOUT_MS),
        });
        fallback = response.status === 404 || response.status === 405;
        if (!fallback) {
          const result = await response.json();
          if (response.ok) data = result;
          else error = {code:result.code};
        }
      } catch { error = {}; /* reconcile uncertain outcomes below */ }
    }
    if (fallback) {
      const result = await cloud.rpc('write_game_save', {
        save_payload: payload, expected_revision: revision,
      }).abortSignal(AbortSignal.timeout(CLOUD_SAVE_TIMEOUT_MS)).single().setHeader('Authorization', `Bearer ${token}`);
      data = result.data; error = result.error;
    }
    const saved = data as CloudSave;
    if (!error && confirmedCloudWrite(saved, payload, revision)) return saved;
    if (error?.code === '23514') throw new Error('The cloud rejected this save because it exceeds a data or size limit. Export a device backup and retry after syncing sprites.');
    if (error?.code === '28000' || error?.code === '42501') throw new Error('Your cloud session is no longer authorized. Sign in again without clearing your device data.');
    let latest: CloudSave | null = null;
    let checked = false;
    try { latest = await readCloudSave(userId); checked = true; } catch { /* outcome unknown */ }
    if (confirmedCloudWrite(latest, payload, revision)) return latest!;
    if (error?.code === '40001' || (latest && latest.revision > revision)) {
      throw new Error('Cloud progress changed. Refresh cloud info before saving again; your device progress is unchanged.');
    }
    if (!checked || (latest?.revision ?? 0) !== revision || attempt === 2) break;
    await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
  }
  throw new Error('Could not confirm the cloud save. Your device progress is unchanged. Refresh cloud info before retrying, or export a device backup.');
}

export function downloadBackup(json: string, prefix = 'coco-kemon-save') {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
