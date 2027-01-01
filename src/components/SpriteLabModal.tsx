import { arcadeOriginal, loadArcadeOriginal } from '../lib/arcadeOriginals';
import { fileToSprite, persistSpriteEdit } from '../lib/customSpriteUpload';
import { resolveSpriteSource } from '../lib/spriteAssets';
import { PROFILE_SPRITES_UPDATED } from '../lib/profileSprites';
import { SpriteImage } from './SpriteImage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, RotateCcw, Search, Sparkles, Upload, X } from 'lucide-react';
import { useGame } from '../lib/gameStore';
import { generateMaterialSprite, generateOddkinSprite } from '../lib/pixelRenderer';
import { Material, Oddkin } from '../types';
import { readCraftElements, SAVE_IMPORTED_EVENT, SAVE_CHANGED_EVENT } from '../lib/saveData';
import { InfiniteElement } from '../lib/infiniteCraftData';
import { sound } from '../lib/audio';
import { ElementSprite, MaterialSprite, isProceduralDefault } from './ElementSprite';
import { buildSpriteCatalog, type SpriteSourceType } from '../lib/spriteCatalog';
import { getElementEmoji, retryElementEmoji, upgradeElementEmoji, cleanSavedSpriteMask } from '../lib/elementEmoji';
import { ARTWORK_QUEUE_EVENT, artworkQueueEntries, clearFinishedArtwork } from '../lib/artworkQueue';
import { MissingSpritesList } from './MissingSpritesList';
import { spriteVariantKey } from '../lib/spriteVariant';
import { spriteLabInventoryElements } from '../lib/spriteLabInventory';
import { qualifiedConceptName } from '../lib/conceptMeaning';
import { discoveryIdentity } from '../lib/unifiedCollection';
import { DEFAULT_SPRITE_ART_STYLE, SPRITE_ART_STYLES, isPixelSpriteStyle, type SpriteArtStyle } from '../lib/spriteArtStyles';
import { alphaBounds } from '../lib/miniSpriteStyle';

type LabItem =
  | { type: 'craft'; id: string; name: string; sprite?: string; item: InfiniteElement }
  | { type: 'material'; id: string; name: string; sprite?: string; item: Material }
  | { type: 'oddkin'; id: string; name: string; sprite?: string; item: Oddkin };
type LabDisplayItem = LabItem & {
  catalogKey: string;
  sourceTypes: SpriteSourceType[];
  sharedSprite?: string;
};

// A legacy item can have an unqualified save key. Only use its inferred sense
// for the preview request, then apply it to the selected record explicitly.
function artSubject(target: LabDisplayItem): string {
  if (target.type === 'craft') return qualifiedConceptName(target.name, target.item);
  if (target.type === 'material') return qualifiedConceptName(target.name, {
    explanation: target.item.discoveryExplanation, description: target.item.description, category: target.item.category,
  });
  return target.name;
}

export function SpriteLabModal({ onClose, embedded = false }: { onClose?: () => void; embedded?: boolean }) {
  const { materials, oddkinCollection, exportSaveData, importSaveData, setActiveTab } = useGame();
  const [craftElements, setCraftElements] = useState(readCraftElements);
  useEffect(() => {
    const reload = () => setCraftElements(readCraftElements());
    window.addEventListener(SAVE_IMPORTED_EVENT, reload);
    window.addEventListener(SAVE_CHANGED_EVENT, reload);
    return () => { window.removeEventListener(SAVE_IMPORTED_EVENT, reload); window.removeEventListener(SAVE_CHANGED_EVENT, reload); };
  }, []);
  const [uploading, setUploading] = useState(false);
  const [artStyle, setArtStyle] = useState<SpriteArtStyle>(DEFAULT_SPRITE_ART_STYLE);
  const [stylePreview, setStylePreview] = useState<{ target: LabDisplayItem; sprite: string; style: SpriteArtStyle } | null>(null);
  const [artworkEntries, setArtworkEntries] = useState(artworkQueueEntries);
  useEffect(() => {
    const update = () => setArtworkEntries(artworkQueueEntries());
    window.addEventListener(ARTWORK_QUEUE_EVENT, update);
    return () => window.removeEventListener(ARTWORK_QUEUE_EVENT, update);
  }, []);

  const latest = useRef({ exportSaveData, importSaveData });
  latest.current = { exportSaveData, importSaveData };
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'craft' | 'material' | 'oddkin'>('all');
  // Mount thumbnails in batches, not hundreds of SVG/PNG decoders at once.
  // Large all-at-once galleries exhaust Android WebView image memory.
  const [galleryLimit, setGalleryLimit] = useState(72);
  const galleryMoreRef = useRef<HTMLButtonElement>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const rerollNonce = useRef(0);
  const uploadRef = useRef<HTMLInputElement>(null);
  const pendingUploadTarget = useRef<LabDisplayItem | null>(null);

  // Deduplicate by concept rather than creating separate Craft/Material cards.
  // Keep this projection independent of the search query so typing doesn't
  // rerender hundreds of procedural sprites or change source records.
  const catalog = useMemo(
    () => buildSpriteCatalog(craftElements, materials, oddkinCollection, isProceduralDefault),
    [craftElements, materials, oddkinCollection],
  );
  const items = useMemo<LabDisplayItem[]>(() => {
    const normalizedQuery = discoveryIdentity(query);
    return catalog.flatMap(entry => {
      if (filter !== 'all' && !entry.sources.includes(filter)) return [];
      if (normalizedQuery && !discoveryIdentity(entry.name).includes(normalizedQuery)) return [];
      const target: LabItem | undefined =
        filter === 'material' && entry.material
          ? { type: 'material', id: entry.material.id, name: entry.name, sprite: entry.material.customSpriteUrl, item: entry.material }
        : filter === 'oddkin' && entry.oddkin
          ? { type: 'oddkin', id: entry.oddkin.speciesId, name: entry.name, sprite: entry.oddkin.customSpriteUrl, item: entry.oddkin }
        : entry.craft
          ? { type: 'craft', id: entry.craft.id, name: entry.name, sprite: entry.craft.customSpriteUrl, item: entry.craft }
        : entry.material
          ? { type: 'material', id: entry.material.id, name: entry.name, sprite: entry.material.customSpriteUrl, item: entry.material }
        : entry.oddkin
          ? { type: 'oddkin', id: entry.oddkin.speciesId, name: entry.name, sprite: entry.oddkin.customSpriteUrl, item: entry.oddkin }
        : undefined;
      return target ? [{ ...target, catalogKey: entry.key, sourceTypes: entry.sources, sharedSprite: entry.sprite }] : [];
    });
  }, [catalog, query, filter]);

  useEffect(() => {
    if (galleryLimit >= items.length || typeof IntersectionObserver === 'undefined') return;
    const node = galleryMoreRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setGalleryLimit(count => Math.min(count + 72, items.length));
      }
    }, { rootMargin: '240px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [galleryLimit, items.length]);

  // Combine live Foundry materials with Craft without changing either save.
  // Do not count a known procedural Foundry placeholder as saved AI artwork.
  const inventoryElements = useMemo(
    () => spriteLabInventoryElements(craftElements, materials, generateMaterialSprite),
    [craftElements, materials],
  );

  const selected = useMemo(
    () => items.find(item => item.catalogKey === selectedKey) || items[0] || null,
    [items, selectedKey]
  );

  // Show whether the preview is actual saved artwork or just a temporary
  // offline placeholder. The old "LIVE PREVIEW" label was misleading.
  useEffect(() => { setStylePreview(null); }, [selected?.catalogKey]);
  const [savedPreview, setSavedPreview] = useState(false);
  const [previewChecked, setPreviewChecked] = useState(false);
  useEffect(() => {
    let disposed = false;
    const refresh = () => {
      if (!selected || selected.type === 'oddkin' || selected.sharedSprite) {
        setSavedPreview(false);
        setPreviewChecked(true);
        return;
      }
      void getElementEmoji(selected.name, false, '', false)
        .then(sprite => { if (!disposed) { setSavedPreview(Boolean(sprite)); setPreviewChecked(true); } })
        .catch(() => { if (!disposed) { setSavedPreview(false); setPreviewChecked(true); } });
    };
    setSavedPreview(false);
    setPreviewChecked(false);
    refresh();
    const onSprite = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (selected && selected.type !== 'oddkin' && key === spriteVariantKey(selected.name)) refresh();
    };
    window.addEventListener('oddkin-emoji-retry', onSprite);
    window.addEventListener(PROFILE_SPRITES_UPDATED, refresh);
    return () => {
      disposed = true;
      window.removeEventListener('oddkin-emoji-retry', onSprite);
      window.removeEventListener(PROFILE_SPRITES_UPDATED, refresh);
    };
  }, [selected?.catalogKey, selected?.name, selected?.type, selected?.sharedSprite]);

  const previewQueued = Boolean(selected && selected.type !== 'oddkin' && artworkEntries
    .some(item => item.scheduled && !item.shiny && item.name.toLowerCase() === selected.name.toLowerCase()));
  const previewLabel = selected?.sharedSprite
    ? 'SAVED SPRITE'
    : selected?.type === 'oddkin'
      ? 'ITEM PREVIEW'
      : !previewChecked
        ? 'CHECKING ARTWORK'
        : savedPreview
          ? 'SAVED SPRITE'
          : previewQueued ? 'ARTWORK QUEUED · PLACEHOLDER' : 'TEMPORARY PLACEHOLDER';

  useEffect(() => {
    const update = () => setCraftElements(readCraftElements());
    window.addEventListener(PROFILE_SPRITES_UPDATED, update);
    return () => window.removeEventListener(PROFILE_SPRITES_UPDATED, update);
  }, []);

  const persistSprite = async (target: LabDisplayItem, sprite?: string) => {
    await persistSpriteEdit(target, sprite, {
      materials,
      exportSaveData: () => latest.current.exportSaveData(),
      importSaveData: json => latest.current.importSaveData(json),
    });
    setCraftElements(readCraftElements());
    sound.playDiscoveryChime('UNCOMMON');
    setStatus(`${target.name} sprite updated across linked collection entries.`);
  };
  // Capture the actual clicked card synchronously. React state may not finish
  // updating before Android opens the native image picker.
  const chooseReplacement = (target: LabDisplayItem) => {
    if (uploading || !uploadRef.current) return;
    pendingUploadTarget.current = target;
    setSelectedKey(target.catalogKey);
    setStatus(null);
    uploadRef.current.value = '';
    uploadRef.current.click();
  };
  const freshPixelSprite = async (target: LabDisplayItem, mode: 'upgrade' | 'reroll') => {
    if (uploading) return;
    setUploading(true);
    rerollNonce.current += 1;
    const variation = `${mode}-${Date.now().toString(36)}-${rerollNonce.current}`;
    setStatus(mode === 'reroll' ? 'Generating a fresh sprite…' : 'Rebuilding this sprite in the default style…');
    try {
      const subject = artSubject(target);
      const sprite = subject === target.name
        ? await upgradeElementEmoji(target.name, variation)
        : await getElementEmoji(subject, true, variation, true, false, DEFAULT_SPRITE_ART_STYLE, true);
      // The generated art must become the selected item's active sprite. Previously
      // it only updated the hidden cache, so any existing custom/procedural sprite
      // kept winning and made both buttons appear broken.
      await persistSprite(target, sprite);
      setStatus(mode === 'reroll'
        ? `${target.name} rerolled with fresh artwork.`
        : `${target.name} upgraded with new artwork.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Sprite generation failed.');
    } finally {
      setUploading(false);
    }
  };

  const previewOriginal = async (target: LabDisplayItem) => {
    if (uploading) return;
    setUploading(true);
    setStylePreview(null);
    try {
      const sprite = await loadArcadeOriginal(artSubject(target));
      setStylePreview({ target, sprite, style: 'arcade' });
      setStatus('Original artwork ready. Apply to save it or cancel to keep your sprite.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Original artwork unavailable.');
    } finally { setUploading(false); }
  };

  const previewStyle = async (target: LabDisplayItem) => {
    if (uploading) return;
    setUploading(true);
    setStylePreview(null);
    const style = artStyle;
    setStatus(`Generating ${SPRITE_ART_STYLES[style].label} preview for ${target.name}…`);
    try {
      const variation = `style-${Date.now().toString(36)}-${++rerollNonce.current}`;
      const sprite = await getElementEmoji(artSubject(target), true, variation, true, false, style, true);
      setStylePreview({ target, sprite, style });
      setStatus('Preview ready. Apply it to replace the current artwork, or cancel.');
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Style generation failed.'); }
    finally { setUploading(false); }
  };
  const previewMaskRepair = async (target: LabDisplayItem) => {
    if(uploading)return;
    setUploading(true);setStylePreview(null);setStatus('Removing magenta mask locally…');
    try {
      const source=await resolveSpriteSource(target.sharedSprite||target.sprite)
        || await getElementEmoji(target.name,false,'',false);
      if(!source)throw new Error('No saved sprite is available to repair.');
      const sprite=await cleanSavedSpriteMask(source);
      setStylePreview({target,sprite,style:artStyle});
      setStatus('Transparent repair ready. Apply to save, or cancel to keep the original. No AI credits used.');
    } catch(error){setStatus(error instanceof Error?error.message:'Mask repair failed.');}
    finally{setUploading(false);}
  };
  const applyStyle = async () => {
    if (!stylePreview || uploading) return;
    setUploading(true);
    try { await persistSprite(stylePreview.target, stylePreview.sprite); setStylePreview(null); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save the new style.'); }
    finally { setUploading(false); }
  };

  const retryMissingArt = async (target: LabDisplayItem) => {
    if (uploading) return;
    setUploading(true);
    setStatus(`Checking cached artwork and requesting an AI sprite for ${target.name}…`);
    try {
      const subject = artSubject(target);
      const art = await retryElementEmoji(subject);
      if (!art) throw new Error('No sprite was returned. Please try again later.');
      if (subject !== target.name) await persistSprite(target, art);
      clearFinishedArtwork(target.name);
      setStatus(`${target.name} artwork is ready and saved to your sprite cache.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The AI image service is unavailable right now.');
    } finally {
      setUploading(false);
    }
  };

  const reroll = (target: LabDisplayItem) => freshPixelSprite(target, 'reroll');

  const restoreDefault = async (target: LabDisplayItem) => {
    try {
      if (target.type === 'craft') { await persistSprite(target); setStatus(`${target.name} restored to its saved unique emoji.`); return; }
      const sprite = target.type === 'material'
        ? generateMaterialSprite(target.item)
        : generateOddkinSprite(target.item, { isChroma: target.item.isChromaActive });
      await persistSprite(target, sprite);
      setStatus(`${target.name} restored to its default artwork.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not restore the sprite.');
    }
  };

  const uploadCustom = async (file: File | undefined) => {
    const target = pendingUploadTarget.current ?? selected;
    if (!file || !target || uploading) return;
    setUploading(true);
    try {
      const sprite = await fileToSprite(file);
      await persistSprite(target, sprite);
      setStatus(`${target.name} now uses your custom sprite across Collection and Sprites.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Custom sprite upload failed.');
    } finally {
      pendingUploadTarget.current = null;
      setUploading(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  };

  return (
    <div className={embedded ? 'boop-sprite-lab' : 'boop-lab-overlay'} onClick={embedded ? undefined : onClose}>
      <section className="boop-lab-content" onClick={event => event.stopPropagation()} aria-label="Sprite studio">
        <div className="boop-screen-intro"><div><h1>Make it yours.</h1><p>Bring your own art into your collection.</p></div>{!embedded && <button className="boop-secondary" aria-label="Close Sprite Lab" onClick={onClose}><X size={20} /></button>}</div>
        <div className="boop-lab-layout">
          <aside className="boop-sprite-editor">
            {selected ? <>
              <div className="boop-sprite-preview"><span className="boop-preview-tag">{previewLabel}</span><ZoomedLabSprite target={selected}/></div>
              {selected.type !== 'oddkin' && previewChecked && !selected.sharedSprite && !savedPreview && <p className="boop-preview-notice" role="status">
                This is a temporary offline icon, not finished AI artwork. Its unique sprite still needs generating.
              </p>}
              <div className="boop-sprite-identity"><h2>{selected.name}</h2>{selected.sourceTypes.map(source => <span key={source} className="boop-category-tag">{source === 'craft' ? 'Craft' : source === 'material' ? 'Material' : 'Oddkin'}</span>)}<span className="boop-category-tag">Your collection</span></div>
              <div className="boop-sprite-actions"><button className="boop-primary" disabled={uploading} onClick={() => chooseReplacement(selected)}><Upload size={18} />Replace sprite</button><button className="boop-secondary" disabled={uploading} onClick={() => void reroll(selected)}><RefreshCw size={18} />{uploading ? 'Working…' : 'Reroll sprite'}</button></div>
              <div className="boop-artwork-settings" style={{display:'grid',gap:8}}>
                <label htmlFor="boop-art-style">Change art style</label>
                <select id="boop-art-style" value={artStyle} disabled={uploading} onChange={event => { setArtStyle(event.target.value as SpriteArtStyle); setStylePreview(null); }} className="boop-secondary" style={{width:'100%',minHeight:44}}>{[false,true].map(pixel => <optgroup key={String(pixel)} label={pixel?'Pixel art styles':'Smooth 3D styles'}>{(Object.keys(SPRITE_ART_STYLES) as SpriteArtStyle[]).filter(style=>isPixelSpriteStyle(style)===pixel).map(style => <option key={style} value={style}>{SPRITE_ART_STYLES[style].label}</option>)}</optgroup>)}</select>
                {artStyle === 'arcade' && selected.type !== 'oddkin' && arcadeOriginal(artSubject(selected)) &&
                  <button type="button" className="boop-secondary" disabled={uploading} onClick={() => void previewOriginal(selected)}>Preview original art (free)</button>}
                <small>{SPRITE_ART_STYLES[artStyle].description} · Uses one image generation request.</small>
                <button type="button" className="boop-primary" disabled={uploading} onClick={() => void previewStyle(selected)}><Sparkles size={16}/>Preview new style</button>
                <button type="button" className="boop-secondary" disabled={uploading} onClick={()=>void previewMaskRepair(selected)}>Remove magenta mask (free)</button>
                {stylePreview?.target.catalogKey === selected.catalogKey && <div style={{display:'grid',gap:8}}><img className="boop-style-preview-sprite" src={stylePreview.sprite} alt={`${selected.name} in ${SPRITE_ART_STYLES[stylePreview.style].label} style`} style={{width:'100%',height:160,objectFit:'contain',imageRendering:isPixelSpriteStyle(stylePreview.style)?'pixelated':'auto'}}/><div className="boop-sprite-actions"><button type="button" className="boop-primary" disabled={uploading} onClick={() => void applyStyle()}>Apply style</button><button type="button" className="boop-secondary" disabled={uploading} onClick={() => {setStylePreview(null);setStatus('Original artwork kept.');}}>Cancel</button></div></div>}
              </div>
              <input ref={uploadRef} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" onChange={event => void uploadCustom(event.target.files?.[0])} />
              <div className="boop-artwork-settings"><div><span>Sprite quality</span><strong>High</strong></div><div><span>Upload formats</span><strong>PNG · WebP · JPG</strong></div><div><span>Collection storage</span><strong>Saved automatically</strong></div></div>
              <div className="boop-sprite-tools"><button disabled={uploading} onClick={() => void freshPixelSprite(selected, 'upgrade')}><Sparkles size={16} />Upgrade artwork</button><button disabled={uploading} onClick={() => void restoreDefault(selected)}><RotateCcw size={16} />Restore default</button>{selected.type !== 'oddkin' && <button disabled={uploading} onClick={() => void retryMissingArt(selected)}>Retry missing art</button>}</div>
              <p className="boop-library-caption">Uploads and rerolls save as you go. Open your profile to manage cloud backups.</p>
              {status && <div className="boop-notice" role="status" aria-live="polite">{status}</div>}
              {embedded && <button className="boop-primary boop-explore" onClick={() => setActiveTab('archive')}>View collection →</button>}
            </> : <div className="boop-empty"><ImagePlus size={36} /><h2>{catalog.length?'No matching sprite':'Your art starts here.'}</h2><p>{catalog.length?'Try another search or filter. Your collection is unchanged.':'Craft a discovery, then give it your own sprite.'}</p></div>}
          </aside>
          <div className="boop-sprite-picker">
            <div className="boop-section-heading"><h2>Choose a discovery</h2><small>{items.length} unique discoveries · {catalog.length} total</small></div>
            <label className="boop-search"><Search size={18} /><input value={query} onChange={event => { setQuery(event.target.value); setGalleryLimit(72); }} aria-label="Search sprites" placeholder="Search discoveries…" /></label>
            <div className="boop-pills" aria-label="Sprite category">{(['all', 'craft', 'material', 'oddkin'] as const).map(value => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setGalleryLimit(72); }}>{value === 'all' ? 'All' : value === 'craft' ? 'Craft' : value === 'material' ? 'Matter' : 'Oddkin'}</button>)}</div>
            <MissingSpritesList elements={inventoryElements} onSelect={id => {
              const entry = inventoryElements.find(item => item.id === id);
              if (!entry) return;
              setFilter('all');
              setQuery(entry.name);
              setGalleryLimit(72);
              setSelectedKey(`concept:${discoveryIdentity(entry.name)}`);
              setStatus(null);
            }} />
            <p className="boop-library-caption">Showing {Math.min(items.length, galleryLimit)} of {items.length} · Newest discoveries first. Search finds the entire collection.</p>
            <div className="boop-sprite-picker-grid">{items.slice(0, galleryLimit).map(item => {
              const key = item.catalogKey;
              return <div className="boop-sprite-grid-cell" key={key}>
                <button type="button" className="boop-sprite-card" disabled={uploading} aria-pressed={selected?.catalogKey === key}
                  onClick={() => { sound.playClick(); setSelectedKey(key); setStatus(null); }}>
                  <LabSprite target={item} className="boop-picker-sprite" /><strong>{item.name}</strong><small>{item.sourceTypes.join(' · ')}</small>
                </button>
                <button type="button" className="boop-sprite-quick-replace" aria-label={`Replace sprite for ${item.name}`}
                  disabled={uploading} onClick={() => chooseReplacement(item)}><Upload size={13}/> Replace</button>
              </div>;
            })}</div>
            {items.length > galleryLimit && (
              <button ref={galleryMoreRef} type="button" className="boop-secondary"
                onClick={() => setGalleryLimit(count => Math.min(count + 72, items.length))}>
                Show more sprites · {items.length - galleryLimit} remaining
              </button>
            )}
            {!items.length && <p className="boop-empty">No matching discoveries. Try another filter.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}



// Enlarges just the displayed preview, never the underlying downloaded/saved
// PNG. Transparent padding in a user sprite must not waste the whole preview.
// Pixel nearest-neighbour scaling preserves crisp sprite outlines on Android.
function ZoomedLabSprite({target}:{target:LabDisplayItem}) {
  const [zoom,setZoom]=useState({scale:1,x:0,y:0});
  useEffect(()=>setZoom({scale:1,x:0,y:0}),[target.catalogKey]);
  const onImageLoaded=(event: React.SyntheticEvent<HTMLDivElement>)=>{
    const image=event.target as HTMLImageElement;
    if(image.tagName!=='IMG'||!image.naturalWidth||!image.naturalHeight)return;
    try{
      const width=Math.min(256,image.naturalWidth);
      const height=Math.min(256,image.naturalHeight);
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      if(!ctx)return;
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(image,0,0,width,height);
      const pixels=ctx.getImageData(0,0,width,height);
      const b=alphaBounds(pixels.data,width,height);
      if(!b)return;
      const boxSize=190,targetSize=158;
      // Images without transparency are left as ordinary contain previews.
      const fraction=Math.max(b.width/width,b.height/height);
      const scale=fraction<.92?Math.max(1,Math.min(3.4,targetSize/(boxSize*fraction))):1;
      const cx=(b.left+b.right+1)/2/width*boxSize;
      const cy=(b.top+b.bottom+1)/2/height*boxSize;
      const x=Math.round((boxSize/2-cx)*scale);
      const y=Math.round((boxSize/2-cy)*scale);
      setZoom(before=>before.scale===scale&&before.x===x&&before.y===y?before:{scale,x,y});
    } catch {
      // Cross-origin remote art can taint canvas; show its original image safely.
      setZoom(before=>before.scale===1&&before.x===0&&before.y===0?before:{scale:1,x:0,y:0});
    }
  };
  return <div className="boop-preview-viewport" onLoadCapture={onImageLoaded}>
    <div className="boop-preview-zoom" style={{transform:`scale(var(--sprite-lab-display-scale, 1)) translate(${zoom.x}px,${zoom.y}px) scale(${zoom.scale})`}}>
      <LabSprite target={target} className="boop-editor-sprite"/>
    </div>
  </div>;
}


function LabSprite({ target, className }: { target: LabDisplayItem; className: string }) {
  // A single concept image is shared by its Craft and Foundry versions.
  if (target.type === 'material' && !target.sharedSprite) {
    return <MaterialSprite material={target.item} className={className} alt={target.name} />;
  }
  if (target.type !== 'oddkin') {
    return <ElementSprite name={target.name} category={target.item.category} custom={target.sharedSprite} fallback={target.type === 'craft' ? target.item.emoji : undefined} className={className} alt={target.name} />;
  }
  return <SpriteImage src={target.sharedSprite} alt={target.name} data-living-motion="creature" className={`${className} object-contain pixelated`} />;
}
