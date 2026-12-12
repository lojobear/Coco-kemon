# Cloudflare Workers deployment

This app deploys a static Vite frontend and an Express API together as one Worker.

## Workers Builds settings

- Root directory: `/`
- Build command: `bun run build`
- Deploy command: `npx wrangler deploy`
- Version command (preview branches): `npx wrangler versions upload`
- Build variable: `BUN_VERSION=1.4.2`

The committed Bun lockfile must be generated with a compatible Bun version. Do not
manually change `lockfileVersion`. After changing dependencies, run
`bun install` with Bun 1.4.2 and commit both `package.json` and `bun.lock`.
Wrangler is pinned in development dependencies for reproducible deployments.

Wrangler runs `scripts/build-worker.mjs` before deployment. It bundles Express
using Node exports and Gemini using its fetch-based web SDK. The Worker starts
Express on port 3000, and `/api` routes run before the SPA asset fallback.
The existing Node/Vercel entry points remain available.

## Runtime configuration

In the Worker's **Settings → Variables and Secrets**, set `GEMINI_API_KEY` as a
secret. Optional model overrides are `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL`.
These belong to the running Worker, not just the build environment. With the
committed compatibility date and `nodejs_compat`, bindings populate `process.env`.

Frontend Supabase configuration uses `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` in the build environment; use the project's public
publishable key, never a service-role key. Rebuild after changing frontend values.

For Google login, add `https://coco-kemon.logaandavid.workers.dev/` to Supabase
Authentication → URL Configuration → Redirect URLs. If this is the primary app,
use it as the Site URL too. Start a fresh login from that same address. An old
Cloud Run Site URL can send users back to the previous deployment.

## One-time Durable Object budget migration

Boop's daily image budget now uses the `BOOP_IMAGE_BUDGET` Durable Object
defined in `wrangler.jsonc`. That object serializes image-neuron reservations
across simultaneous Worker requests. The prior day's KV values are read during
migration so switching ledgers does not grant extra allowance mid-day.

Boop reserves **104.2 neurons** for a 512px FLUX.2 Klein image request.
Boop's persistent sprite cache is checked before generation. The daily
reservation ledger resets at midnight UTC.

**On first release only:** Cloudflare's `wrangler versions upload` preview
command cannot apply a new Durable Object migration. An authorized operator
must run `npx wrangler deploy` once with the approved commit to apply migration
`v1-image-budget-ledger`. After that, normal `wrangler versions upload`
works again. Do not try to deploy a pending migration as a preview alone.

Keep `BOOP_SAFE_SPENDING=1` and the `QUARKPOP_CACHE` KV binding. If the
Durable Object binding, ledger, or legacy KV is unavailable, Boop fails closed
for new image inference until restored. Boop caps daily image reservations at
25,000 neurons. Cloudflare includes 10,000 free neurons per day across the
account, then bills usage on Workers Paid at $0.011 per 1,000 neurons. Other
Workers and Cloudflare products can add charges.

## Verification

Run `npm test`, `npm run lint`, and `npm run test:cloudflare`.
The Cloudflare test builds the frontend, starts the real local Workers runtime,
and verifies frontend HTML, runtime environment variables, GET/POST combinations,
unknown API routes, and malformed JSON. It does not call Gemini or require a key.

After deployment, check `/api/health`: it should return JSON with `status: "ok"`
and `hasGeminiKey: true`. Water + Fire should produce Steam. Also try a new
AI-generated combination; local deterministic tests do not verify your production
Gemini credentials, model availability, or quota.

### Owner-only Cloudflare neuron meter

The Sprites view shows Cloudflare-reported Workers AI usage across the account
only to the confirmed Supabase account matching `BOOP_USAGE_OWNER_EMAIL`.
This can include text and other apps. It is separate from Boop's image
reservation ledger; it does not alter image admission, provider fallback, or
billing limits. Both counters use the UTC day. Cloudflare analytics may lag.

Configure these bindings on the production Worker:
- `BOOP_USAGE_OWNER_EMAIL`: the Boop owner's existing, verified cloud-login email.
- `BOOP_CF_ANALYTICS_ACCOUNT_ID`: the Cloudflare account being metered.
- `BOOP_CF_ANALYTICS_TOKEN`: **secret**, a Cloudflare API token scoped to that
  account with **Account Analytics: Read**. Do not reuse a deployment token or
  put this token in a `VITE_` variable, the repository, or client storage.

Sign in with the configured owner and open Sprites → Missing sprites to check
the two counters. The owner-only response is not publicly cacheable and a
missing/unavailable meter never substitutes the reservation balance as usage.
