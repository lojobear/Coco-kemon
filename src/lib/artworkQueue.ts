import { getElementEmoji, retryElementEmoji } from './elementEmoji';
import { JsonRequestError } from './api';
import { DEFAULT_SPRITE_ART_STYLE } from './spriteArtStyles';
import type { InfiniteElement } from './infiniteCraftData';

/**
 * Best-effort artwork queue for new discoveries. No credits are spent on album
 * previews; discoveries are saved independently of image generation.
 * Only new discoveries and explicit repair actions authorize generation.
 */
export const ARTWORK_QUEUE_KEY = 'boop-artwork-pending-v1';
export const ARTWORK_QUEUE_EVENT = 'boop-artwork-queue-updated';
export interface ArtworkTask {
  name: string;
  shiny: boolean;
  scheduled?: boolean;
  active?: boolean;
  lastError?: string;
}
let tasks: ArtworkTask[] | null = null;
let active: ArtworkTask | undefined;
// Persist the missing-art list, but only keep generation authorization in this tab.
const scheduled = new Map<ArtworkTask, boolean>();
let timer: ReturnType<typeof setTimeout> | undefined;
export const ARTWORK_RATE_WINDOW_MS = 5 * 60_000;
export const ARTWORK_RATE_MAX_ATTEMPTS = 6;
let attemptsThisWindow = 0;
let windowStartedAt = Date.now();

export function artworkRateLimitDelay(attempts: number, windowStart: number, now: number): number {
  return attempts >= ARTWORK_RATE_MAX_ATTEMPTS
    ? Math.max(0, windowStart + ARTWORK_RATE_WINDOW_MS - now) : 0;
}
function rateLimitDelay(now = Date.now()): number {
  if (now - windowStartedAt >= ARTWORK_RATE_WINDOW_MS) {
    windowStartedAt = now;
    attemptsThisWindow = 0;
  }
  return artworkRateLimitDelay(attemptsThisWindow, windowStartedAt, now);
}

export function parseArtworkTasks(raw: unknown): ArtworkTask[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: ArtworkTask[] = [];
  for (const entry of raw.slice(0, 500)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<ArtworkTask>;
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 160) continue;
    const shiny = item.shiny === true;
    const name = item.name.trim();
    const key = `${shiny ? 'shiny:' : ''}${name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push({ name, shiny,
      lastError: typeof item.lastError === 'string' ? item.lastError.slice(0, 200) : undefined });
  }
  return valid.slice(0, 400);
}

function readTasks() {
  if (tasks) return tasks;
  try { tasks = parseArtworkTasks(JSON.parse(localStorage.getItem(ARTWORK_QUEUE_KEY) || '[]')); }
  catch { tasks = []; }
  return tasks;
}
function broadcast() {
  try {
    localStorage.setItem(ARTWORK_QUEUE_KEY, JSON.stringify(readTasks().slice(0, 400)));
  } catch { /* Browsing remains playable even if local storage is full. */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ARTWORK_QUEUE_EVENT));
}
/** Read-only view for the Missing Sprites screen. Never silently queue art while browsing. */
export function artworkQueueEntries(): ArtworkTask[] {
  return readTasks().map(entry => ({ ...entry, scheduled: active === entry || scheduled.has(entry), active: active === entry }));
}

export function artworkQueueStatus() {
  const delay = !active && scheduled.size
    ? artworkRateLimitDelay(attemptsThisWindow, windowStartedAt, Date.now()) : 0;
  return { running: Boolean(active || scheduled.size), cooldown: delay > 0 };
}

function requestArtwork(name: string, shiny: boolean, manual: boolean) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 160) return;
  const list = readTasks();
  const existing = list.find(task => task.shiny === shiny && task.name.toLowerCase() === trimmed.toLowerCase());
  if (existing && (!manual || active === existing || scheduled.has(existing))) return;
  const entry = existing ?? { name: trimmed, shiny };
  if (!existing) list.unshift(entry);
  entry.lastError = undefined;
  scheduled.set(entry, manual);
  broadcast();
  void pumpArtworkQueue();
}

export function enqueueArtwork(name: string, shiny = false): void {
  requestArtwork(name, shiny, false);
}

export function retryArtwork(name: string, shiny = false): void {
  requestArtwork(name, shiny, true);
}

export function clearFinishedArtwork(name: string, shiny = false): void {
  const entry = readTasks().find(task => task.shiny === shiny && task.name.toLowerCase() === name.trim().toLowerCase());
  if (!entry) return;
  scheduled.delete(entry);
  tasks = readTasks().filter(task => task !== entry);
  broadcast();
}

/**
 * Manually repair historical discoveries after provider downtime.
 * Reads caches/profile artwork FIRST with generateIfMissing=false, so the scan
 * consumes zero AI credits. Queue at most five missing items per tap.
 */
export async function queueMissingArtwork(elements: readonly InfiniteElement[], maxNew = 5) {
  const wanted = Math.min(5,Math.max(1,Math.floor(maxNew)));
  let checked = 0;
  let queued = 0;
  for (const element of elements) {
    if (checked >= 140 || queued >= wanted) break;
    if (!element?.name?.trim()) continue;
    const variants = [...(element.customSpriteUrl ? [] : [false]), ...(element.unlockedShiny || element.isShiny ? [true] : [])];
    for (const shiny of variants) {
      if (checked >= 140 || queued >= wanted) break;
      if (readTasks().some(t=>t.shiny===shiny && t.name.toLowerCase()===element.name.toLowerCase())) continue;
      checked++;
      try {
        // Cache/profile only. This NEVER asks a model to generate an image.
        const existing = await getElementEmoji(element.name,false,'',false,shiny);
        if (existing) continue;
      } catch {
        // Storage or account lookup errors are not proof artwork is missing.
        continue;
      }
      retryArtwork(element.name,shiny);
      queued++;
    }
  }
  return {checked,queued};
}

/**
 * Drain one authorization per entry. Failed and restored entries remain
 * visible for manual repair and the worker never sees a recovery task.
 */
async function pumpArtworkQueue(): Promise<void> {
  if (active || !scheduled.size || typeof window === 'undefined') return;
  const delay = rateLimitDelay();
  if (delay > 0) {
    if (!timer) {
      timer = setTimeout(() => {
        timer = undefined;
        void pumpArtworkQueue();
      }, delay);
      broadcast();
    }
    return;
  }
  const next = scheduled.entries().next();
  if (next.done) return;
  const [entry, manual] = next.value;
  scheduled.delete(entry);
  active = entry;
  attemptsThisWindow++;
  broadcast();
  try {
    const art = manual ? await retryElementEmoji(entry.name, entry.shiny)
      : await getElementEmoji(entry.name, false, '', true, entry.shiny, DEFAULT_SPRITE_ART_STYLE, false, true);
    if (!art) throw new Error('No sprite was generated.');
    clearFinishedArtwork(entry.name, entry.shiny);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Artwork is unavailable.';
    entry.lastError = message.slice(0, 200);
    // A provider-wide error also stops unstarted jobs. Their discoveries are
    // saved and remain available from Missing sprites.
    if (error instanceof JsonRequestError && [401, 403, 429, 503].includes(error.status)) {
      scheduled.clear();
    }
  } finally {
    active = undefined;
    broadcast();
    void pumpArtworkQueue();
  }
}
