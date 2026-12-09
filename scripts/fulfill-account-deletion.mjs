import { createClient } from '@supabase/supabase-js';

const input = [];
for await (const chunk of process.stdin) input.push(chunk);
const { userId, requestedAt } = JSON.parse(Buffer.concat(input).toString('utf8'));
const stage = process.argv[2];
if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(userId) ||
    !Number.isFinite(Date.parse(requestedAt)) || !['prepare', 'fulfill'].includes(stage)) {
  throw new Error('Supply a verified Boop deletion request on stdin and use prepare or fulfill.');
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BOOP_DELETION_PREPARED_AT, BOOP_ACCESS_TOKEN_LIFETIME_SECONDS } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Set the Boop Supabase URL and server-only admin key.');
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

function check(result, operation) {
  if (result.error) throw new Error(operation + ': ' + result.error.message);
  return result.data;
}

if (stage === 'prepare') {
  check(await admin.auth.admin.updateUserById(userId, { ban_duration: '87600h' }), 'Disable account sign-in');
  console.log('Record this UTC timestamp in BOOP_DELETION_PREPARED_AT:', new Date().toISOString());
} else {
  const prepared = Date.parse(BOOP_DELETION_PREPARED_AT ?? '');
  const lifetimeSeconds = Number(BOOP_ACCESS_TOKEN_LIFETIME_SECONDS);
  if (!Number.isFinite(prepared) || prepared < Date.parse(requestedAt) ||
      !Number.isSafeInteger(lifetimeSeconds) || lifetimeSeconds <= 0 ||
      Date.now() < prepared + lifetimeSeconds * 1000) {
    throw new Error('Run prepare and wait out the project’s configured access-token lifetime before fulfilling.');
  }
  const result = await admin.auth.admin.getUserById(userId);
  if (result.error && result.error.code !== 'user_not_found' && result.error.status !== 404) check(result, 'Verify account state');
  if (!result.error && !(Date.parse(result.data.user?.banned_until ?? '') > Date.now())) {
    throw new Error('The account is still active. Run prepare before fulfilling.');
  }

  const bucket = admin.storage.from('quarkpop-profile-sprites');
  async function removeFolder(path) {
    const pageSize = 100;
    let previousPage = '';
    while (true) {
      const entries = check(await bucket.list(path, { limit: pageSize, sortBy: { column: 'name', order: 'asc' } }), 'List private sprites');
      if (!entries.length) return;
      const page = JSON.stringify(entries.map(entry => entry.name));
      if (page === previousPage) throw new Error('Storage still lists removed files. Retry fulfillment after checking the bucket.');
      previousPage = page;
      const files = [];
      for (const entry of entries) {
        const child = path + '/' + entry.name;
        if (entry.id) files.push(child);
        else await removeFolder(child);
      }
      if (files.length) check(await bucket.remove(files), 'Remove private sprites');
    }
  }
  await removeFolder(userId);
  // These optional administrative controls use a non-cascading user reference.
  check(await admin.from('bloop_controls').delete().eq('owner_id', userId), 'Remove account-owned bot controls');
  if (!result.error) check(await admin.auth.admin.deleteUser(userId, false), 'Permanently remove Boop account');
  // game_saves and sprite_assets are removed by their ON DELETE CASCADE references.
  console.log('Deletion fulfilled. Remove the completed request from the private Worker queue.');
}
