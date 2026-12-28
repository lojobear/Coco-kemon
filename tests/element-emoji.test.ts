import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ARCADE_SPRITE_ENGINE_VERSION, registerEmojiRoute } from '../server/emoji';
import { setPersistentCacheBinding } from '../server/cacheBinding';
import { emojiKey, renderEmojiDrawing } from '../src/lib/emojiGeometry';
import { generateGeminiImage } from '../server/gemini';

const drawing = { paths: [{ d: 'M12 12L116 12L64 116Z', fill: '#ff9900' }, { d: 'M30 20L90 20L64 70Z', fill: '#ffee99' }] };
const fakeImage = { data: 'A'.repeat(256), mimeType: 'image/png', model: 'test-image-model' };

test('emoji identity normalizes whitespace, case and Unicode', () => {
  assert.equal(emojiKey('  Moon   Rock '), emojiKey('moon rock'));
  assert.equal(emojiKey('Ｆｉｒｅ'), 'fire');
  assert.notEqual(emojiKey('Moon'), emojiKey('Moon Rock'));
});

test('legacy drawing grammar stays safe for existing procedural/vector callers', () => {
  const rendered = renderEmojiDrawing({
    paths: [
      { d: 'M16 70L16 34L40 14L64 14L90 14L112 36L112 70L64 116L16 108Z', fill: '#ff9900' },
      { d: 'M30 42L52 22L76 30L100 54L58 48L30 66Z', fill: '#fff2bd', opacity: 0.72 },
    ],
  });
  assert.match(rendered, /viewBox="0 0 128 128"/);
  assert.match(rendered, /shape-rendering="crispEdges"/);
  assert.match(rendered, /opacity="0.72"/);

  for (const bad of [
    { paths: [] }, { paths: Array(81).fill(drawing.paths[0]) },
    { paths: [drawing.paths[0], { d: 'M0 0" onload="alert(1)Z', fill: '#ffffff' }] },
    { paths: [drawing.paths[0], { d: 'M0 0L5 5Z', fill: 'url(https://evil.test)' }] },
    { paths: [drawing.paths[0], { d: 'M0 0L140 5Z', fill: '#ffffff' }] },
    { paths: [drawing.paths[0], { d: 'M0 0L5 5Z', fill: '#ffffff', opacity: 2 }] },
  ]) assert.throws(() => renderEmojiDrawing(bad));
});

test('native image helper extracts non-thinking image output', async () => {
  const fakeClient: any = {
    models: {
      generateContent: async () => ({
        candidates: [{
          content: {
            parts: [
              { thought: true, inlineData: { data: 'THOUGHT', mimeType: 'image/png' } },
              { inlineData: { data: fakeImage.data, mimeType: fakeImage.mimeType } },
            ],
          },
        }],
      }),
    },
  };
  const result = await generateGeminiImage('pixel sword', fakeClient);
  assert.equal(result.data, fakeImage.data);
  assert.equal(result.mimeType, 'image/png');
  assert.ok(result.model.includes('gemini-'));
});

test('endpoint generates once for simultaneous and repeated canonical names', async () => {
  const app = express();
  app.use(express.json());
  let calls = 0;
  let lastPrompt = '';
  registerEmojiRoute(app, async prompt => {
    lastPrompt = prompt;
    assert.match(prompt, /ART STYLE ID: collectible|ART STYLE ID: monstermenu/);
    calls++;
    await new Promise(r => setTimeout(r, 20));
    return fakeImage;
  });
  const server = app.listen(0);
  await new Promise<void>(r => server.once('listening', r));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const post = (name: unknown, extra: Record<string, unknown> = {}) => fetch(base + '/api/element-emoji', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, ...extra }),
  });

  try {
    const replies = await Promise.all([post('Moon Rock'), post(' moon   rock ')]);
    assert.ok(replies.every(r => r.ok));
    const firstReply = await replies[0].json() as any;
    const secondReply = await replies[1].json() as any;
    assert.deepEqual(firstReply, secondReply);
    assert.equal(firstReply.engineVersion, 'v33-boop-collectible:collectible');
    assert.equal(firstReply.style, 'collectible');
    assert.equal(firstReply.provenance, 'gemini-native-image-pixel-art');
    assert.equal(firstReply.mimeType, 'image/png');
    assert.equal(firstReply.imageBase64, fakeImage.data);
    assert.equal((await post('MOON ROCK')).status, 200);
    assert.equal(calls, 1);

    const refreshed = await post('Moon Rock', { regenerate: true, variation: 'reroll-a' });
    assert.equal(refreshed.status, 200);
    assert.equal((await refreshed.json()).style, 'collectible');
    assert.equal(calls, 2);
    const repeated = await post('Moon Rock', { regenerate: true, variation: 'reroll-a' });
    assert.equal(repeated.status, 200);
    assert.equal(calls, 2, 'Retrying the same reroll token must not spend again');
    assert.equal((await post('Moon Rock', { regenerate: true, variation: 'reroll-b' })).status, 200);
    assert.equal(calls, 3, 'A new reroll still generates fresh art');
    const menu = await post('Moon Rock', { regenerate: true, variation: 'reroll-b', style: 'monstermenu' });
    assert.equal(menu.status, 200);
    assert.equal((await menu.json()).style, 'monstermenu');
    assert.match(lastPrompt, /readable handheld roster pixel icon/);
    assert.equal(calls, 4, 'A different style uses a separate preview cache entry');
    assert.equal((await post('Moon Rock', { style: 'monstermenu' })).status, 400);
    assert.equal((await (await post('Moon Rock')).json()).style, 'collectible');
    assert.equal((await post('')).status, 400);
    assert.equal((await post({ bad: true })).status, 400);
    assert.equal(calls, 4);

    const existingKey = `element-sprite-v9:${ARCADE_SPRITE_ENGINE_VERSION}:wooden wagon`;
    setPersistentCacheBinding({
      get: async key => key === existingKey ? fakeImage : null,
      put: async () => assert.fail('reusing existing art must not write a new cache entry'),
    });
    const existing = await post('Wooden Wagon');
    assert.equal(existing.status, 200);
    const artwork = await existing.json();
    assert.equal(artwork.style, 'arcade');
    assert.equal(artwork.engineVersion, ARCADE_SPRITE_ENGINE_VERSION);
    assert.equal(artwork.imageBase64, fakeImage.data);
    assert.equal(calls, 4, 'cached Arcade artwork must not cause generation');
  } finally {
    setPersistentCacheBinding(undefined);
    server.closeAllConnections();
    await new Promise<void>(r => server.close(() => r()));
  }
});

test('generated sprites keep distinct smooth and Classic pipelines without changing saved artwork', async () => {
  const { readFileSync } = await import('node:fs');
  const code = readFileSync(new URL('../src/lib/elementEmoji.ts', import.meta.url), 'utf8');
  assert.match(code, /ctx.imageSmoothingQuality = 'high'/);
  assert.match(code, /size \* 0\.78 \/ Math\.max\(bounds\.width, bounds\.height\)/);
  assert.ok(code.indexOf("if (style === 'bdsp' && typeof") < code.indexOf('const logicalSize'));
  assert.match(code, /const logicalSize = style === 'classic' \? MINI_CANVAS_SIZE : spriteStyleSize\(style\)/);
  assert.match(code, /pixelContext\.imageSmoothingEnabled = false/);
  assert.match(code, /removeEdgeConnectedBackground\(sourcePixels.data, sourceSize, sourceSize\)/);
  assert.match(code, /tidyGeneratedSpritePixels\(sampled.data, logicalSize, logicalSize\)/);
  assert.match(code, /composeMiniSpritePixels\(sampled.data, logicalSize, logicalSize\)/);
  assert.match(code, /Old saved art and uploaded sprites|saved\/uploads keep their exact bytes/i);
});

test('client deduplicates, persists normalized high-resolution art, and supports rerolls', async () => {
  const records = new Map<string, string>();
  const oldIndexedDB = globalThis.indexedDB;
  const oldFetch = globalThis.fetch;
  const oldImage = globalThis.Image;
  const oldDocument = globalThis.document;

  Object.defineProperty(globalThis, 'Image', {
    configurable: true,
    value: class {
      src = '';
      async decode() {}
    },
  });

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage() {},
          clearRect() {},
          imageSmoothingEnabled: true,
        }),
        toDataURL: () => 'data:image/png;base64,dGVzdA==',
      }),
    },
  });

  let calls = 0;
  const fakeDb = {
    transaction(_name: string, _mode?: string) {
      const tx: any = {
        objectStore: () => ({
          get(key: string) {
            const req: any = {};
            queueMicrotask(() => {
              req.result = records.get(key);
              req.onsuccess();
            });
            return req;
          },
          put(value: string, key: string) {
            records.set(key, value);
            queueMicrotask(() => tx.oncomplete());
          },
        }),
      };
      return tx;
    },
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: {
      open() {
        const req: any = {};
        queueMicrotask(() => {
          req.result = fakeDb;
          req.onsuccess();
        });
        return req;
      },
    },
  });

  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({
      imageBase64: fakeImage.data,
      mimeType: fakeImage.mimeType,
      engineVersion: 'v29-classic-menu:classic',
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const first = await import('../src/lib/elementEmoji.ts' + '?native-first');
    // Rendering ungenerated inventory entries is free: no request to image AI.
    assert.equal(await first.getElementEmoji('Not Yet Discovered', false, '', false), '');
    assert.equal(calls, 0);
    const [a, b] = await Promise.all([
      first.getElementEmoji('Moon Rock'),
      first.getElementEmoji(' MOON  ROCK '),
    ]);
    assert.equal(a, b);
    assert.equal(calls, 1);
    assert.equal(records.size, 1);

    const reloaded = await import('../src/lib/elementEmoji.ts' + '?native-reloaded');
    assert.equal(await reloaded.getElementEmoji('moon rock'), a);
    assert.equal(calls, 1);

    await reloaded.upgradeElementEmoji('moon rock', 'upgrade-a');
    assert.equal(calls, 2);
    await reloaded.upgradeElementEmoji('moon rock', 'reroll-b');
    assert.equal(calls, 3);

    // A transient quota failure must not poison the job map forever.
    let failOnce = true;
    globalThis.fetch = async () => {
      calls++;
      if (failOnce) {
        failOnce = false;
        return new Response(JSON.stringify({ error: 'Sprite quota reached' }), {
          status: 503, headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ imageBase64: fakeImage.data, mimeType: fakeImage.mimeType }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    };
    await assert.rejects(first.getElementEmoji('Retry Moon'), /Sprite quota reached/);
    assert.equal(await first.getElementEmoji('Retry Moon'), a);
    assert.equal(calls, 5, 'a failed sprite request should be retried successfully');

    // A stalled AI request cannot block local cached-art lookups in the
    // collection. They must be independent of the image-generation queue.
    records.set('pixelimage-v9-2p5d:cached sprite', a);
    let releaseSlow!: () => void;
    const slowGate = new Promise<void>(resolve => { releaseSlow = resolve; });
    globalThis.fetch = async () => {
      await slowGate;
      return new Response(JSON.stringify({ imageBase64: fakeImage.data, mimeType: fakeImage.mimeType }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    };
    const slow = first.getElementEmoji('Slow Generation');
    try {
      const restored = await Promise.race([
        first.getElementEmoji('Cached Sprite', false, '', false),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Cached sprite blocked behind image generation')), 250)),
      ]);
      assert.equal(restored, a);
    } finally {
      releaseSlow();
      await slow;
    }
  } finally {
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: oldIndexedDB });
    globalThis.fetch = oldFetch;
    Object.defineProperty(globalThis, 'Image', { configurable: true, value: oldImage });
    Object.defineProperty(globalThis, 'document', { configurable: true, value: oldDocument });
  }
});
