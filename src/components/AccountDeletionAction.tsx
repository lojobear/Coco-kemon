import { useId, useState } from 'react';
import { requestJson } from '../lib/api';
import { cloud } from '../lib/cloudSave';

export function AccountDeletionAction({ userId, disabled }: { userId: string; disabled?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');

  return <div className="space-y-2">
    {!open && !reference && <button type="button" className="boop-secondary" disabled={disabled} onClick={() => setOpen(true)}>Delete Boop account</button>}
    {open && !reference && <form className="space-y-2 rounded-xl border p-3" onSubmit={async event => {
      event.preventDefault();
      if (pending || disabled || confirmation !== 'DELETE') return;
      setPending(true);
      setError('');
      try {
        const { data } = await cloud!.auth.getSession();
        if (data.session?.user.id !== userId) throw new Error('Your account changed. Sign in again.');
        const result = await requestJson<{ id: string }>('/api/account-deletion', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
          body: JSON.stringify({ confirm: confirmation }),
        });
        setReference(result.id);
        setConfirmation('');
        setOpen(false);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Could not request deletion. Please try again.');
      } finally {
        setPending(false);
      }
    }}>
      <p>This requests permanent deletion of your Boop account, cloud save, and private sprite library. Device saves and exported files stay on your devices. Your Google account remains active.</p>
      <label htmlFor={id} className="block">Type DELETE to confirm</label>
      <input id={id} className="rounded border p-2" value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="off" autoCapitalize="characters" maxLength={6} disabled={pending} />
      <div className="flex flex-wrap gap-2">
        <button className="boop-primary" disabled={pending || disabled || confirmation !== 'DELETE'}>{pending ? 'Sending…' : 'Request account deletion'}</button>
        <button type="button" className="boop-secondary" disabled={pending} onClick={() => { setOpen(false); setConfirmation(''); setError(''); }}>Cancel</button>
      </div>
    </form>}
    {error && <p role="alert">{error}</p>}
    {reference && <p role="status">Deletion requested. Keep this reference for follow-up <strong>{reference}</strong>.</p>}
  </div>;
}
