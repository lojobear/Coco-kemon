import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { cloud } from '../lib/cloudSave';
import { AccountDeletionAction } from './AccountDeletionAction';
import { PlayerReport } from './PlayerReport';

function AccountDeletionPage() {
  const [user, setUser] = useState<User | null>();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!cloud) return;
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);

  return <>
    <h1 className="text-2xl font-bold">Delete your Boop account</h1>
    <p>To request deletion outside the app, sign in with the Google account you used for Boop. You can also request deletion in Boop under Profile → Cloud saves → Delete Boop account.</p>
    <p>Deletion covers your Boop account, cloud save, and private sprite library. It does not delete your Google account, device saves, or backups you exported. If you played without signing in, there is no Boop account to delete. Clear Boop’s app or browser storage to remove device data.</p>
    {!cloud ? <p>Sign-in is temporarily unavailable. Use the contact form below for help.</p>
      : user === undefined ? <p role="status">Checking your sign-in…</p>
      : user ? <>
        <p className="break-all">Signed in as {user.email ?? 'your Boop account'}.</p>
        <div key={user.id}><AccountDeletionAction userId={user.id} /></div>
        <button type="button" className="boop-secondary" onClick={() => void cloud.auth.signOut({ scope: 'local' }).then(({ error }) => {
          if (error) setMessage('Could not sign out. Please try again.');
        })}>Sign out</button>
      </> : <button type="button" className="boop-primary" disabled={pending} onClick={async () => {
        setPending(true);
        setMessage('');
        try {
          const { error } = await cloud.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: window.location.origin + '/account-deletion', queryParams: { prompt: 'select_account' } },
          });
          if (error) throw error;
        } catch {
          setMessage('Could not open Google sign-in. Please try again or contact Boop below.');
          setPending(false);
        }
      }}>Sign in with Google</button>}
    {message && <p role="alert">{message}</p>}
    <PlayerReport kind="privacy" subject="Boop account deletion help" />
  </>;
}

function PrivacyPage() {
  return <>
    <h1 className="text-2xl font-bold">Boop privacy policy</h1>
    <p>Boop is a crafting and collecting game. You can play without signing in. This policy covers Boop on Android and the web.</p>
    <h2 className="text-lg font-bold">What Boop uses</h2>
    <ul className="list-disc space-y-2 pl-6">
      <li><strong>Device data</strong> includes game progress, settings, and artwork stored by the app or browser. You can export a backup or clear Boop’s app or browser storage.</li>
      <li><strong>Optional Google sign-in</strong> gives Boop account information such as an account identifier and email address. Supabase provides sign-in and stores your profile, cloud saves you choose to create, and private sprites that sync while signed in.</li>
      <li><strong>AI features</strong> send relevant inputs, such as crafting element names, artwork prompts, photos, drawings, or voice transcripts you submit, to Boop’s servers. Depending on the feature and configuration, Boop uses Cloudflare Workers AI, Groq, or Google Gemini for processing. The browser’s speech service handles voice recognition. Generated results may be cached and reused. Avoid submitting private images or personal information in AI prompts.</li>
      <li><strong>Hosting and security</strong> use Cloudflare. Network information and request diagnostics may be processed for delivery, troubleshooting, and abuse prevention.</li>
      <li><strong>Reports</strong> contain the subject, details, and optional reply email you submit. Boop stores reports for up to 90 days for safety review and privacy support.</li>
    </ul>
    <h2 className="text-lg font-bold">Retention and deletion</h2>
    <p>Cloud account information, saves, and private sprites are kept while your Boop account exists. You can request deletion in Cloud saves or from the public <a className="underline" href="/account-deletion">Boop account deletion page</a>. Device copies and exported backups are managed by you. Service logs and backups can have separate retention periods.</p>
    <h2 className="text-lg font-bold">Privacy contact</h2>
    <p>Use the privacy contact form to ask about your data or get help with a deletion request. Include an email if you would like a reply.</p>
    <PlayerReport kind="privacy" subject="Boop privacy question" />
  </>;
}

export function PlayPolicyPage({ deletion }: { deletion: boolean }) {
  return <main className="mx-auto max-w-2xl space-y-4 px-5 py-8 text-base">
    <nav aria-label="Boop information" className="flex flex-wrap gap-4">
      <a className="underline" href="/">Boop</a>
      <a className="underline" href="/privacy">Privacy policy</a>
      <a className="underline" href="/account-deletion">Account deletion</a>
    </nav>
    {deletion ? <AccountDeletionPage /> : <PrivacyPage />}
  </main>;
}
