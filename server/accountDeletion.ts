import type { Express } from 'express';
import { createClient } from '@supabase/supabase-js';
import { getPersistentCacheBinding } from './cacheBinding.js';
import { ApiFailure, publicFailure } from './gemini.js';
import { clientId, takeAiBudget } from './rateLimit.js';

const projectUrl = process.env.VITE_SUPABASE_URL || 'https://lrjszbguvqgdsqvvcoqe.supabase.co';
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_y7dGWisvgKzLvRVpbzd0zw_BISm05fI';

export function registerAccountDeletion(app: Express, verifyAccount: (token: string) => Promise<string | undefined> = async token => {
  const client = createClient(projectUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error && (!error.status || error.status >= 500)) throw new ApiFailure(503, 'Account verification is temporarily unavailable.');
  return data.user?.id;
}) {
  app.post('/api/account-deletion', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const token = req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
      if (!token || token.length > 8192) throw new ApiFailure(401, 'Sign in to request account deletion.');
      takeAiBudget('account-deletion:' + clientId(req), 30);
      if (req.body?.confirm !== 'DELETE') throw new ApiFailure(400, 'Confirm that you want to delete your Boop account.');
      const userId = await verifyAccount(token);
      if (!userId) throw new ApiFailure(401, 'Your session expired. Sign in again.');
      const store = getPersistentCacheBinding();
      if (!store) throw new ApiFailure(503, 'Deletion requests are temporarily unavailable. Please try again.');
      const key = 'boop:account-deletion:v1:' + userId;
      const existing = await store.get(key, 'json') as { id: string } | null;
      if (existing?.id) return res.status(202).json({ id: existing.id });
      // Use the account ID as a stable deduplication key. Keep the request until it is processed.
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
      const id = Array.from(new Uint8Array(hash).slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
      await store.put(key, JSON.stringify({ id, userId, requestedAt: new Date().toISOString() }));
      res.status(202).json({ id });
    } catch (error) {
      const failure = publicFailure(error);
      res.status(failure.status).json({ error: failure.error });
    }
  });
}
