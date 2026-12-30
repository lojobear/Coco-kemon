import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock3, ImageOff, Layers3, Search } from 'lucide-react';
import type { InfiniteElement } from '../lib/infiniteCraftData';
import { activeSpriteRequestKeys, getElementEmoji, SPRITE_REQUEST_EVENT } from '../lib/elementEmoji';
import { meteredNeuronUsage, recoveryBudgetStatus } from '../lib/spriteRecoveryClient';
import { cloud } from '../lib/cloudSave';
import type { CloudflareNeuronUsage } from '../lib/neuronUsage';
import {
  ARTWORK_QUEUE_EVENT, artworkQueueEntries, artworkQueueStatus, retryArtwork,
  type ArtworkTask,
} from '../lib/artworkQueue';
import {
  spriteInventoryItems, spriteInventoryState, type SpriteInventoryState,
} from '../lib/missingSpriteInventory';
import { scanSpriteReadiness } from '../lib/spriteScan';
import { spriteVariantKey } from '../lib/spriteVariant';
import { searchableText } from '../lib/unifiedCollection';

type View = 'needs' | 'all' | 'ready';
type ScanStatus = Record<string, boolean>;

export function MissingSpritesList({
  elements,
  onSelect,
}: {
  elements: readonly InfiniteElement[];
  onSelect: (id: string) => void;
}) {
  const items = useMemo(() => spriteInventoryItems(elements), [elements]);
  const [scanned, setScanned] = useState<ScanStatus>({});
  const [checked, setChecked] = useState(0);
  const [requestKeys, setRequestKeys] = useState(activeSpriteRequestKeys);
  const [cooldown, setCooldown] = useState(() => artworkQueueStatus().cooldown);
  const [queue, setQueue] = useState<ArtworkTask[]>(artworkQueueEntries);
  const [view, setView] = useState<View>('needs');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(35);
  const [notice, setNotice] = useState('');
  const [dailyBudget, setDailyBudget] = useState<{used:number;limit:number;remaining:number;resetAt:number}>();
  useEffect(() => {
    const refreshBudget = () => void recoveryBudgetStatus().then(x => setDailyBudget(x.budget)).catch(() => undefined);
    refreshBudget();
    window.addEventListener(ARTWORK_QUEUE_EVENT, refreshBudget);
    return () => window.removeEventListener(ARTWORK_QUEUE_EVENT, refreshBudget);
  }, []);

  const [meter, setMeter] = useState<CloudflareNeuronUsage | 'unavailable' | null>(null);
  useEffect(() => {
    if (!cloud) return;
    let active = true;
    let latest: AbortController | undefined;
    const refresh = async () => {
      latest?.abort();
      const controller = new AbortController();
      latest = controller;
      try {
        const { data } = await cloud!.auth.getSession();
        if (!active || controller.signal.aborted) return;
        const value = data.session
          ? await meteredNeuronUsage(data.session.access_token, controller.signal)
          : null;
        if (active && !controller.signal.aborted) setMeter(value);
      } catch {
        if (active && !controller.signal.aborted) setMeter('unavailable');
      }
    };
    void refresh();
    const interval = window.setInterval(() => { if (!document.hidden) void refresh(); }, 120_000);
    const { data: { subscription } } = cloud.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        latest?.abort();
        setMeter(null);
      } else if (event === 'SIGNED_IN') {
        // Do not call getSession from inside the auth callback lock.
        window.setTimeout(() => { if (active) void refresh(); }, 0);
      }
    });
    return () => {
      active = false;
      latest?.abort();
      window.clearInterval(interval);
      subscription.unsubscribe();
    };
  }, []);

  // Scan saved/profile art in bounded batches to keep Android scrolling responsive.
  useEffect(() => {
    let cancelled = false;
    setChecked(0);
    setScanned({});
    const toCheck = items.filter(item => !item.customArt);
    void scanSpriteReadiness(
      toCheck,
      async (name, shiny) => Boolean(await getElementEmoji(name, false, '', false, shiny)),
      (batch, progress) => {
        if (cancelled) return;
        setScanned(previous => ({ ...previous, ...Object.fromEntries(
          Object.entries(batch).filter(([key]) => previous[key] !== true),
        ) }));
        setChecked(progress);
      },
      () => cancelled,
    );
    return () => { cancelled = true; };
  }, [items]);

  useEffect(() => {
    const refresh = () => {
      setQueue(artworkQueueEntries());
      setCooldown(artworkQueueStatus().cooldown);
    };
    window.addEventListener(ARTWORK_QUEUE_EVENT, refresh);
    return () => window.removeEventListener(ARTWORK_QUEUE_EVENT, refresh);
  }, []);

  useEffect(() => {
    const refresh = () => setRequestKeys(activeSpriteRequestKeys());
    window.addEventListener(SPRITE_REQUEST_EVENT, refresh);
    return () => window.removeEventListener(SPRITE_REQUEST_EVENT, refresh);
  }, []);

  useEffect(() => {
    const refreshArt = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      const match = items.find(item => item.key === key);
      if (!match) return;
      // An event also fires when retry starts. Check cache-only so a pending
      // render is never counted as finished until its actual image is saved.
      void getElementEmoji(match.name, false, '', false, match.shiny)
        .then(sprite => {
          if (sprite) setScanned(prev => ({ ...prev, [key]: true }));
        })
        .catch(() => undefined);
    };
    window.addEventListener('oddkin-emoji-retry', refreshArt);
    return () => window.removeEventListener('oddkin-emoji-retry', refreshArt);
  }, [items]);

  const tasksByVariant = useMemo(() => {
    const index = new Map<string, ArtworkTask>();
    for (const task of queue) {
      const key = spriteVariantKey(task.name, task.shiny);
      if (!index.has(key)) index.set(key, task);
    }
    return index;
  }, [queue]);
  const activeRequests = useMemo(() => new Set(requestKeys), [requestKeys]);
  const rows = useMemo(() =>
    items.map(item => ({
      item,
      status: spriteInventoryState(item, scanned[item.key], tasksByVariant.get(item.key), activeRequests.has(item.key)),
    })), [items, scanned, tasksByVariant, activeRequests],
  );

  const totals = useMemo(() => rows.reduce((counts, entry) => {
    counts[entry.status.state]++;
    return counts;
  }, { ready: 0, queued: 0, preparing: 0, generating: 0, retry: 0, missing: 0, checking: 0 } as Record<SpriteInventoryState, number>), [rows]);

  const filtered = useMemo(() => {
    const q = searchableText(search);
    return rows.filter(({ item, status }) =>
      (!q || searchableText(item.name).includes(q)) &&
      (view === 'all' || (view === 'ready' ? status.state === 'ready' : status.state !== 'ready'))
    );
  }, [rows, search, view]);

  const queueable = filtered.filter(({ status }) => status.state === 'missing' || status.state === 'retry').slice(0, 5);
  const queueFive = () => {
    queueable.forEach(({ item }) => retryArtwork(item.name, item.shiny));
    setNotice(`Added ${queueable.length} missing ${queueable.length === 1 ? 'sprite' : 'sprites'} to the artwork queue.`);
  };

  const unready = totals.queued + totals.preparing + totals.generating + totals.retry + totals.missing;
  const active = totals.preparing + totals.generating;
  const scanTotal = items.filter(item => !item.customArt).length;

  return (
    <section className="boop-missing-sprites" aria-label="Missing and ungenerated sprites">
      <div className="boop-missing-heading">
        <div><h2>Missing sprites</h2><p>Craft and Foundry discoveries, including unlocked shiny variants. Preview art doesn't count as a finished AI sprite.</p></div>
        <span className="boop-missing-total">{unready} need art{totals.checking > 0 ? ' · still checking' : ''}</span>
      </div>
      <p className="boop-recovery-progress" role="status">
        Automatic retries are off.
        {dailyBudget ? ` · Boop sprite reservations: ${Math.round(dailyBudget.used).toLocaleString()}/${dailyBudget.limit.toLocaleString()} neurons (not billed usage)` : ''}
      </p>
      {meter && <p className="boop-recovery-progress" role="status">
        {meter === 'unavailable' || meter.resetAt <= Date.now()
          ? 'Cloudflare usage temporarily unavailable.'
          : `Cloudflare metered today (whole account): ${Math.round(meter.used).toLocaleString()} of ${meter.freeAllowance.toLocaleString()} free neurons · Checked ${new Date(meter.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · Resets 00:00 UTC`}
      </p>}
      <div className="boop-missing-stats">
        <div><strong>{totals.queued}</strong><span>{cooldown ? 'Queued · cooling down' : 'Queued'}</span></div>
        <div><strong>{active}</strong><span>{totals.generating ? 'Generating now' : 'Checking or saving'}</span></div>
        <div><strong>{totals.ready}</strong><span>Saved artwork</span></div>
      </div>
      <div className="boop-missing-tools">
        <label className="boop-missing-search"><Search size={15} />
          <input value={search} onChange={e => { setSearch(e.target.value); setLimit(35); setNotice(''); }} placeholder="Find a discovery..." aria-label="Search missing sprites" />
        </label>
        <div className="boop-missing-switch" role="group" aria-label="Artwork status filter">
          {([['needs', 'Needs art'], ['all', 'All'], ['ready', 'Ready']] as const).map(([id, label]) =>
            <button key={id} type="button" aria-pressed={view === id} onClick={() => { setView(id); setLimit(35); setNotice(''); }}>{label}</button>)}
        </div>
      </div>
      <div className="boop-missing-actions">
        <button type="button" disabled={!queueable.length} onClick={queueFive}>Queue up to 5 missing</button>
        <small>{checked < scanTotal ? `Checking saved sprites… ${checked} / ${scanTotal}` : `${items.length} variants checked against available saved art`}</small>
      </div>
      {notice && <p className="boop-missing-message" role="status">{notice}</p>}
      <div className="boop-missing-list">
        {filtered.slice(0, limit).map(({ item, status }) =>
          <div className="boop-missing-row" key={item.key}>
            <div className="boop-missing-marker" aria-hidden="true">
              {status.state === 'ready' ? <Check size={17} /> : status.state === 'missing' ? <ImageOff size={17} /> : status.state === 'checking' ? <Layers3 size={17} /> : <Clock3 size={17} />}
            </div>
            <button type="button" className="boop-missing-name" onClick={() => onSelect(item.id)} title="Edit artwork in Sprite Lab">
              <strong>{item.name}{item.shiny ? ' ✨' : ''}</strong>
              <small>{status.label}</small>
            </button>
            {status.state === 'missing' || status.state === 'retry'
              ? <button type="button" className="boop-missing-queue" onClick={() => { retryArtwork(item.name, item.shiny); setNotice(`${item.name} added to queue.`); }}>{status.state === 'retry' ? 'Retry' : 'Queue'}</button>
              : <span className={`boop-missing-state boop-missing-state--${status.state}`}>{status.state === 'ready' ? 'Ready' : status.state === 'checking' ? 'Checking' : status.state === 'generating' ? 'Generating' : status.state === 'preparing' ? 'Processing' : 'Queued'}</span>}
          </div>
        )}
        {!filtered.length && <div className="boop-missing-empty">{checked < scanTotal ? 'Still checking your saved artwork…' : view === 'needs' && !search.trim() ? 'All checked discovery sprites have artwork! 🎉' : 'No matching discoveries.'}</div>}
      </div>
      {filtered.length > limit && <button type="button" className="boop-missing-more" onClick={() => setLimit(n => n + 35)}>Show 35 more · {filtered.length - limit} remaining</button>}
      <p className="boop-missing-footnote">Checking saved artwork uses no image credits. A failed sprite stays here until you choose to retry.</p>
    </section>
  );
}
