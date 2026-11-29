import { applyStudioPurchase, type StudioShopItemId } from './studioShop';
import { applyClawReward } from './clawRewards';
import { emptyPersonalRooms, validPersonalRooms, sanitizePersonalRooms, type PersonalRooms } from './personalRoom';
import { emptyOrderProgress, orderReputation } from './orderProgress';
import { applyOrderDelivery, applyBoardDecoration } from './boopOrders';
import type { Decoration } from './orderProgress';
import { initialSavedBoards, parseSavedBoards, type SavedBoards } from './savedBoards';
import { openLocalSaveDatabase, LocalSaveConflict, LOCAL_DATABASE_MARKER_VERSION, LOCAL_DATABASE_ENCODING, type LocalSaveDatabase } from './localSaveDatabase';
import { encodeCompressedLocalSave, decodeCompressedLocalSave, isCompressedLocalSave, COMPRESSED_LOCAL_VERSION, COMPRESSED_LOCAL_ENCODING } from './compressedLocalSave';
import { encodePackedLocalSave, decodePackedLocalSave, isPackedLocalSave, PACKED_LOCAL_VERSION } from './packedLocalSave';
import { emptyEconomy, validEconomy, applySale, type Economy } from './economy';
import { validCopyCounts } from './elementCopies';
import type { CollectorVariant } from './collectorData';
import { discoveryIdentity } from './unifiedCollection';
import { isSpriteReference } from './spriteReference';
import { isRarityTier } from './rarity';
import { validKitchenRecipe } from './kitchen/engine';
import { STARTER_ELEMENTS, type InfiniteElement } from './infiniteCraftData';
import { mergeFoundryIntoCraft } from './unifiedCollection';
import { sanitizeTrophyRoom, type TrophyRoom } from './collectorData';
import { loadBoardLayout, parseBoardLayout, saveBoardLayout, type SavedBoardTile } from './boardLayout';
import { ALL_PROCESSES, INITIAL_HABITATS } from './starterData';
import { record, text, strings, finite, color, validMaterial, validOddkin } from './validation';

export const SAVE_KEY = 'coco_kemon_save_v2';
/**
 * Save-version deployment guard.
 *
 * A build must never load, and especially never overwrite, a save written by
 * a newer build: an older build does not know the newer format, so writing
 * over it would silently destroy progress the newer build understands.
 * This guard only covers the version-2 localStorage envelope below. It
 * cannot stop a deployment that changes the format without bumping the
 * version, and it cannot protect cloud backups or saves imported from
 * elsewhere — those paths still validate structure, but version is the
 * only deployment guard. Do not claim a stronger guarantee than that.
 */
export const SAVE_FORMAT_VERSION = 3;
export const NEWER_SAVE_MESSAGE = 'This save was created by a newer version of Boop and cannot be opened by this build. Update the app instead of overwriting it.';
export class NewerSaveError extends Error {
  constructor() { super(NEWER_SAVE_MESSAGE); this.name = 'NewerSaveError'; }
}
export function assertSaveVersion(version: unknown): void {
  if (typeof version === 'number' && version > SAVE_FORMAT_VERSION) throw new NewerSaveError();
}
export const SAVE_IMPORTED_EVENT = 'coco-kemon-save-imported';
export const SAVE_CHANGED_EVENT = 'quarkpop-save-changed';
export const SAVE_STATUS_EVENT = 'coco-kemon-save-status';
/** Largest data-URL a sprite may have inside the save. Shared with Sprite Lab so it can shrink images to fit. */
export const MAX_SPRITE_CHARS = 100000;
const STALE_TAB_MESSAGE = 'Another tab or window updated your save, so this one stopped saving to avoid overwriting it. Export a backup if you made progress here, then reload.';
class StaleSaveError extends Error {}
// savedAt of the envelope this tab last read or wrote; used to detect writes from other tabs.
let lastSeenSavedAt: number | undefined;
function storedSavedAt(): number {
  const match = localStorage.getItem(SAVE_KEY)?.slice(0, 120).match(/"savedAt":(\d+)/);
  return match ? Number(match[1]) : 0;
}
const LEGACY_FOUNDRY = 'oddkin_foundry_save_v1';
const LEGACY_CRAFT = 'neal_infinite_craft_elements_v1';
let craftMemory: InfiniteElement[] | undefined;

// Crafting can update a large save with hundreds of embedded PNG sprites.
// Keep the newest result available synchronously to Foundry/Collection, but
// serialize the entire save only once the browser is idle. Page suspension
// flushes outstanding writes so moving Boop to the background is safe.
type QueuedCraftWrite = {
  elements: InfiniteElement[];
  normalize: (items: InfiniteElement[]) => InfiniteElement[];
};
let queuedCraftWrite: QueuedCraftWrite | null = null;
let craftWriteTimer: ReturnType<typeof setTimeout> | undefined;
let craftIdleHandle: number | undefined;
let craftFlushListenersReady = false;
function cancelCraftWriteTimer() {
  if (craftWriteTimer !== undefined) { clearTimeout(craftWriteTimer); craftWriteTimer = undefined; }
  if (craftIdleHandle !== undefined && typeof window !== 'undefined') {
    (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(craftIdleHandle);
    craftIdleHandle = undefined;
  }
}
export function flushQueuedCraftSave(): void {
  cancelCraftWriteTimer();
  const queued = queuedCraftWrite;
  queuedCraftWrite = null;
  if (queued) saveCraftElements(queued.normalize(queued.elements));
}
export function queueCraftElementsSave(
  elements: InfiniteElement[],
  normalize: (items: InfiniteElement[]) => InfiniteElement[] = items => items,
): void {
  // Reads from another tab view must see the just-crafted discovery before
  // the expensive full JSON write finishes.
  craftMemory = elements;
  queuedCraftWrite = { elements, normalize };
  cancelCraftWriteTimer();
  if (typeof window !== 'undefined' && !craftFlushListenersReady) {
    craftFlushListenersReady = true;
    window.addEventListener('pagehide', flushQueuedCraftSave);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushQueuedCraftSave();
    });
  }
  craftWriteTimer = setTimeout(() => {
    craftWriteTimer = undefined;
    const idle = typeof window === 'undefined' ? undefined
      : (window as Window & { requestIdleCallback?: (callback: () => void, options?: {timeout: number}) => number }).requestIdleCallback;
    if (idle) craftIdleHandle = idle(() => { craftIdleHandle = undefined; flushQueuedCraftSave(); }, { timeout: 1500 });
    else flushQueuedCraftSave();
  }, 180);
}

let saveError: string | null = null;
let recoveryRequired = false;
let envelopeLoaded = false;
let envelopeMemory: any = null;
export const getSaveError = () => saveError;
function status(message: string | null) {
  saveError = message;
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SAVE_STATUS_EVENT, { detail: message }));
}
// Drop the cached envelope so the next read re-parses localStorage.
export function invalidateStoredEnvelope() {
  envelopeLoaded = false;
  envelopeMemory = null;
}
const unique = (items: any[], key: string) => new Set(items.map(x => x[key])).size === items.length;
export function validateCraft(v: unknown): v is InfiniteElement[] {
  return Array.isArray(v) && v.every(x => record(x) && (x.kitchenRecipe === undefined || validKitchenRecipe(x.kitchenRecipe)) && text(x.id) && text(x.name) && text(x.emoji) &&
    (['explanation', 'connection', 'variantOf'].every(k => x[k] === undefined || (text(x[k]) && x[k].length <= 280))) &&
    (x.category === undefined || (text(x.category) && x.category.length <= 36)) &&
    (x.customSpriteUrl === undefined || (typeof x.customSpriteUrl === 'string' && x.customSpriteUrl.length <= MAX_SPRITE_CHARS && (/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.customSpriteUrl) || isSpriteReference(x.customSpriteUrl)))) &&
    (x.discoveredAt === undefined || finite(x.discoveredAt)) && (x.isNew === undefined || typeof x.isNew === 'boolean') &&
    (x.copyCounts === undefined || validCopyCounts(x.copyCounts)) &&
    (x.isStarter === undefined || typeof x.isStarter === 'boolean') &&
    (x.isShiny === undefined || typeof x.isShiny === 'boolean') &&
    (x.unlockedShiny === undefined || typeof x.unlockedShiny === 'boolean') &&
    (x.unlockedCelestial === undefined || typeof x.unlockedCelestial === 'boolean') &&
    (x.celestialDiscoveredAt === undefined || finite(x.celestialDiscoveredAt)) &&
    (x.rarityTier === undefined || isRarityTier(x.rarityTier)) &&
    (x.rarityDiscoveredAt === undefined || finite(x.rarityDiscoveredAt)) &&
    (x.unlockedHolo === undefined || typeof x.unlockedHolo === 'boolean') &&
    (x.holoDiscoveredAt === undefined || finite(x.holoDiscoveredAt)) &&
    (x.unlockedGlitch === undefined || typeof x.unlockedGlitch === 'boolean') &&
    (x.glitchDiscoveredAt === undefined || finite(x.glitchDiscoveredAt)) &&
    (x.recipe === undefined || (record(x.recipe) && text(x.recipe.first) && text(x.recipe.second)))) && unique(v, 'id');
}
export function validateFoundry(v: unknown): boolean {
  return record(v) && Array.isArray(v.materials) && v.materials.every(validMaterial) && unique(v.materials, 'id') &&
    Array.isArray(v.oddkinCollection) && v.oddkinCollection.every(validOddkin) && unique(v.oddkinCollection, 'speciesId') &&
    Array.isArray(v.processes) && v.processes.every((p: unknown) => record(p) && ['id','name','verb','description','category','symbol'].every(k => text(p[k])) && typeof p.unlocked === 'boolean') &&
    Array.isArray(v.experiments) && v.experiments.every((e: unknown) => record(e) && text(e.id) && finite(e.timestamp) && strings(e.inputNames) && text(e.processName) && typeof e.success === 'boolean' && typeof e.observation === 'string') &&
    Array.isArray(v.habitats) && v.habitats.every((h: unknown) => record(h) && text(h.id) && text(h.name) && text(h.type) && typeof h.description === 'string' && strings(h.residentOddkinIds) && finite(h.lastHarvestTimestamp) && record(h.themePalette) && ['sky','ground','accent','foliage'].every(k => color(h.themePalette[k])));
}
// Browser boot hydrates this synchronous game view before any React state is
// created. Only IndexedDB transactions establish durability after migration.
let localDatabase:LocalSaveDatabase|null=null;
let databaseRevision=0;
let databaseEnvelope:any=null;
let pendingEnvelope:any=null;
let databaseDrain:Promise<void>|null=null;
let databaseFailure:unknown=null;
let databaseConflict=false;
let initialization:Promise<void>|null=null;
let databaseExclusive:Promise<void>|null=null;
function validateLocalEnvelope(v:any):void{
 assertSaveVersion(v?.version);
 if(!record(v)||![2,SAVE_FORMAT_VERSION].includes(v.version)||!validateCraft(v.crafting)||(v.foundry!==null&&!validateFoundry(v.foundry)))throw new Error('Invalid saved data');
 if(v.version===3&&!validEconomy(v.economy))throw new Error('Invalid wallet data');
 if('savedBoards' in v&&!parseSavedBoards(v.savedBoards,v.crafting))throw new Error('Invalid saved boards');
 if('personalRooms' in v&&!validPersonalRooms(v.personalRooms))throw new Error('Invalid personal rooms');
}
function markDatabaseSave(savedAt:number){
 try{localStorage.setItem(SAVE_KEY,JSON.stringify({version:LOCAL_DATABASE_MARKER_VERSION,savedAt,encoding:LOCAL_DATABASE_ENCODING}));}catch{/* Database is authoritative even if localStorage is blocked. */}
}
export function initializeLocalSave(open:()=>Promise<LocalSaveDatabase>=()=>openLocalSaveDatabase()):Promise<void>{
 if(initialization)return initialization;
 initialization=(async()=>{
  const raw=localStorage.getItem(SAVE_KEY);
  const marker=raw?JSON.parse(raw):null;
  const migrated=marker?.version===LOCAL_DATABASE_MARKER_VERSION&&marker?.encoding===LOCAL_DATABASE_ENCODING;
  let db:LocalSaveDatabase;
  try{db=await open();}catch(error){if(migrated)throw error;return;}// Legacy fallback only before migration.
  let saved=await db.read();
  if(saved){
   validateLocalEnvelope(saved.envelope);
   if(!Number.isSafeInteger(saved.revision)||saved.revision<1)throw new Error('Invalid device save revision.');
   if(!migrated&&marker&&Number(marker.savedAt)>Number(saved.envelope.savedAt))throw new Error('An older app version saved newer progress. Export that save before continuing.');
  }else if(migrated){
   throw new Error('The IndexedDB save is missing. Your legacy marker has been preserved. Restore from a cloud or exported backup instead of starting over.');
  }else{
   // Decode all supported legacy formats through the existing validator.
   const previous=storedEnvelope();
   if(previous){
    validateLocalEnvelope(previous);
    const envelope={...previous,version:3,economy:previous.economy??emptyEconomy()};
    saved=await db.commit(envelope,0,raw??undefined);
    const verified=await db.read();
    if(!verified||verified.revision!==saved.revision||JSON.stringify(verified.envelope)!==JSON.stringify(envelope))throw new Error('Device migration could not be verified.');
    saved=verified;
   }else{
    const craft=readCraftElements();
    const foundryRaw=localStorage.getItem(LEGACY_FOUNDRY);
    const foundry=foundryRaw?JSON.parse(foundryRaw):null;
    if(recoveryRequired)throw new Error('Existing device save needs recovery.');
    const envelope={version:3,savedAt:Date.now(),crafting:mergeFoundryIntoCraft(craft,foundry),foundry,economy:emptyEconomy(),collectorRoom:sanitizeTrophyRoom(null,craft),boardLayout:loadBoardLayout(craft)??[]};
    validateLocalEnvelope(envelope);
    saved=await db.commit(envelope,0,JSON.stringify({craft:localStorage.getItem(LEGACY_CRAFT),foundry:foundryRaw}));
    const verified=await db.read();if(!verified||verified.revision!==saved.revision||JSON.stringify(verified.envelope)!==JSON.stringify(envelope))throw new Error('Device migration could not be verified.');saved=verified;
   }
  }
  localDatabase=db;databaseRevision=saved.revision;databaseEnvelope=saved.envelope;
  envelopeMemory=databaseEnvelope;envelopeLoaded=true;craftMemory=undefined;lastSeenSavedAt=databaseEnvelope.savedAt;
  markDatabaseSave(databaseEnvelope.savedAt);
  try{void navigator.storage?.persist?.().catch(()=>{});}catch{/* Optional eviction protection. */}
 })();
 return initialization;
}
export function getLocalSaveBackend(){return localDatabase?'IndexedDB':'localStorage';}
export function getLocalSavePending(){return !!pendingEnvelope||!!databaseDrain||!!databaseExclusive;}
function notifySaveStatus(){if(typeof window!=='undefined')window.dispatchEvent(new Event(SAVE_STATUS_EVENT));}
function drainDatabase(){
 if(!localDatabase||databaseDrain||!pendingEnvelope||databaseConflict)return;
 const db=localDatabase;
 databaseDrain=(async()=>{
  while(pendingEnvelope){
   const candidate=pendingEnvelope;
   try{
    const committed=await db.commit(candidate,databaseRevision);
    databaseRevision=committed.revision;
    if(pendingEnvelope===candidate)pendingEnvelope=null;
    databaseFailure=null;markDatabaseSave(candidate.savedAt);
    status(null);
   }catch(error){
    databaseFailure=error;
    if(error instanceof LocalSaveConflict){databaseConflict=true;status(STALE_TAB_MESSAGE);}
    else status('Progress could not be saved to IndexedDB. Your last saved copy is intact. Export a device backup or retry saving.');
    break;
   }
  }
 })().finally(()=>{databaseDrain=null;notifySaveStatus();});
 notifySaveStatus();
}
export async function waitForLocalSave():Promise<void>{
 if(!localDatabase)return;
 flushQueuedCraftSave();
 if(databaseExclusive)await databaseExclusive;
 if(pendingEnvelope&&!databaseDrain&&!databaseConflict)drainDatabase();
 while(databaseDrain)await databaseDrain;
 if(pendingEnvelope||databaseFailure)throw databaseFailure||new Error('Device save is not confirmed.');
}
/** Explicit imports and wallet operations are published only AFTER commit.
 * Their caller can safely announce success; failed writes leave live data intact. */
async function commitExclusive(envelope:any,after:()=>void):Promise<void>{
 if(!localDatabase)throw new Error('Local game database is not initialized.');
 if(databaseExclusive||databaseDrain||pendingEnvelope||databaseConflict)throw new Error('Save your current progress first.');
 validateLocalEnvelope(envelope);
 const db=localDatabase;
 databaseExclusive=(async()=>{
  try{
   const result=await db.commit(structuredClone(envelope),databaseRevision);
   databaseRevision=result.revision;databaseEnvelope=result.envelope;envelopeMemory=result.envelope;envelopeLoaded=true;
   craftMemory=result.envelope.crafting;lastSeenSavedAt=result.envelope.savedAt;
   markDatabaseSave(lastSeenSavedAt!);databaseFailure=null;status(null);
   after();
   if(typeof window!=='undefined')window.dispatchEvent(new Event(SAVE_CHANGED_EVENT));
  }catch(error){
   if(error instanceof LocalSaveConflict){databaseConflict=true;status(STALE_TAB_MESSAGE);}
   else status('Device transaction failed. Your last committed collection and wallet are preserved. Export a backup before retrying.');
   throw error;
  }
 })();
 notifySaveStatus();
 try{await databaseExclusive;}finally{databaseExclusive=null;notifySaveStatus();}
}
export async function keepLocalRecovery(json:string):Promise<void>{
 if(localDatabase){await localDatabase.recovery(json);return;}
 localStorage.setItem('coco_kemon_before_cloud_load',json);
}
export async function readLocalRecovery():Promise<string|null>{
 if(localDatabase){const value=await localDatabase.recovery();if(value)return value;}
 return localStorage.getItem('coco_kemon_before_cloud_load');
}
function storedEnvelope(): any {
  if(localDatabase)return databaseEnvelope;
  if (envelopeLoaded) return envelopeMemory;
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) {
    envelopeLoaded = true;
    envelopeMemory = null;
    lastSeenSavedAt ??= 0;
    return null;
  }
  const stored = JSON.parse(raw);
  const v = isCompressedLocalSave(stored) ? decodeCompressedLocalSave(stored) : isPackedLocalSave(stored) ? decodePackedLocalSave(stored) : stored;
  assertSaveVersion(v.version);
  if (!record(v) || ![2, SAVE_FORMAT_VERSION].includes(v.version) || !validateCraft(v.crafting) || (v.foundry !== null && !validateFoundry(v.foundry))) throw new Error('Invalid saved data');
  if (v.version === 3 && !validEconomy(v.economy)) throw new Error('Invalid wallet data');
  envelopeLoaded = true;
  envelopeMemory = v;
  lastSeenSavedAt ??= Number.isFinite(v.savedAt) ? v.savedAt : 0;
  return v;
}
export function readFoundrySave(): string | null {
  try {
    const envelope = storedEnvelope();
    const raw = envelope ? (envelope.foundry ? JSON.stringify(envelope.foundry) : null) : localStorage.getItem(LEGACY_FOUNDRY);
    if (raw && !validateFoundry(JSON.parse(raw))) throw new Error('Invalid foundry save');
    return raw;
  }
  catch (error) { recoveryRequired = true; status(error instanceof NewerSaveError ? error.message : 'Saved data could not be loaded. Your stored copy has been preserved. Import a valid backup to recover.'); return null; }
}
export function readCraftElements(): InfiniteElement[] {
  if (craftMemory) return craftMemory;
  try {
    const v = storedEnvelope()?.crafting ?? JSON.parse(localStorage.getItem(LEGACY_CRAFT) || 'null') ?? STARTER_ELEMENTS;
    if (!validateCraft(v)) throw new Error('Invalid crafting collection');
    return craftMemory = mergeFoundryIntoCraft(v, storedEnvelope()?.foundry);
  } catch (error) { recoveryRequired = true; status(error instanceof NewerSaveError ? error.message : 'Crafting save could not be loaded. Import a valid backup to recover.'); return STARTER_ELEMENTS; }
}
function write(foundry: any, crafting: InfiniteElement[], force = false, collectorRoom?: TrophyRoom, boardLayout?: SavedBoardTile[] | null, economy?: Economy, savedBoards?: SavedBoards, notify = true, personalRooms?: PersonalRooms) {
  // Deployment guard first: never let an older build overwrite a save written
  // by a newer one, even if the envelope is otherwise unreadable here. This
  // runs before any setItem and before the stale-tab check.
  if (!force && !localDatabase) {
    const rawVersion = Number(localStorage.getItem(SAVE_KEY)?.slice(0, 120).match(/"version":(\d+)/)?.[1]);
    // The tagged packed local format is understood by this build only.
    const supportedPacked = rawVersion === PACKED_LOCAL_VERSION && localStorage.getItem(SAVE_KEY)?.slice(0,120).includes('"encoding":"boop-png-dictionary-v1"');
    const supportedCompressed = rawVersion === COMPRESSED_LOCAL_VERSION && localStorage.getItem(SAVE_KEY)?.slice(0,160).includes('"encoding":"'+COMPRESSED_LOCAL_ENCODING+'"');
    if (Number.isFinite(rawVersion) && rawVersion > SAVE_FORMAT_VERSION && !supportedPacked && !supportedCompressed) {
      status(NEWER_SAVE_MESSAGE);
      throw new NewerSaveError();
    }
  }
  // Refuse to overwrite a save that another tab wrote after this tab last read it.
  if (!localDatabase && !force && lastSeenSavedAt !== undefined && storedSavedAt() > lastSeenSavedAt) {
    status(STALE_TAB_MESSAGE);
    throw new StaleSaveError(STALE_TAB_MESSAGE);
  }
  // One shared discovery inventory. Foundry's full metadata is retained separately.
  const unifiedCrafting = mergeFoundryIntoCraft(crafting, foundry);
  if (!validateCraft(unifiedCrafting) || (foundry !== null && !validateFoundry(foundry))) throw new Error('Invalid merged collection');
  // Do not publish a failed sale or import in memory. Craft callers retain
  // their pending discoveries independently for backup on quota failure.
  const savedAt = Math.max(Date.now(), (lastSeenSavedAt ?? 0) + 1);
  // One setItem commits both collections atomically. Quota failures leave the old save intact.
  const previousRoom = collectorRoom ?? storedEnvelope()?.collectorRoom;
  const envelope = { version: SAVE_FORMAT_VERSION, savedAt, foundry, crafting: unifiedCrafting,
    economy: economy ?? storedEnvelope()?.economy ?? emptyEconomy(),
    collectorRoom: sanitizeTrophyRoom(previousRoom, unifiedCrafting),
    boardLayout: boardLayout ?? loadBoardLayout(crafting) ?? [],
    personalRooms: sanitizePersonalRooms(personalRooms??storedEnvelope()?.personalRooms,unifiedCrafting,orderReputation((economy??storedEnvelope()?.economy)?.orders??emptyOrderProgress())),
    ...(savedBoards||storedEnvelope()?.savedBoards?{savedBoards:parseSavedBoards(savedBoards??storedEnvelope()?.savedBoards,unifiedCrafting)}:{}) };
  if(localDatabase){
    if(databaseExclusive)throw new Error('A device save import or sale is being committed.');
    if(databaseConflict)throw new StaleSaveError(STALE_TAB_MESSAGE);
    // Immutable logical snapshot; subsequent React mutations cannot change an
    // in-flight transaction. Coalesce rapid crafting into the newest snapshot.
    const snapshot=structuredClone(envelope);
    databaseEnvelope=snapshot;envelopeMemory=snapshot;envelopeLoaded=true;
    craftMemory=unifiedCrafting;lastSeenSavedAt=savedAt;
    pendingEnvelope=snapshot;drainDatabase();
    if(notify&&typeof window!=='undefined')window.dispatchEvent(new Event(SAVE_CHANGED_EVENT));
    return;
  }
  const json=JSON.stringify(envelope);
  try { localStorage.setItem(SAVE_KEY,json); }
  catch(error) {
    if(!quotaExceeded(error))throw error;
    const packed=encodePackedLocalSave(envelope);
    try {
      if(packed.length>=json.length)throw error;
      localStorage.setItem(SAVE_KEY,packed);
    } catch(packedError) {
      if(!quotaExceeded(packedError))throw packedError;
      // Large collections also repeat metadata, recipes and sprite paths.
      // Compress the entire logical envelope, not merely embedded PNGs.
      const compressed=encodeCompressedLocalSave(envelope);
      if(compressed.length>=Math.min(json.length,packed.length))throw packedError;
      localStorage.setItem(SAVE_KEY,compressed);
    }
  }
  craftMemory = unifiedCrafting;
  lastSeenSavedAt = savedAt;
  invalidateStoredEnvelope();
  status(null);
  if (notify&&typeof window !== 'undefined') window.dispatchEvent(new Event(SAVE_CHANGED_EVENT));
}
function quotaExceeded(error:unknown):boolean {
  const e=error as {name?:string;code?:number}|null;
  return e?.name==='QuotaExceededError'||e?.name==='NS_ERROR_DOM_QUOTA_REACHED'||e?.code===22||e?.code===1014||(error instanceof Error&&error.message==='QuotaExceeded');
}
function reportWriteError(error:unknown):void {
  if(error instanceof NewerSaveError){status(error.message);return;}
  if(error instanceof StaleSaveError)return;
  if(quotaExceeded(error)){status('Progress could not be saved: device storage is full. Export a device backup from Save Management before closing Boop.');return;}
  if((error as {name?:string}|null)?.name==='SecurityError'){status('Progress could not be saved: local storage is blocked. Export a device backup from Save Management.');return;}
  if(error instanceof Error&&error.message==='Invalid merged collection'){status('Progress could not be saved: a discovery or Foundry record failed validation. Export a device backup from Save Management.');return;}
  if(recoveryRequired&&saveError){status('Progress could not be saved: the existing save needs recovery. Your stored copy is preserved. Export a backup before importing or restarting.');return;}
  status('Progress could not be saved. Keep this page open and export a backup from Save Management.');
}
export function saveCraftElements(elements: InfiniteElement[]) {
  // An explicit Sprite Lab/Kitchen update must never be overwritten later
  // by an older delayed Craft write.
  if (queuedCraftWrite) { queuedCraftWrite = null; cancelCraftWriteTimer(); }
  // A newer-save refusal must survive: do not let a later generic save error
  // overwrite the message telling the player to update instead of saving.
  if (recoveryRequired && saveError && /newer version/i.test(saveError)) return;
  craftMemory = elements; // Keep export available even when browser storage is full.
  try {
    if (recoveryRequired) throw new Error('Recovery required');
    // Never commit data that the loader would reject on the next launch (that locks the player out).
    const oversizedSprite = elements.some(x => typeof x?.customSpriteUrl === 'string' && x.customSpriteUrl.length > MAX_SPRITE_CHARS);
    if (!validateCraft(elements)) {
      status(oversizedSprite
        ? 'A sprite image is too large to store in your save. Try a smaller image.'
        : 'Some discoveries failed validation, so this change was not saved. Export a backup and reload.');
      return;
    }
    const envelope = storedEnvelope();
    const legacy = envelope ? envelope.foundry : JSON.parse(localStorage.getItem(LEGACY_FOUNDRY) || 'null');
    if (legacy !== null && !validateFoundry(legacy)) throw new Error('Invalid existing save');
    // Keep the complete pending inventory exportable even if both writes fail.
    craftMemory=mergeFoundryIntoCraft(elements,legacy);
    write(legacy, craftMemory);
  } catch (error) { reportWriteError(error); }
}
export function saveFoundry(foundry: any) {
  try {
    if (recoveryRequired) throw new Error('Recovery required');
    storedEnvelope();
    const crafting = readCraftElements();
    if (recoveryRequired) throw new Error('Recovery required');
    if(validateFoundry(foundry))craftMemory=mergeFoundryIntoCraft(crafting,foundry);
    write(foundry, crafting);
  }
  catch (error) { reportWriteError(error); }
}
/** Room layout lives with the existing version-2 game save, not a separate fragile local preference. */
export function readCollectorRoom(): TrophyRoom {
  try { return sanitizeTrophyRoom(storedEnvelope()?.collectorRoom, readCraftElements()); }
  catch { return sanitizeTrophyRoom(null, readCraftElements()); }
}
export function saveCollectorRoom(room: TrophyRoom): void {
  try {
    if (recoveryRequired) throw new Error('Recovery required');
    const envelope = storedEnvelope();
    const foundry = envelope ? envelope.foundry : JSON.parse(localStorage.getItem(LEGACY_FOUNDRY) || 'null');
    const crafting = readCraftElements();
    if (foundry !== null && !validateFoundry(foundry)) throw new Error('Invalid foundry data');
    write(foundry, crafting, false, sanitizeTrophyRoom(room, crafting));
  } catch (error) { status(error instanceof NewerSaveError ? error.message : 'Trophy room could not be saved. Export a backup before changing devices.'); }
}
export function exportCompleteSave(foundry: any): string {
  return JSON.stringify({ version: SAVE_FORMAT_VERSION, economy: readEconomy(), exportedAt: new Date().toISOString(), foundry,
    crafting: readCraftElements(), collectorRoom: readCollectorRoom(), personalRooms: readPersonalRooms(),
    boardLayout: loadBoardLayout(readCraftElements()) ?? [],
    ...(readSavedBoards()?{savedBoards:readSavedBoards()}:{}) }, null, 2);
}
export function parseSave(json: string) {
  const v = JSON.parse(json);
  assertSaveVersion(v.version);
  if (!record(v) || ![1, 2, 3].includes(v.version)) throw new Error('Unsupported save version');
  const foundry = v.version >= 2 ? v.foundry : { ...v, oddkinCollection: v.oddkinCollection ?? [], processes: v.processes ?? ALL_PROCESSES, experiments: v.experiments ?? [], habitats: v.habitats ?? INITIAL_HABITATS };
  const crafting = v.version >= 2 ? v.crafting : readCraftElements();
  if (!validateFoundry(foundry) || !validateCraft(crafting)) throw new Error('Invalid backup');
  if (v.version === 3 && !validEconomy(v.economy)) throw new Error('Invalid wallet data');
  const savedBoards='savedBoards' in v?parseSavedBoards(v.savedBoards,crafting):null;
  if('savedBoards' in v&&!savedBoards)throw new Error('Invalid saved boards');
  if('personalRooms' in v&&!validPersonalRooms(v.personalRooms))throw new Error('Invalid personal rooms');
  return { personalRooms:sanitizePersonalRooms(v.personalRooms,crafting,orderReputation(v.economy?.orders??emptyOrderProgress())), savedBoards, foundry, crafting, economy: v.version === 3 ? v.economy as Economy : v.version === 1 ? readEconomy() : emptyEconomy(),
    collectorRoom: sanitizeTrophyRoom(v.version >= 2 ? v.collectorRoom : null, crafting),
    boardLayout: savedBoards?savedBoards.boards.find(b=>b.id===savedBoards.activeId)!.tiles:v.version >= 2 && 'boardLayout' in v
      ? parseBoardLayout(v.boardLayout, crafting) : null };
}
export function importCompleteSave(json: string) {
  const parsed = parseSave(json);
  queuedCraftWrite = null;
  cancelCraftWriteTimer();
  write(parsed.foundry, parsed.crafting, true, parsed.collectorRoom, parsed.boardLayout, parsed.economy,parsed.savedBoards??initialSavedBoards(parsed.boardLayout??[]),true,parsed.personalRooms);
  if (parsed.boardLayout !== null) saveBoardLayout(parsed.boardLayout);
  recoveryRequired = false;
  craftMemory = mergeFoundryIntoCraft(parsed.crafting, parsed.foundry);
  window.dispatchEvent(new Event(SAVE_IMPORTED_EVENT));
  return parsed.foundry;
}

/** Browser import confirms durability before replacing React's collections. */
export async function importCompleteSaveDurably(json:string){
 if(!localDatabase)return importCompleteSave(json);
 const parsed=parseSave(json);
 await waitForLocalSave();
 const savedAt=Math.max(Date.now(),(lastSeenSavedAt??0)+1);
 const crafting=mergeFoundryIntoCraft(parsed.crafting,parsed.foundry);
 const envelope={version:SAVE_FORMAT_VERSION,savedAt,foundry:parsed.foundry,crafting,economy:parsed.economy,collectorRoom:parsed.collectorRoom,personalRooms:parsed.personalRooms,boardLayout:parsed.boardLayout??[],savedBoards:parsed.savedBoards??initialSavedBoards(parsed.boardLayout??[])};
 await commitExclusive(envelope,()=>{
  queuedCraftWrite=null;cancelCraftWriteTimer();recoveryRequired=false;
  if(parsed.boardLayout!==null)saveBoardLayout(parsed.boardLayout);
  window.dispatchEvent(new Event(SAVE_IMPORTED_EVENT));
 });
 return parsed.foundry;
}
/** Wallet data shares the same durable commit as sale receipts and both collections. */
export function readEconomy(): Economy {
  try { return structuredClone(storedEnvelope()?.economy ?? emptyEconomy()); }
  catch { return emptyEconomy(); }
}
export function sellElement(name: string, form: CollectorVariant, quantity = 1, expectedPrice?: number) {
  flushQueuedCraftSave();
  if (recoveryRequired || getSaveError() || getLocalSavePending()) throw new Error('Save your progress successfully before selling.');
  const envelope = storedEnvelope();
  const crafting = readCraftElements();
  const element = crafting.find(item => discoveryIdentity(item.name) === discoveryIdentity(name));
  if (!element) throw new Error('This discovery is not in your collection.');
  const result = applySale(element, envelope?.economy ?? emptyEconomy(), form, quantity, crafting);
  if (expectedPrice !== undefined && expectedPrice !== result.price) throw new Error('Value changed. Close and reopen this discovery before selling.');
  const foundry = envelope ? envelope.foundry : JSON.parse(localStorage.getItem(LEGACY_FOUNDRY) || 'null');
  try { write(foundry, crafting, false, undefined, undefined, result.economy); }
  catch (error) {
    if (!(error instanceof StaleSaveError)) status('Sale could not be saved. Your coins and copies have not changed.');
    throw error;
  }
  return result;
}

export async function sellElementDurably(name:string,form:CollectorVariant,quantity=1,expectedPrice?:number){
 if(!localDatabase)return sellElement(name,form,quantity,expectedPrice);
 await waitForLocalSave();
 if(recoveryRequired||getSaveError())throw new Error('Save your progress successfully before selling.');
 const envelope=storedEnvelope(),crafting=readCraftElements();
 const element=crafting.find(item=>discoveryIdentity(item.name)===discoveryIdentity(name));
 if(!element)throw new Error('This discovery is not in your collection.');
 const result=applySale(element,envelope?.economy??emptyEconomy(),form,quantity,crafting);
 if(expectedPrice!==undefined&&expectedPrice!==result.price)throw new Error('Value changed. Close and reopen this discovery before selling.');
 await commitExclusive({...envelope,savedAt:Math.max(Date.now(),(lastSeenSavedAt??0)+1),crafting,economy:result.economy},()=>{});
 return result;
}

/** Saved workspaces share the device database, export and cloud-save payload. */
export function readSavedBoards():SavedBoards|null {
  const envelope=storedEnvelope(),crafting=readCraftElements();
  const saved=parseSavedBoards(envelope?.savedBoards,crafting);
  if(saved)return saved;
  // Recover older database-only layouts when their optional local mirror is missing.
  if(loadBoardLayout(crafting)===null&&Array.isArray(envelope?.boardLayout)&&envelope.boardLayout.length){
    let zoom=1;try{zoom=Number(localStorage.getItem('boop-board-zoom')||'1');}catch{/* optional mirror */}
    return initialSavedBoards(parseBoardLayout(envelope.boardLayout,crafting)??[],Number.isFinite(zoom)?zoom:1);
  }
  return null;
}
export function saveSavedBoards(boards:SavedBoards):void {
  flushQueuedCraftSave();
  const crafting=readCraftElements();const parsed=parseSavedBoards(boards,crafting);
  if(!parsed)throw new Error('The saved boards are invalid.');
  const active=parsed.boards.find(b=>b.id===parsed.activeId)!;
  write(storedEnvelope()?.foundry??null,crafting,false,undefined,active.tiles,undefined,parsed,false);
}
export async function commitSavedBoards(boards:SavedBoards):Promise<void>{
  await waitForLocalSave();
  const crafting=readCraftElements();const parsed=parseSavedBoards(boards,crafting);
  if(!parsed)throw new Error('The saved boards are invalid.');
  const active=parsed.boards.find(b=>b.id===parsed.activeId)!;
  if(!localDatabase){saveSavedBoards(parsed);saveBoardLayout(active.tiles);return;}
  const envelope={...storedEnvelope(),savedAt:Math.max(Date.now(),(lastSeenSavedAt??0)+1),savedBoards:parsed,boardLayout:active.tiles};
  await commitExclusive(envelope,()=>{saveBoardLayout(active.tiles);});
}

/** Orders and cosmetics share wallet's durable, revision-checked commit boundary. */
export async function commitOrderAction(action:{ticket:string;name:string}|{decoration:Decoration}){
 await waitForLocalSave();
 if(recoveryRequired||getSaveError())throw new Error('Save your progress successfully before changing orders.');
 const envelope=storedEnvelope(),crafting=readCraftElements(),economy=envelope?.economy??emptyEconomy();
 const result='ticket' in action ? applyOrderDelivery(economy,crafting,action.ticket,action.name) : {economy:applyBoardDecoration(economy,action.decoration)};
 if(localDatabase){
  await commitExclusive({...envelope,savedAt:Math.max(Date.now(),(lastSeenSavedAt??0)+1),crafting,economy:result.economy},()=>{});
 }else{
  if(getLocalSavePending())throw new Error('Save your current progress first.');
  const foundry=envelope?envelope.foundry:JSON.parse(localStorage.getItem(LEGACY_FOUNDRY)||'null');
  write(foundry,crafting,false,undefined,undefined,result.economy);
 }
 return result;
}

/** Commit the coin debit and permanent unlock together against the latest save. */
export async function purchaseStudioItem(id: StudioShopItemId) {
  flushQueuedCraftSave();
  await waitForLocalSave();
  if (recoveryRequired || getSaveError() || getLocalSavePending()) {
    throw new Error('Save your progress successfully before using the shop.');
  }
  const envelope = storedEnvelope();
  const crafting = readCraftElements();
  const economy = envelope?.economy ?? emptyEconomy();
  const reputation = orderReputation(economy.orders ?? emptyOrderProgress());
  const rooms = sanitizePersonalRooms(envelope?.personalRooms, crafting, reputation);
  const result = applyStudioPurchase(id, economy, crafting, reputation, rooms.clawPrizes);
  // The legacy prize field is also the permanent décor entitlement list.
  // Existing builds still recognize purchased pieces placed in a room.
  if (result.item.kind === 'decoration') {
    rooms.clawPrizes = [...(rooms.clawPrizes ?? []), result.item.id];
  }
  if (localDatabase) {
    await commitExclusive({
      ...envelope, savedAt: Math.max(Date.now(), (lastSeenSavedAt ?? 0) + 1), crafting,
      economy: result.economy, personalRooms: rooms,
    }, () => {});
  } else {
    const foundry = envelope ? envelope.foundry : JSON.parse(localStorage.getItem(LEGACY_FOUNDRY) || 'null');
    write(foundry, crafting, false, undefined, undefined, result.economy, undefined, true, rooms);
  }
  return result.item;
}

/** Room changes announce success only after the same durable commit used by boards/orders. */
export function readPersonalRooms():PersonalRooms {
 try{const e=storedEnvelope();return sanitizePersonalRooms(e?.personalRooms,readCraftElements(),orderReputation(e?.economy?.orders??emptyOrderProgress()));}
 catch{return emptyPersonalRooms();}
}
export async function commitPersonalRooms(update:PersonalRooms|((current:PersonalRooms)=>PersonalRooms)):Promise<PersonalRooms>{
 await waitForLocalSave();
 if(recoveryRequired||getSaveError())throw new Error('Save your progress successfully before changing your room.');
 const crafting=readCraftElements(),e=storedEnvelope();
 const reputation=orderReputation(e?.economy?.orders??emptyOrderProgress());
 const current=sanitizePersonalRooms(e?.personalRooms,crafting,reputation);
 const rooms=typeof update==='function'?update(current):update;
 if(rooms===current)return current;
 if(!validPersonalRooms(rooms))throw new Error('Invalid room layout.');
 const checked=sanitizePersonalRooms(rooms,crafting,reputation);
 if(JSON.stringify(checked)!==JSON.stringify(rooms))throw new Error('A room piece is not in your collection or is still locked.');
 if(localDatabase)await commitExclusive({...e,savedAt:Math.max(Date.now(),(lastSeenSavedAt??0)+1),personalRooms:checked},()=>{});
 else write(e?.foundry??null,crafting,false,undefined,undefined,undefined,undefined,true,checked);
 return checked;
}

/** Award one capsule against the latest collection and publish it after the device commit. */
export async function commitClawReward(roll: number): Promise<InfiniteElement> {
  await waitForLocalSave();
  const envelope = storedEnvelope();
  const crafting = readCraftElements();
  if (recoveryRequired || getSaveError()) throw new Error('Save your progress successfully before claiming a prize.');
  const { elements, item } = applyClawReward(crafting, roll);
  if (localDatabase) {
    await commitExclusive({ ...envelope, savedAt: Math.max(Date.now(), (lastSeenSavedAt ?? 0) + 1), crafting: elements }, () => {});
  } else {
    const foundry = envelope ? envelope.foundry : JSON.parse(localStorage.getItem(LEGACY_FOUNDRY) || 'null');
    write(foundry, elements);
  }
  return item;
}
