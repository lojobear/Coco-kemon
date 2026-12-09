import type { Express } from 'express';
import { getPersistentCacheBinding } from './cacheBinding.js';
import { ApiFailure, publicFailure } from './gemini.js';
import { clientId, takeAiBudget } from './rateLimit.js';

export function registerPlayerReports(app: Express) {
  app.post('/api/player-report', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { kind, subject, details, replyEmail } = req.body ?? {};
      if ((kind !== 'ai-content' && kind !== 'privacy') ||
          typeof subject !== 'string' || !subject.trim() || subject.length > 160 ||
          typeof details !== 'string' || !details.trim() || details.length > 2000 ||
          (replyEmail !== undefined && (kind !== 'privacy' || typeof replyEmail !== 'string' ||
            replyEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail)))) {
        throw new ApiFailure(400, 'Check the subject, description, and optional reply email.');
      }
      takeAiBudget('report:' + clientId(req), 30);
      const store = getPersistentCacheBinding();
      if (!store) throw new ApiFailure(503, 'Reports are temporarily unavailable. Please try again.');
      const id = crypto.randomUUID();
      const receivedAt = new Date().toISOString();
      await store.put(`boop:player-report:v1:${receivedAt}:${id}`, JSON.stringify({
        id, receivedAt, kind, subject: subject.trim(), details: details.trim(),
        ...(replyEmail ? { replyEmail } : {}),
      }), { expirationTtl: 90 * 86400 });
      res.status(201).json({ id });
    } catch (error) {
      const failure = publicFailure(error);
      res.status(failure.status).json({ error: failure.error });
    }
  });
}
