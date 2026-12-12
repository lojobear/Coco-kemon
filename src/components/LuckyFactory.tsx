import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import '../styles/lucky-factory.css';
import { requestLuckyArt, validLuckyArtRequest } from '../lib/luckyArtClient';

type Find = { name: string };
const sendNames = (frame: HTMLIFrameElement | null, names: string[]) => {
  frame?.contentWindow?.postMessage({ type: 'boop-lucky-inspiration', names }, window.location.origin);
};
export function LuckyFactory({ finds }: { finds: readonly Find[] }) {
  const [open, setOpen] = useState(false);
  const [mix, setMix] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const sampled = useRef<string[]>([]);
  const title = useId();
  const launch = useCallback(() => {
    sampled.current = [];
    setMix(false);
    setOpen(true);
  }, []);
  const quit = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }, []);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const relay = (event: MessageEvent) => {
      const source = frame.current?.contentWindow;
      if (!source || event.source !== source || event.origin !== window.location.origin) return;
      const msg = event.data;
      if (msg?.type !== 'boop-lucky-request-art' || !validLuckyArtRequest(msg.seed, msg.serial)) return;
      const { seed, serial } = msg;
      const reply = (result: object) => {
        if (source === frame.current?.contentWindow) {
          source.postMessage({ type: 'boop-lucky-cloud-art', seed, ...result }, window.location.origin);
        }
      };
      void requestLuckyArt(seed, serial).then(data => reply({ data }), error =>
        reply({ error: error instanceof Error ? error.message.slice(0, 180) : 'Cloudflare artwork is unavailable.' }));
    };
    window.addEventListener('message',relay);
    return () => window.removeEventListener('message',relay);
  }, [open]);
  return <>
    <button ref={launcher} type="button" className="boop-lucky-launch" onClick={launch}><Sparkles size={16} aria-hidden="true" />Lucky Factory</button>
    {open && <dialog ref={dialog} className="boop-lucky-dialog" aria-labelledby={title} onClose={quit}>
      <div className="boop-lucky-bar">
        <strong id={title}>Lucky Factory</strong>
        <label title="Optional. Uses a sample of your find names on this device only.">
          <input
            type="checkbox" checked={mix} disabled={!finds.length}
            onChange={event => {
              const next = event.currentTarget.checked;
              if (next) {
                const names = [...new Set(finds.map(item => item.name.trim().slice(0, 70)).filter(Boolean))];
                // Reservoir sample of the full collection; only names are sent to the same-origin capsule game.
                sampled.current = names.slice(0, 100);
                for (let i = 100; i < names.length; i++) {
                  const index = Math.floor(Math.random() * (i + 1));
                  if (index < 100) sampled.current[index] = names[i];
                }
              }
              setMix(next);
              sendNames(frame.current, next ? sampled.current : []);
            }}
          />
          Mix in finds
        </label>
        <button type="button" onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <iframe
        ref={frame}
        title="Lucky Factory capsule machine"
        src="/lucky-factory/index.html"
        sandbox="allow-scripts allow-same-origin allow-downloads"
        referrerPolicy="no-referrer"
        onLoad={() => {
          sendNames(frame.current, mix ? sampled.current : []);
          frame.current?.contentWindow?.postMessage({ type: 'boop-lucky-cloud-config' }, window.location.origin);
        }}
      />
    </dialog>}
  </>;
}
