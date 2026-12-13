import { createClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import type { CloudflareNeuronUsage } from '../src/lib/neuronUsage.js';

const AUTH_ORIGIN = 'https://lrjszbguvqgdsqvvcoqe.supabase.co';
const AUTH_PUBLIC_KEY = 'sb_publishable_y7dGWisvgKzLvRVpbzd0zw_BISm05fI';
const auth = createClient(AUTH_ORIGIN, AUTH_PUBLIC_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(5000) }) },
});

const TTL = 120_000;
const FREE_NEURONS_PER_DAY = 10_000;
const GRAPHQL = `query MeteredNeurons($account: string!, $start: Time!, $end: Time!) {
  viewer { accounts(filter: {accountTag: $account}) {
    aiInferenceAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) {
      sum { totalNeurons }
    }
  }}
}`;

export function parseNeuronTotal(value: unknown): number {
  const v = value as { errors?: unknown; data?: { viewer?: { accounts?: {
    aiInferenceAdaptiveGroups?: { sum?: { totalNeurons?: unknown } }[];
  }[] } } } | null;
  const accounts = v?.data?.viewer?.accounts;
  const groups = accounts?.[0]?.aiInferenceAdaptiveGroups;
  if ((v?.errors && (!Array.isArray(v.errors) || v.errors.length)) ||
      !Array.isArray(accounts) || accounts.length !== 1 ||
      !Array.isArray(groups) || groups.length > 1) throw new Error('Incomplete analytics');
  if (groups.length === 0) return 0;
  const total = groups[0]?.sum?.totalNeurons;
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) throw new Error('Invalid neuron total');
  return total;
}

export function meteringWindow(now: number) {
  const start = new Date(now).toISOString().slice(0, 10);
  const resetAt = Date.parse(start + 'T00:00:00.000Z') + 86_400_000;
  return { start: start + 'T00:00:00Z', end: new Date(now).toISOString(), resetAt };
}

export async function queryMeteredNeurons(
  account: string, secret: string, now: number, fetcher: typeof fetch = fetch,
): Promise<CloudflareNeuronUsage> {
  const { start, end, resetAt } = meteringWindow(now);
  const response = await fetcher('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: GRAPHQL, variables: { account, start, end } }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Analytics unavailable');
  return { used: parseNeuronTotal(await response.json()), freeAllowance: FREE_NEURONS_PER_DAY, checkedAt: now, resetAt };
}

let cached: { account: string; usage: CloudflareNeuronUsage } | undefined;
let inflight: { account: string; resetAt: number; promise: Promise<CloudflareNeuronUsage> } | undefined;
async function currentUsage(account: string, secret: string) {
  const now = Date.now();
  const { resetAt } = meteringWindow(now);
  if (cached?.account === account && cached.usage.resetAt === resetAt && now - cached.usage.checkedAt < TTL) return cached.usage;
  if (inflight?.account === account && inflight.resetAt === resetAt) return inflight.promise;
  const job = { account, resetAt, promise: queryMeteredNeurons(account, secret, now) };
  inflight = job;
  try {
    const usage = await job.promise;
    if (inflight === job) cached = { account, usage };
    return usage;
  } finally { if (inflight === job) inflight = undefined; }
}

export async function cloudflareNeuronUsage(req: Request, res: Response) {
  res.set('Cache-Control', 'private, no-store');
  const owner = process.env.BOOP_USAGE_OWNER_EMAIL?.trim().toLowerCase();
  const authToken = req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if (!owner || !authToken || authToken.length > 8000) return res.status(404).json({ error: 'Usage not available.' });
  try {
    const { data, error } = await auth.auth.getUser(authToken);
    if (error || !data.user?.email_confirmed_at || data.user.email?.toLowerCase() !== owner) {
      return res.status(404).json({ error: 'Usage not available.' });
    }
    const account = process.env.BOOP_CF_ANALYTICS_ACCOUNT_ID?.trim();
    const secret = process.env.BOOP_CF_ANALYTICS_TOKEN?.trim() || process.env.BOOP_CF_ANALYTICSTOKEN?.trim();
    if (!account || !/^[a-f0-9]{32}$/i.test(account) || !secret) throw new Error('Analytics not configured');
    return res.json(await currentUsage(account, secret));
  } catch {
    return res.status(503).json({ error: 'Cloudflare usage temporarily unavailable.' });
  }
}
