import { arcadeOriginal } from './arcadeOriginals';
import { repairSpriteMask } from './spriteMask';
import { DEFAULT_SPRITE_ART_STYLE, isPixelSpriteStyle, isSpriteArtStyle, spriteStyleSize, type SpriteArtStyle } from './spriteArtStyles';
import { spriteAssets, trackSpriteSync } from './spriteAssets';
import { emojiKey } from './emojiGeometry';
import { spriteVariantKey, spriteProfileKey } from './spriteVariant';
import { requestJson } from './api';
import { chooseSpriteCandidate, refineGeneratedSprite, scoreSprite, SPRITE_BEST_OF } from './spriteRefine';
import { removeEdgeConnectedBackground, tidyGeneratedSpritePixels, removeMagentaMask, assertTransparentSprite } from './spritePixelCleanup';
import { finishArcadePixels, composeFurniStylePixels, composeMonsterMenuPixels, composeOutlinedPixelSprite, composePartyMenuPixels, composeMiniSpritePixels, composeStarterStylePixels, MINI_CANVAS_SIZE, alphaBounds } from './miniSpriteStyle';

const ELEMENT_SPRITE_CACHE_PREFIX = 'pixelimage-v9-2p5d:';
const LEGACY_NATIVE_IMAGE_V8_CACHE_PREFIX = 'pixelimage-v8:';
const LEGACY_NATIVE_IMAGE_V7_CACHE_PREFIX = 'pixelimage-v7:';
const LEGACY_PIXEL_INVENTORY_CACHE_PREFIX = 'pixelinventory-v6:';
const LEGACY_HD_CACHE_PREFIX = 'collectionhd-v5:';
const LEGACY_3D_CACHE_PREFIX = 'emoji3d-v4:';
const LEGACY_RECOGNIZABLE_CACHE_PREFIX = 'pixel-v3-recognizable:';
const LEGACY_PIXEL_CACHE_PREFIX = 'pixel-v2:';

/** Notify mounted grid cells when a sprite becomes available from any cache source.
 * Without this, opening the detail preview can load a cached image while the
 * already-mounted thumbnail remains stuck on its earlier failed preview.
 * This never requests generation or consumes AI credits. */
function announceSpriteReady(key: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('quarkpop-sprite-ready'));
  window.dispatchEvent(new CustomEvent('oddkin-emoji-retry', { detail: key }));
}

// The URL is also retained by mounted <img> elements; an unbounded extra
// base64 cache quickly consumes tens of MB in Android WebView.
export const MAX_SPRITE_MEMORY_ENTRIES = 48;
const memory = new Map<string, string>();
function recallArtwork(key: string): string | undefined {
  const image = memory.get(key);
  if (image) { memory.delete(key); memory.set(key, image); }
  return image;
}
function rememberArtwork(key: string, image: string) {
  memory.delete(key);
  memory.set(key, image);
  while (memory.size > MAX_SPRITE_MEMORY_ENTRIES) memory.delete(memory.keys().next().value!);
}
const jobs = new Map<string, Promise<string>>();
const spriteRequests = new Set<string>();
export const SPRITE_REQUEST_EVENT = 'boop-sprite-request-updated';
export function activeSpriteRequestKeys(): string[] { return [...spriteRequests]; }

function setSpriteRequestActive(key: string, active: boolean): void {
  if (active) spriteRequests.add(key);
  else spriteRequests.delete(key);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SPRITE_REQUEST_EVENT));
}
let queue: Promise<unknown> = Promise.resolve();
let database: Promise<IDBDatabase> | undefined;

function db() {
  if (database) return database;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('oddkin-element-emoji', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('art')) request.result.createObjectStore('art');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Sprite storage is unavailable.'));
    request.onblocked = () => reject(new Error('Sprite storage is temporarily blocked.'));
  });
  database = opening;
  // A rejected open promise must never poison all future gallery loads.
  // For example, Android WebView storage can become available after a restart.
  void opening.catch(() => { if (database === opening) database = undefined; });
  return opening;
}

async function stored(key: string): Promise<string | undefined> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const r = database.transaction('art').objectStore('art').get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(new Error('Could not read saved sprite.'));
  });
}

async function save(key: string, data: string) {
  const database = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction('art', 'readwrite');
    tx.objectStore('art').put(data, key);
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(new Error('Could not save sprite. Free some browser storage.'));
  });
}

export async function normalizeGeneratedImage(imageBase64: string, mimeType: string, style: SpriteArtStyle = DEFAULT_SPRITE_ART_STYLE, onScore?: (score:number) => void): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(mimeType)) throw new Error('Invalid sprite image type.');
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(imageBase64) || imageBase64.length > 16_000_000) {
    throw new Error('Invalid sprite image data.');
  }

  const image = new Image();
  image.src = `data:${mimeType};base64,${imageBase64}`;
  await image.decode();

  // First key out the chroma background at FULL image resolution.
  // Previous processing keyed magenta only after 512px -> 128px resampling;
  // merged pink edge pixels looked like glitchy holes or pixel fringes.
  const sourceSize = style === 'bdsp' ? Math.min(1024, Math.max(image.naturalWidth || 512, image.naturalHeight || 512)) : 512;
  const source = document.createElement('canvas');
  source.width = source.height = sourceSize;
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw new Error('Could not process generated artwork.');
  sourceContext.imageSmoothingEnabled = style === 'bdsp';
  if (style === 'bdsp') sourceContext.imageSmoothingQuality = 'high';
  sourceContext.clearRect(0, 0, sourceSize, sourceSize);
  if (style === 'bdsp' && image.naturalWidth && image.naturalHeight) {
    const fit = sourceSize / Math.max(image.naturalWidth, image.naturalHeight);
    // Border sampling works only if the original background extends to the
    // canvas corners. Normalize the model output before keying and framing.
    source.width = Math.max(1, Math.round(image.naturalWidth * fit));
    source.height = Math.max(1, Math.round(image.naturalHeight * fit));
    sourceContext.imageSmoothingEnabled = true;
    sourceContext.imageSmoothingQuality = 'high';
  }
  sourceContext.drawImage(image, 0, 0, source.width, source.height);
  if (style === 'bdsp' && typeof sourceContext.getImageData === 'function' && typeof sourceContext.putImageData === 'function') {
    const w = source.width, h = source.height;
    const pixels = sourceContext.getImageData(0, 0, w, h);
    // A genuinely transparent image may contain intentional pinks and soft alpha.
    const cornerAlpha = [3, (w - 1) * 4 + 3, w * (h - 1) * 4 + 3, w * h * 4 - 1];
    if (!cornerAlpha.every(i => pixels.data[i] < 24)) {
      removeMagentaMask(pixels.data, w, h);
      removeEdgeConnectedBackground(pixels.data, w, h);
    }
    assertTransparentSprite(pixels.data, w, h);
    const bounds = alphaBounds(pixels.data, w, h);
    if (!bounds) throw new Error('The image has no usable sprite silhouette.');
    sourceContext.putImageData(pixels, 0, 0);
    const framed = document.createElement('canvas');
    const size = framed.width = framed.height = spriteStyleSize(style);
    const ctx = framed.getContext('2d');
    if (!ctx) throw new Error('Could not frame generated artwork.');
    const scale = size * 0.78 / Math.max(bounds.width, bounds.height);
    const fw = bounds.width * scale, fh = bounds.height * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, bounds.left, bounds.top, bounds.width, bounds.height, (size-fw)/2, (size-fh)/2, fw, fh);
    return framed.toDataURL('image/png');
  }
  if (style === 'bdsp') return source.toDataURL('image/png');
  const sourcePixels = typeof sourceContext.getImageData === 'function' && typeof sourceContext.putImageData === 'function'
    ? sourceContext.getImageData(0, 0, sourceSize, sourceSize)
    : undefined;
  if (sourcePixels) {
    if (style !== 'party') removeMagentaMask(sourcePixels.data, sourceSize, sourceSize);
    removeEdgeConnectedBackground(sourcePixels.data, sourceSize, sourceSize);
    if (style !== 'party') removeMagentaMask(sourcePixels.data, sourceSize, sourceSize);
    assertTransparentSprite(sourcePixels.data, sourceSize, sourceSize);
    sourceContext.putImageData(sourcePixels, 0, 0);
  }

  // Match the original 2.5D sprite pipeline: an implied pixel grid in the
  // artwork, followed by a full-resolution cutout without forced resampling.
  if (style === 'original' || !isPixelSpriteStyle(style)) return source.toDataURL('image/png');
  // Process ONLY freshly generated art; saved/uploads keep their exact bytes.
  // Preserve pixel steps and use alpha-masked nearest-neighbour framing.
  const logicalSize = style === 'classic' ? MINI_CANVAS_SIZE : spriteStyleSize(style);
  const pixels = document.createElement('canvas');
  pixels.width = pixels.height = logicalSize;
  const pixelContext = pixels.getContext('2d');
  if (!pixelContext) throw new Error('Could not process generated pixel art.');
  pixelContext.imageSmoothingEnabled = false;
  pixelContext.clearRect(0, 0, logicalSize, logicalSize);
  if (style === 'arcade' && sourcePixels) {
    // Filter the keyed artwork once before snapping alpha to the final pixel grid.
    // Preserve glints and thin parts while leaving room for the ink contour.
    const bounds = alphaBounds(sourcePixels.data, sourceSize, sourceSize);
    if (!bounds) throw new Error('The image has no usable sprite silhouette.');
    const fit = Math.round(logicalSize * 0.92) / Math.max(bounds.width, bounds.height);
    const w = Math.max(1, Math.round(bounds.width * fit));
    const h = Math.max(1, Math.round(bounds.height * fit));
    pixelContext.imageSmoothingEnabled = true;
    pixelContext.imageSmoothingQuality = 'high';
    pixelContext.drawImage(source, bounds.left, bounds.top, bounds.width, bounds.height,
      Math.round((logicalSize - w) / 2), Math.round((logicalSize - h) / 2), w, h);
  } else {
    pixelContext.drawImage(source, 0, 0, logicalSize, logicalSize);
  }
  // Every modern Android WebView supports pixel access. The canvas capability
  // guard is a graceful fallback for test shims and older embedded browsers.
  if (typeof pixelContext.getImageData !== 'function' || typeof pixelContext.putImageData !== 'function'
      || typeof ImageData === 'undefined') return pixels.toDataURL('image/png');
  if ((style === 'collectible' || style === 'overworld' || style === 'party') && sourcePixels) {
    const composed = style === 'party' ? composePartyMenuPixels(sourcePixels.data, sourceSize, sourceSize)
      : composeOutlinedPixelSprite(sourcePixels.data, sourceSize, sourceSize, style);
    assertTransparentSprite(composed, logicalSize, logicalSize);
    pixelContext.putImageData(new ImageData(composed, logicalSize, logicalSize), 0, 0);
    return pixels.toDataURL('image/png');
  }
  if ((style === 'furni' || style === 'monstermenu') && sourcePixels) {
    // Fit the keyed source directly to the final canvas so small parts survive one resample.
    // Clean specks at the output scale, where the cleanup thresholds are defined.
    const compose = style === 'monstermenu' ? composeMonsterMenuPixels : composeFurniStylePixels;
    const composed = compose(sourcePixels.data, sourceSize, sourceSize);
    removeMagentaMask(composed, logicalSize, logicalSize);
    tidyGeneratedSpritePixels(composed, logicalSize, logicalSize);
    removeMagentaMask(composed, logicalSize, logicalSize);
    assertTransparentSprite(composed, logicalSize, logicalSize);
    pixelContext.putImageData(new ImageData(composed, logicalSize, logicalSize), 0, 0);
    return pixels.toDataURL('image/png');
  }
  const sampled = pixelContext.getImageData(0, 0, logicalSize, logicalSize);
  removeMagentaMask(sampled.data, logicalSize, logicalSize);
  if (style === 'arcade') {
    for (let i = 3; i < sampled.data.length; i += 4) {
      sampled.data[i] = sampled.data[i] >= 90 ? 255 : 0;
    }
  }
  tidyGeneratedSpritePixels(sampled.data, logicalSize, logicalSize);
  removeMagentaMask(sampled.data, logicalSize, logicalSize);
  if (style === 'arcade') finishArcadePixels(sampled.data, logicalSize);
  assertTransparentSprite(sampled.data, logicalSize, logicalSize);
  if (style !== 'classic' && style !== 'boop') {
    pixelContext.putImageData(sampled, 0, 0);
    const encoded = pixels.toDataURL('image/png');
    if (style !== 'arcade' || encoded.length <= 100000) return encoded;
    // Noisy model results can exceed the inline limit on signed-out devices.
    // A 128px RGBA PNG fits even with incompressible pixels.
    const compact = document.createElement('canvas');
    compact.width = compact.height = 128;
    const ctx = compact.getContext('2d');
    if (!ctx) throw new Error('Could not prepare artwork for storage.');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixels, 0, 0, compact.width, compact.height);
    return compact.toDataURL('image/png');
  }
  const composed = style === 'boop'
    ? composeStarterStylePixels(sampled.data, logicalSize, logicalSize)
    : composeMiniSpritePixels(sampled.data, logicalSize, logicalSize);
  removeMagentaMask(composed, logicalSize, logicalSize);
  assertTransparentSprite(composed, logicalSize, logicalSize);
  if (style === 'classic' && onScore) onScore(scoreSprite(composed, logicalSize, logicalSize).score);
  if (style === 'classic') refineGeneratedSprite(composed, logicalSize, logicalSize);
  pixelContext.putImageData(new ImageData(composed, logicalSize, logicalSize), 0, 0);
  return pixels.toDataURL('image/png');
}

/** Return locally cached native artwork without generating or spending AI quota. */
export async function getCachedElementSprite(name: string, shiny = false): Promise<string | undefined> {
  const key = spriteVariantKey(name, shiny);
  const inMemory = recallArtwork(key);
  if (inMemory) return inMemory;
  try {
    return await stored(ELEMENT_SPRITE_CACHE_PREFIX + key);
  } catch {
    return undefined;
  }
}

/** Restore a downloaded profile image to the local cache for other collection views. */
export async function storeProfileElementSprite(name: string, data: string, shiny = false): Promise<void> {
  const key = spriteVariantKey(name, shiny);
  rememberArtwork(key, data);
  // Profile downloads remain usable even when browser storage is full.
  try { await save(ELEMENT_SPRITE_CACHE_PREFIX + key, data); }
  catch (error) { console.warn('Artwork available in memory but local storage could not persist it:', error); }
  announceSpriteReady(key);
}

export function getElementEmoji(name: string, upgrade = false, variation = '', generateIfMissing = true, isShiny = false, style: SpriteArtStyle = DEFAULT_SPRITE_ART_STYLE, previewOnly = false, freshDiscovery = false): Promise<string> {
  const key = spriteVariantKey(name, isShiny);
  // Collection previews may read cached/local/profile art but cannot trigger AI.
  const jobKey = upgrade ? `${key}:upgrade:${style}:${previewOnly ? 'preview:' : ''}${variation || 'fresh'}` : generateIfMissing ? key : `${key}:cache-only`;

  const inMemory = upgrade ? undefined : recallArtwork(key);
  if (inMemory) return Promise.resolve(inMemory);
  if (jobs.has(jobKey)) return jobs.get(jobKey)!;

  const work = async () => {
    // Local storage trouble is not proof that an existing sprite is missing.
    // Cache-only recovery scans must never spend AI credits on that basis.
    let localStorageError: unknown;
    const readLocal = async (cacheKey: string): Promise<string | undefined> => {
      if (localStorageError) return undefined;
      try { return await stored(cacheKey); }
      catch (error) { localStorageError = error; return undefined; }
    };
    // New discoveries use native image generation. Older cached art remains valid until the
    // player explicitly upgrades/rerolls it, preventing surprise regeneration costs.
    const cached = upgrade
      ? undefined
      : (await readLocal(ELEMENT_SPRITE_CACHE_PREFIX + key))
        // Old sprite versions contain normal artwork only. Never resolve those
        // as shiny art: it would make normal and shiny visually identical.
        || (isShiny ? undefined : await readLocal(LEGACY_NATIVE_IMAGE_V8_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_NATIVE_IMAGE_V7_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_PIXEL_INVENTORY_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_HD_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_3D_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_RECOGNIZABLE_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(LEGACY_PIXEL_CACHE_PREFIX + key))
        || (isShiny ? undefined : await readLocal(key));

    if (cached) {
      // The caller(s) awaiting this cache read already receive the image.
      // Broadcasting per-item events on gallery mount caused quadratic
      // listener work and repeated profile-sync scheduling on Android.
      rememberArtwork(key, cached);
      return cached;
    }

    // Account sync can fail independently (expired session / offline). It must
    // not block access to the public image service or locally cached artwork.
    const userId = await spriteAssets?.currentUser().catch(() => undefined);
    if (!upgrade && userId) {
      try {
        const reference = await spriteAssets!.find(userId, spriteProfileKey(name, isShiny))
          || (!isShiny ? await spriteAssets!.findByName(userId, name) : undefined);
        if (reference) {
          const data = await spriteAssets!.resolve(reference);
          rememberArtwork(key, data);
          try { await save(ELEMENT_SPRITE_CACHE_PREFIX + key, data); }
          catch (error) { console.warn('Profile sprite loaded, local cache write deferred:', error); }
          // Existing callers share this promise; do not send a global event
          // for every cached image mounted in a large collection.
          return data;
        }
      } catch (error) {
        console.warn('Saved sprite unavailable, checking image generation:', error);
      }
    }

    // Named art is ready even for cache-only lookups. Saved art and explicit
    // rerolls retain priority, and shiny requests never reuse an ordinary asset.
    const original = !upgrade && !isShiny && style === 'arcade' && arcadeOriginal(name);
    if (original) return original;

    // Viewing a collection must not exhaust the daily Workers AI image allocation.
    // Only a new discovery or an explicit Sprite Lab action requests new artwork.
    if (!generateIfMissing) {
      if (localStorageError) throw localStorageError;
      return '';
    }

    // Best-of can spend additional capacity. Keep it off unless intentionally
    // enabled for a test build, and never use it for repairs, rerolls or shiny art.
    const tryMore = !upgrade && SPRITE_BEST_OF.extraCandidates > 0 && freshDiscovery && !isShiny
      && style === 'classic' && (import.meta as ImportMeta & { env?: Record<string, string> }).env?.VITE_BOOP_SPRITE_BEST_OF === '1';
    let firstError: unknown;
    const render = async (candidate?: { variation: string }) => {
      if (!upgrade) setSpriteRequestActive(key, true);
      const response = await requestJson<{
        imageBase64: string;
        mimeType: string;
        engineVersion?: string;
        style?: unknown;
      }>('/api/element-emoji', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, regenerate: upgrade || Boolean(candidate),
          variation: candidate?.variation ?? (upgrade ? variation : undefined), shiny: isShiny,
          ...(upgrade || candidate ? { style } : {}) }),
      }, 60000).finally(() => { if (!upgrade) setSpriteRequestActive(key, false); });
      try {
        if (typeof response.imageBase64 !== 'string' || typeof response.mimeType !== 'string') {
          throw new Error('Invalid sprite response.');
        }
        const generatedStyle = isSpriteArtStyle(response.style) ? response.style : style;
        let score: number = 100;
        const data = await normalizeGeneratedImage(response.imageBase64, response.mimeType, generatedStyle,
          tryMore ? value => { score = value; } : undefined);
        return { data, score };
      } catch (error) {
        // Only an unusable image from a successful request can try another
        // candidate. A server, budget or rate-limit error is not retried here.
        if (!tryMore || candidate) throw error;
        firstError = error;
        return { data: '', score: 0 };
      }
    };
    const best = await chooseSpriteCandidate(() => render(), tryMore
      ? attempt => render({ variation: `candidate-${attempt}` })
      : undefined);
    if (!best) throw firstError;
    const data = best;
    // Style edits are previews until the existing sprite edit pathway saves them.
    // Never overwrite the shared default cache or profile art before confirmation.
    if (upgrade && (previewOnly || style !== DEFAULT_SPRITE_ART_STYLE)) return data;
    rememberArtwork(key, data);
    // A successful paid or free image request must remain a success even if
    // IndexedDB quota/permissions prevent a persistent local write.
    try { await save(ELEMENT_SPRITE_CACHE_PREFIX + key, data); }
    catch (error) { console.warn('Generated artwork is available but not persisted locally:', error); }
    if (userId) void trackSpriteSync(() => spriteAssets!.put(userId, spriteProfileKey(name, isShiny), name, data)).catch(() => undefined);
    announceSpriteReady(key);
    return data;
  };

  // Cache-only artwork reads should NEVER queue behind expensive AI generation.
  // During an exhausted quota, one hung render could otherwise delay the entire
  // collection's cached sprites even though no new images are being requested.
  const job = !upgrade && !generateIfMissing
    ? work()
    : queue.then(() => typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request(`oddkin-emoji:${jobKey}`, work)
      : work());

  if (generateIfMissing || upgrade) queue = job.catch(() => undefined);
  jobs.set(jobKey, job);
  // Never permanently cache rejected or completed promises: the player can retry
  // after quota resets without refreshing the page.
  void job.then(
    () => { if (jobs.get(jobKey) === job) jobs.delete(jobKey); },
    () => { if (jobs.get(jobKey) === job) jobs.delete(jobKey); },
  );
  return job;
}

export function retryElementEmoji(name: string, shiny = false): Promise<string> {
  const key = spriteVariantKey(name, shiny);
  // An in-flight generation remains deduplicated; deleting its job could send
  // two expensive requests for the same name while the first is still running.
  if (jobs.has(key)) return jobs.get(key)!;
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('oddkin-emoji-retry', { detail: key }));
  // Let the Sprite Lab display the actual API error instead of claiming success.
  return getElementEmoji(name, false, '', true, shiny);
}

/** Explicit upgrade/reroll bypasses old art and asks the native image model for a fresh sprite. */
export async function upgradeElementEmoji(name: string, variation = '', style: SpriteArtStyle = DEFAULT_SPRITE_ART_STYLE) {
  if (style !== DEFAULT_SPRITE_ART_STYLE) return getElementEmoji(name, true, variation, true, false, style);
  const key = emojiKey(name);
  const pending = jobs.get(key);
  if (pending) await pending.catch(() => undefined);

  memory.delete(key);
  jobs.delete(key);
  for (const jobKey of [...jobs.keys()]) if (jobKey.startsWith(`${key}:upgrade:`)) jobs.delete(jobKey);

  const art = await getElementEmoji(name, true, variation, true, false, style);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('oddkin-emoji-retry', { detail: key }));
  return art;
}

/** Explicit, free repair of saved artwork. Keep original resolution and colours;
 * only commit after the player previews and applies the cleaned result. */
export async function cleanSavedSpriteMask(dataUrl:string):Promise<string> {
  const cleaned = await repairSpriteMask(dataUrl);
  if (!cleaned) throw new Error('No removable magenta background was found.');
  return cleaned;
}
