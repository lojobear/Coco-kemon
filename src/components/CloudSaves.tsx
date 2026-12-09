import { keepLocalRecovery, readLocalRecovery, getLocalSaveBackend } from '../lib/saveData';
import { applySpriteChanges, syncProfileSprites } from '../lib/profileSprites';
import { getSpriteSyncStatus, SPRITE_SYNC_EVENT, trackSpriteSync } from '../lib/spriteAssets';
import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isAndroidNativeShell, nativeOAuthRedirect, sendToAndroid } from '../lib/nativeShell';
import { useGame } from '../lib/gameStore';
import { cloud, readCloudSave, writeCloudSave, validateCloudPayload, cloudPayloadBytes, CLOUD_SAVE_MAX_BYTES, downloadBackup, type CloudSave } from '../lib/cloudSave';
import { loadProfileSprites } from '../lib/profileSprites';
import { AccountDeletionAction } from './AccountDeletionAction';

export function CloudSaves({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { exportSaveData, importSaveData, isSynthesizing, applyProfileSpriteChanges } = useGame();
  const dialog = useRef<HTMLDialogElement>(null);
  const account = useRef<string | null>(null);
  const generation = useRef(0);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!cloud);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<CloudSave | null | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [hasRecovery, setHasRecovery] = useState(false);
  const [spriteStatus, setSpriteStatus] = useState('');
  const [syncStatus, setSyncStatus] = useState(getSpriteSyncStatus);
  useEffect(() => {
    const update = () => setSyncStatus(getSpriteSyncStatus());
    window.addEventListener(SPRITE_SYNC_EVENT, update);
    return () => window.removeEventListener(SPRITE_SYNC_EVENT, update);
  }, []);
  // Always access the latest store callbacks after asynchronous requests.
  const game = useRef({ exportSaveData, importSaveData, isSynthesizing, applyProfileSpriteChanges });
  game.current = { exportSaveData, importSaveData, isSynthesizing, applyProfileSpriteChanges };

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open) dialog.current?.close();
    void readLocalRecovery().then(value=>setHasRecovery(Boolean(value))).catch(()=>{});
  }, [open]);

  useEffect(() => {
    if (!cloud) return;
    let alive = true;
    const accept = (next: User | null) => {
      if (!alive) return;
      if (account.current !== (next?.id ?? null)) {
        generation.current++;
        account.current = next?.id ?? null;
        setSnapshot(undefined);
        setBusy(false);
        setMessage('');
        setSpriteStatus('');
      }
      setUser(next);
      setReady(true);
    };
    const { data: { subscription } } = cloud.auth.onAuthStateChange((_event, session) => accept(session?.user ?? null));
    cloud.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      if (error) { setMessage('Sign-in could not finish. Please try Google sign-in again.'); setReady(true); }
      else accept(data.session?.user ?? null);
    }).catch(() => { if (alive) { setMessage('Could not check your account. Reload to retry.'); setReady(true); } });
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const errorType = searchParams.get('error') || hashParams.get('error');
    const errorDesc = searchParams.get('error_description') || hashParams.get('error_description');
    if (errorType) {
      const decoded = errorDesc ? decodeURIComponent(errorDesc).replace(/\+/g, ' ') : '';
      if (errorType === 'access_denied' || decoded.toLowerCase().includes('access')) {
        setMessage('Access was denied by Google. If your OAuth screen is in "Testing" mode, add your email under Google Cloud Console → OAuth consent screen → Test users.');
      } else if (decoded.toLowerCase().includes('unable to exchange external code')) {
        setMessage('Supabase could not exchange the code with Google. Check that your Google Client Secret in Supabase Dashboard (Authentication → Providers → Google) matches your Google Cloud Console credentials and has no extra spaces.');
      } else if (decoded.toLowerCase().includes('missing secret') || decoded.toLowerCase().includes('secret')) {
        setMessage('Google Client Secret is missing in Supabase. In Supabase Dashboard → Authentication → Providers → Google, enter your Client Secret (GOCSPX-...) and save.');
      } else {
        setMessage(decoded ? `Sign-in error: ${decoded}` : 'Google sign-in was cancelled or could not finish. Please try again.');
      }
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // Ignore if sandbox prevents history mutation
      }
    }
    return () => { alive = false; generation.current++; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user) return;
    const token = generation.current;
    let alive = true;
    readCloudSave(user.id).then(saved => {
      if (alive && token === generation.current) setSnapshot(saved);
    }).catch(error => {
      if (alive && token === generation.current) setMessage(error.message);
    });
    return () => { alive = false; };
  }, [user?.id]);

  async function run(operation: (current: () => boolean) => Promise<void>) {
    if (busy) return;
    const token = generation.current;
    const current = () => token === generation.current;
    setBusy(true); setMessage('');
    try { await operation(current); }
    catch (error) { if (current()) setMessage(error instanceof Error ? error.message : 'Please try again.'); }
    finally { if (current()) setBusy(false); }
  }

  const button = 'boop-cloud-button rounded-xl border px-3 py-2 text-sm disabled:cursor-not-allowed';
  return <dialog ref={dialog} onCancel={onClose} onClose={onClose}
    aria-labelledby="cloud-title" aria-busy={busy} className="boop-cloud-dialog m-auto w-[calc(100%-2rem)] max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl border p-5 shadow-2xl backdrop:bg-black/70">
    <div className="boop-cloud-heading mb-4 flex items-center justify-between gap-3">
      <h2 id="cloud-title" className="text-lg font-bold">Cloud saves</h2>
      <button className={button} onClick={onClose} aria-label="Close cloud saves">Close</button>
    </div>
    <p className="mb-4 text-sm boop-cloud-muted">Keep your discoveries, Foundry collection, wallet, and sold-copy history with your Google account.</p>
    {!cloud ? <p className="text-sm boop-cloud-notice">Cloud saves are coming soon. You can keep playing and export a backup from Save Management.</p> : !ready ? <p role="status">Checking your account…</p> : !user ? <>
      <p className="mb-3 text-sm boop-cloud-muted">Signing in connects your Google account to Boop. Your private sprite library syncs automatically while you’re signed in. Cloud saves of game progress are manual.</p>
      <button className={button} disabled={busy} onClick={() => run(async () => {
        // Google's OAuth disallows sign-in inside an embedded Android WebView.
        // Open the consent flow in Chrome, then return the PKCE code to Boop.
        const native = isAndroidNativeShell();
        const { data, error } = await cloud!.auth.signInWithOAuth({ provider: 'google', options: {
          redirectTo: native ? nativeOAuthRedirect() : window.location.origin + '/',
          skipBrowserRedirect: native,
          queryParams: { prompt: 'select_account' },
        } });
        if (error) throw new Error('Google sign-in could not start. Please try again.');
        if (native && (!data.url || !sendToAndroid({ type: 'oauth', url: data.url }))) {
          throw new Error('The Android sign-in bridge is unavailable. Install the latest Boop APK and try again.');
        }
      })}>Sign in with Google</button>
      <p className="mt-3 text-xs boop-cloud-secondary">Signing in leaves your current collection in place. Choose Save to cloud or Load from cloud afterward.</p>
    </> : <div className="space-y-3">
      <p className="break-all text-sm">Signed in as <strong>{user.email ?? 'Google user'}</strong></p>
      <p className="text-xs boop-cloud-muted">{snapshot === undefined ? 'Cloud info has not loaded yet.' : snapshot === null ? 'No cloud save yet. Save this device’s collection to get started.' : `Cloud save: ${new Date(snapshot.updated_at).toLocaleString()} · revision ${snapshot.revision}`}</p>
      <p className="text-xs boop-cloud-secondary">Device saves are automatic ({getLocalSaveBackend()}). Cloud saves are manual: save before switching devices, then load on the other device. Progress saves independently of sprite uploads.</p>
      <div className="boop-cloud-sprite-library rounded-xl border p-3 space-y-2">
        <h3 className="font-bold text-sm boop-cloud-section-title">Profile sprite library</h3>
        <p className="text-xs boop-cloud-muted">Sprites upload automatically while signed in and become available for matching discoveries on your other devices. Game progress still uses Save to cloud and Load from cloud.</p>
        <div className="boop-cloud-button-grid grid grid-cols-2 gap-2">
          <button className={button} disabled={busy || isSynthesizing} onClick={() => run(async current => {
            const local = game.current.exportSaveData();
            const result = await trackSpriteSync(() => syncProfileSprites(user.id, local, 'save'));
            if (current()) { game.current.applyProfileSpriteChanges(result.changes); setSpriteStatus(`${result.count} sprites saved privately to your profile.`); }
          })}>Save sprites</button>
          <button className={button} disabled={busy || isSynthesizing} onClick={() => run(async current => {
            const currentJson = game.current.exportSaveData();
            const restored = await loadProfileSprites(user.id, currentJson);
            if (!current()) return;
            if (!restored.count) { setSpriteStatus('No matching discovered sprites to restore on this device.'); return; }
            if (!window.confirm(`Restore ${restored.count} saved profile sprites onto your device? A local recovery backup will be kept.`)) return;
            if (game.current.isSynthesizing) throw new Error('Finish crafting first.');
            try { await keepLocalRecovery(currentJson); }
            catch { throw new Error('Not enough local space for a recovery backup. Export your collection first.'); }
            setHasRecovery(true);
            if (!await game.current.importSaveData(restored.json)) throw new Error('Could not restore sprites. Your recovery backup is preserved.');
            setSpriteStatus(`Restored ${restored.count} sprites from your profile.`);
          })}>Restore sprites</button>
        </div>
        <p role="status" className="text-xs boop-cloud-sync">{syncStatus.pending ? 'Syncing sprite artwork…' : syncStatus.error || spriteStatus || 'Sprite sync is automatic while signed in.'}</p>
        <button className={button} disabled={busy || syncStatus.pending > 0} onClick={() => {
          window.dispatchEvent(new Event('quarkpop-retry-sprites'));
          setSpriteStatus('Retrying sprite sync…');
        }}>Retry sprite sync</button>
      </div>
      <div className="boop-cloud-button-grid grid grid-cols-2 gap-2">
        <button className={button} disabled={busy || snapshot === undefined || isSynthesizing} onClick={() => run(async current => {
          if (snapshot && !window.confirm(`Replace the cloud collection for ${user.email ?? 'this account'} with this device’s progress?`)) return;
          const local = game.current.exportSaveData();
          let json = JSON.stringify(JSON.parse(local));
          // Game progress must not depend on a full sprite library sync.
          // Existing private references and inline PNGs are valid save data.
          // Compact first only when close to the database's JSONB byte ceiling.
          if (cloudPayloadBytes(JSON.parse(json)) > CLOUD_SAVE_MAX_BYTES - 256 * 1024) {
            setMessage('Compact save: syncing artwork before saving progress…');
            const sprites = await trackSpriteSync(() => syncProfileSprites(user.id, local, 'save'));
            if (!current()) return;
            json = JSON.stringify(applySpriteChanges(JSON.parse(local), sprites.changes));
            game.current.applyProfileSpriteChanges(sprites.changes);
          }
          if (!current()) return;
          const saved = await writeCloudSave(json, snapshot?.revision ?? 0, user.id);
          if (current()) { setSnapshot(saved); setMessage('Progress saved to your Google account. Sprite sync is separate.'); }
        })}>Save to cloud</button>
        <button className={button} disabled={busy || !snapshot || isSynthesizing} onClick={() => run(async current => {
          const saved = await readCloudSave(user.id);
          if (!current()) return;
          if (!saved) { setSnapshot(null); throw new Error('No cloud save found.'); }
          const json = validateCloudPayload(saved.payload);
          if (!window.confirm('Load the cloud collection onto this device? A recovery copy of your current progress will be kept.')) return;
          if (game.current.isSynthesizing) throw new Error('Finish the current synthesis before loading.');
          try { await keepLocalRecovery(game.current.exportSaveData()); }
          catch { throw new Error('There is not enough device storage for a recovery copy. Export a backup and free space before loading.'); }
          setHasRecovery(true);
          if (!await game.current.importSaveData(json)) throw new Error('Could not load the save. Your previous collection and recovery backup are preserved.');
          setSnapshot(saved); setMessage('Cloud collection loaded on this device.');
        })}>Load from cloud</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={busy} onClick={() => run(async current => {
          const saved = await readCloudSave(user.id);
          if (current()) { setSnapshot(saved); setMessage('Cloud info refreshed.'); }
        })}>Refresh cloud info</button>
        <button className={button} disabled={busy} onClick={() => run(async () => {
          const { error } = await cloud!.auth.signOut({ scope: 'local' });
          if (error) throw new Error('Could not sign out. Please retry.');
        })}>Sign out</button>
      </div>
      <p className="text-xs boop-cloud-secondary">Signing out keeps this device’s collection here. Other people using this browser can see it.</p>
      <div key={user.id}><AccountDeletionAction userId={user.id} disabled={busy} /></div>
    </div>}
    <p role="status" aria-live="polite" className="mt-3 text-sm boop-cloud-status">{busy ? (message || 'Working…') : message}</p>
    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-700 pt-3">
      <a className={button} href="/privacy">Privacy policy</a>
      <button className={button} onClick={() => downloadBackup(game.current.exportSaveData())}>Export device backup</button>
      {hasRecovery && <button className={button} onClick={async () => {
        try { const json = await readLocalRecovery(); if (json) downloadBackup(json, 'coco-kemon-before-cloud-load'); }
        catch { setMessage('Recovery storage is unavailable.'); }
      }}>Export recovery copy</button>}
    </div>
  </dialog>;
}
