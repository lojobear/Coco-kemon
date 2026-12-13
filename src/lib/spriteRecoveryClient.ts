import { requestJson } from './api';
import type { CloudflareNeuronUsage } from './neuronUsage';

export async function recoveryBudgetStatus() {
  return requestJson<{ budget:{ used:number;limit:number;remaining:number;resetAt:number };backgroundEnabled:boolean;cadenceMinutes:number }>(
    '/api/sprite-recovery/status',{},12000
  );
}

export async function meteredNeuronUsage(token: string, signal: AbortSignal) {
  const res = await fetch('/api/sprite-recovery/metered-usage', {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
    signal,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Cloudflare usage temporarily unavailable.');
  return await res.json() as CloudflareNeuronUsage;
}
