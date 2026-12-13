import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseArtworkTasks, ARTWORK_QUEUE_KEY, ARTWORK_RATE_WINDOW_MS, ARTWORK_RATE_MAX_ATTEMPTS, artworkRateLimitDelay } from '../src/lib/artworkQueue';
import { beginBoardHistory,recordBoardHistory,undoBoard,redoBoard,clampBoardZoom } from '../src/lib/boardHistory';

test('missing artwork stays visible after reload without rescheduling any jobs',()=>{
  const raw=[
    {name:'Glacier Quill',shiny:false,attempts:1,nextAttemptAt:200,lastError:'offline'},
    {name:'glacier quill',shiny:false,attempts:99,nextAttemptAt:0},
    {name:'Glacier Quill',shiny:true,attempts:0,nextAttemptAt:0},
    {name:'',shiny:false},{name:'x'.repeat(200),shiny:false},
  ];
  const tasks=parseArtworkTasks(raw);
  assert.equal(tasks.length,2);
  assert.equal(tasks[0].name,'Glacier Quill');
  assert.equal(tasks[1].shiny,true);
  assert.equal(tasks[0].scheduled,undefined);
  assert.equal(ARTWORK_QUEUE_KEY,'boop-artwork-pending-v1');
});

test('undo and redo only rewind board snapshots',()=>{
  const initial=[{id:'a',x:1}];
  let h=beginBoardHistory(initial);
  h=recordBoardHistory(h,[...initial,{id:'b',x:2}]);
  h=recordBoardHistory(h,[{id:'a',x:22}]);
  assert.equal(h.past.length,2);
  h=undoBoard(h);
  assert.equal(h.present.length,2);
  assert.equal(h.future.length,1);
  h=redoBoard(h);
  assert.equal(h.present[0].x,22);
  h=undoBoard(h);
  h=recordBoardHistory(h,[{id:'a',x:30}]);
  assert.equal(h.future.length,0);
  assert.equal(clampBoardZoom(.2),.6);
  assert.equal(clampBoardZoom(1.9),1.5);
  assert.equal(clampBoardZoom(1.13),1.13);
});

test('craft board uses artwork queue, zoom-safe pointer geometry and accessible controls',()=>{
  const src=readFileSync(new URL('../src/components/InfiniteCraftView.tsx',import.meta.url),'utf8');
  assert.match(src,/enqueueArtwork\(cleanName, false\)/);
  assert.match(src,/enqueueArtwork\(cleanName, true\)/);
  const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(app,/startArtworkQueue\(\)/);
  assert.doesNotMatch(src,/startArtworkQueue\(\)/);
  assert.match(src,/Undo last board action/);
  assert.match(src,/Redo board action/);
  assert.match(src,/Zoom in/);
  assert.match(src,/Zoom out/);
  assert.doesNotMatch(src,/boop-artwork-queue|Drawing artwork|artStatus\.pending/);
  assert.match(src,/zoom:boardZoom/);
  assert.match(src,/drag\.currentX - drag\.startX\) \/ zoomRef\.current/);
  assert.doesNotMatch(src,/AI artwork pending: \{spriteIssue\.name\}/);
});

test('new artwork requests retain the rolling rate limit', () => {
  const now = 1_000_000;
  assert.equal(ARTWORK_RATE_WINDOW_MS, 5 * 60_000);
  assert.equal(ARTWORK_RATE_MAX_ATTEMPTS, 6);
  assert.equal(artworkRateLimitDelay(5, now, now + 1000), 0);
  assert.equal(artworkRateLimitDelay(6, now, now + 1000), ARTWORK_RATE_WINDOW_MS - 1000);
  assert.equal(artworkRateLimitDelay(6, now, now + ARTWORK_RATE_WINDOW_MS), 0);
  const queue = readFileSync(new URL('../src/lib/artworkQueue.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(queue, /MAX_SESSION_ATTEMPTS/);
  assert.match(queue, /list\.unshift\(entry\)/);
  assert.match(queue, /const delay = rateLimitDelay\(\)/);
});

test('Sprite Lab can repair previously missed discoveries and rare bonus crafts get artwork', () => {
  const lab=readFileSync(new URL('../src/components/SpriteLabModal.tsx',import.meta.url),'utf8');
  const missing = readFileSync(new URL('../src/components/MissingSpritesList.tsx', import.meta.url), 'utf8');
  assert.match(lab, /<MissingSpritesList elements={inventoryElements}/);
  assert.match(missing, /Queue up to 5 missing/);
  assert.match(missing, /status.state === 'retry' \? 'Retry' : 'Queue'/);
  const craft=readFileSync(new URL('../src/components/InfiniteCraftView.tsx',import.meta.url),'utf8');
  assert.match(craft,/enqueueArtwork\(recorded\.bonus\.name, false\)/);
});

test('failed sprite requests stay idle until explicitly retried', async t => {
  const { artworkQueueEntries, artworkQueueStatus, enqueueArtwork, retryArtwork } = await import('../src/lib/artworkQueue');
  const saved = new Map([[ARTWORK_QUEUE_KEY, JSON.stringify([{ name: 'Old Item', shiny: false, attempts: 3 }])]]);
  const events = new EventTarget();
  const requests: string[] = [];
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key: string) => saved.get(key), setItem: (key: string, value: string) => saved.set(key, value) },
  });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: events });
  t.after(() => {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  t.mock.method(globalThis, 'fetch', async (_url: unknown, options: RequestInit) => {
    const { name } = JSON.parse(String(options.body));
    requests.push(name);
    if (name === 'Blocked Item') {
      return Response.json({ error: 'The image provider blocked this sprite.' }, { status: 422 });
    }
    if (name === 'Rate Limited Item') {
      return Response.json({ error: 'Too many requests. Please wait a moment and try again.' }, { status: 429 });
    }
    return Response.json({ error: 'Temporary render failure' }, { status: 502 });
  });
  const attempt = (act: () => void) => new Promise<void>(resolve => {
    const done = () => {
      if (artworkQueueStatus().running) return;
      events.removeEventListener('boop-artwork-queue-updated', done);
      resolve();
    };
    events.addEventListener('boop-artwork-queue-updated', done);
    act();
  });

  assert.equal(artworkQueueEntries()[0].scheduled, false);
  await attempt(() => enqueueArtwork('Fresh Item'));
  assert.deepEqual(requests, ['Fresh Item']);
  assert.equal(artworkQueueEntries()[0].scheduled, false);

  enqueueArtwork('Fresh Item');
  events.dispatchEvent(new Event('online'));
  events.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(requests, ['Fresh Item']);

  await attempt(() => retryArtwork('Fresh Item'));
  assert.deepEqual(requests, ['Fresh Item', 'Fresh Item']);

  await attempt(() => {
    enqueueArtwork('Blocked Item');
    enqueueArtwork('Next Item');
  });
  assert.deepEqual(requests.slice(2), ['Blocked Item', 'Next Item']);
  const blocked = artworkQueueEntries().find(item => item.name === 'Blocked Item');
  assert.equal(blocked?.lastError, 'The image provider blocked this sprite.');
  assert.equal(blocked?.scheduled, false);

  await attempt(() => {
    enqueueArtwork('Rate Limited Item');
    enqueueArtwork('Deferred Item');
  });
  assert.deepEqual(requests.slice(4), ['Rate Limited Item']);
  assert.equal(artworkQueueEntries().find(item => item.name === 'Deferred Item')?.scheduled, false);
});

test('an in-flight request is visible, but cache-only checks never wait for it', { timeout: 3000 }, async t => {
  const { activeSpriteRequestKeys, getElementEmoji } = await import('../src/lib/elementEmoji');
  const { spriteVariantKey } = await import('../src/lib/spriteVariant');
  let started!: () => void;
  let finish!: (response: Response) => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const reply = new Promise<Response>(resolve => { finish = resolve; });
  t.mock.method(globalThis, 'fetch', () => { started(); return reply; });
  const name = 'Pending Test Kite';
  const art = getElementEmoji(name);
  const failed = assert.rejects(art, /try again/i);
  try {
    await entered;
    assert.deepEqual(activeSpriteRequestKeys(), [spriteVariantKey(name)]);
    // This Node test has no IndexedDB; the separate cache-only lookup must
    // settle on its own, not become a second observer of the pending request.
    assert.equal(await getElementEmoji(name, false, '', false).catch(() => ''), '');
  } finally {
    finish(Response.json({ error: 'Please try again.' }, { status: 502 }));
  }
  await failed;
  assert.deepEqual(activeSpriteRequestKeys(), []);
});
