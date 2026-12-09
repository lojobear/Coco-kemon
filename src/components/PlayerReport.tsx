import { useEffect, useId, useRef, useState } from 'react';
import { Flag } from 'lucide-react';
import { requestJson } from '../lib/api';

export function PlayerReport({ kind = 'ai-content', subject = '', label, compact = false }: {
  kind?: 'ai-content' | 'privacy';
  subject?: string;
  label?: string;
  compact?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const title = kind === 'privacy' ? 'Contact Boop about privacy' : 'Report AI content';
  useEffect(() => {
    const onBack = (event: Event) => {
      if (!dialog.current?.open) return;
      event.stopImmediatePropagation();
      if (!pending) dialog.current.close();
    };
    window.addEventListener('boop-native-back', onBack, true);
    return () => window.removeEventListener('boop-native-back', onBack, true);
  }, [pending]);

  return <>
    <button type="button" className={compact ? undefined : 'boop-secondary'} aria-label={compact ? label ?? title : undefined}
      title={compact ? label ?? title : undefined} onClick={() => {
      setSent(false);
      setMessage('');
      dialog.current?.querySelector('form')?.reset();
      dialog.current?.showModal();
    }}>{compact ? <Flag size={16} aria-hidden="true" /> : label ?? title}</button>
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => {
      if (pending) event.preventDefault();
    }} className="boop-cloud-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border p-5 backdrop:bg-black/70">
      <h2 id={titleId} className="mb-3 text-lg font-bold">{title}</h2>
      <form className="space-y-3" onSubmit={async event => {
        event.preventDefault();
        if (pending || sent) return;
        const fields = new FormData(event.currentTarget);
        const replyEmail = String(fields.get('replyEmail') ?? '').trim();
        setPending(true);
        setMessage('');
        try {
          const result = await requestJson<{ id: string }>('/api/player-report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              kind, subject: fields.get('subject'), details: fields.get('details'),
              ...(replyEmail ? { replyEmail } : {}),
            }),
          });
          setSent(true);
          setMessage(`Sent to Boop. Reference ${result.id}.`);
        } catch (error) {
          setMessage(error instanceof Error ? error.message : 'Could not send. Please try again.');
        } finally {
          setPending(false);
        }
      }}>
        <label className="block">Subject
          <input className="block w-full rounded border p-2" name="subject" defaultValue={subject.slice(0, 160)} maxLength={160} required disabled={sent} />
        </label>
        <label className="block">{kind === 'ai-content' ? 'What was offensive or unsafe?' : 'How can we help?'}
          <textarea className="block w-full rounded border p-2" name="details" rows={4} maxLength={2000} required disabled={sent} />
        </label>
        {kind === 'privacy' && <label className="block">Email for reply (optional)
          <input className="block w-full rounded border p-2" name="replyEmail" type="email" maxLength={254} disabled={sent} />
        </label>}
        <p className="text-sm">Please leave out passwords, payment details, and other sensitive information.</p>
        <p role="status" className="text-sm">{message}</p>
        <div className="flex flex-wrap gap-2">
          {!sent && <button className="boop-primary" disabled={pending}>{pending ? 'Sending…' : 'Send to Boop'}</button>}
          <button type="button" className="boop-secondary" disabled={pending} onClick={() => dialog.current?.close()}>Close</button>
        </div>
      </form>
    </dialog>
  </>;
}
