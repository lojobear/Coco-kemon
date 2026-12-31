import { displayConceptName } from '../lib/conceptMeaning';
import { StudioShop } from './StudioShop';
import { ElementValueBadge, ElementValuePanel, WalletBalance } from './ElementValue';
import { elementValue, buildCollectionValueBook, type CollectionValueBook } from '../lib/elementValue';
import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { discoveryIdentity, searchableText } from '../lib/unifiedCollection';
import { buildCollectionCategoryIndex, indexedCategory, collectionCategoryCounts } from '../lib/collectionCategories';
import { mergeSharedDiscoveries } from '../lib/sharedDiscoveries';
import { isProceduralDefault } from './ElementSprite';
import { BookOpen, Search, Sparkles, GalleryVerticalEnd, LayoutGrid, ChevronRight, ArrowLeft, X, Lock, Plus, Trash2, Share2, Check, Star, GitBranch, Trophy, Shuffle, Upload, Compass } from 'lucide-react';
import type { InfiniteElement } from '../lib/infiniteCraftData';
import { useGame } from '../lib/gameStore';
import { readCraftElements, readCollectorRoom, saveCollectorRoom, SAVE_CHANGED_EVENT, SAVE_IMPORTED_EVENT } from '../lib/saveData';
import { availableVariants, evolutionFor, type CollectorVariant, type FrameStyle, type TrophyRoom, type RoomTheme, SHINY_ODDS, CELESTIAL_ODDS } from '../lib/collectorData';
import { normalizeElementStats } from '../lib/elementStats';
import { rarityInfo, rarityChanceLabel, rarityRank, HOLO_ODDS, GLITCH_ODDS } from '../lib/rarity';
import { RarityBadges } from './RarityBadges';
import { CraftSprite, CraftSprites } from './CraftSprite';
import { exportTrophyPostcard } from '../lib/trophyPostcard';
import { queueMissingArtwork } from '../lib/artworkQueue';
import { buildCollectionPassport, passportTotals } from '../lib/collectionPassport';
import { buildDiscoveryFamily } from '../lib/discoveryFamily';
import { fileToSprite, persistSpriteEdit } from '../lib/customSpriteUpload';
import type { Material, Oddkin } from '../types';
import { ExplorerQuests } from './ExplorerQuests';
import './sprite-turntable.css';

const SpriteTurntable = lazy(() => import('./SpriteTurntable'));
const LegacyArchive = lazy(() => import('./ArchiveView').then(m=>({default:m.ArchiveView})));
type AlbumTab = 'album'|'sets'|'quests'|'room'|'foundry';

const TROPHY_SLOT_DRAG_TYPE = 'application/x-boop-trophy-slot';

const COLLECTOR_VARIANT_LABELS: Record<CollectorVariant, string> = {
  normal: 'Standard',
  shiny: '✦ Shiny',
  celestial: '✶ Celestial',
  holo: '◈ Holo',
  glitch: '⟡ Glitch',
};
const STICKER_PAGE_SIZE = 72;
const TROPHY_PICKER_PAGE_SIZE = 48;
type AlbumFilter = 'all'|'shiny'|'celestial'|'holo'|'glitch'|'legendary'|'evolved';

function CollectibleArt({ item, variant = 'normal', animateStarter = false }: {item: InfiniteElement; variant?: CollectorVariant; animateStarter?: boolean}) {
  return <span className={`boop-album-art boop-album-art--${variant} boop-album-art--evolution-${evolutionFor(item).level}`}>
    <CraftSprite name={item.name} emoji={item.emoji} category={item.category} isShiny={variant==='shiny'} idle={false} animateStarter={animateStarter&&variant==='normal'}/>
    {variant!=='normal' && <i aria-hidden="true">{variant==='celestial'?'✶':variant==='holo'?'◈':variant==='glitch'?'⟡':'✦'}</i>}
  </span>;
}
function CollectorCard({item,index,onOpen,onReplace,uploading=false,valueBook}: {
  key?:string;item:InfiniteElement;index:number;onOpen:()=>void;onReplace:()=>void;uploading?:boolean;valueBook?:CollectionValueBook
}) {
  const evo=evolutionFor(item);
  const variant = elementValue(item,'best',valueBook).variant;
  return <div className="boop-sticker-entry"><button className={`boop-sticker-card is-${variant}`} type="button" data-collection-id={item.id} onClick={onOpen} aria-label={`Inspect collectible ${displayConceptName(item)}`}>
    <span className="boop-sticker-index">#{String(index+1).padStart(3,'0')}</span>
    <CollectibleArt item={item} variant={variant}/>
    <span className="boop-sticker-name">{displayConceptName(item)}</span>
    <span className="boop-sticker-footer"><small>{evo.tier.marker} {evo.tier.name}</small></span>
    <RarityBadges item={item} compact/>
    <ElementValueBadge element={item} variant={variant} valueBook={valueBook}/>
  </button>
    <button type="button" className="boop-sticker-replace" disabled={uploading} onClick={onReplace}
      aria-label={`Replace sprite for ${item.name}`}><Upload size={13}/> Replace sprite</button>
  </div>;
}
export function CollectionAlbum({
  initialSearch='', inspectedItem, onCloseInspect,
}:{
  initialSearch?:string;
  inspectedItem:{type:'material'|'oddkin';item:Material|Oddkin}|null;
  onCloseInspect:()=>void;
}) {
  const [elements,setElements]=useState<InfiniteElement[]>(readCraftElements);
  const [room,setRoom]=useState<TrophyRoom>(readCollectorRoom);
  const [tab,setTab]=useState<AlbumTab>('album');
  const [query,setQuery]=useState(initialSearch);
  const [filter,setFilter]=useState<AlbumFilter>('all');
  const [passportFilter,setPassportFilter]=useState<'all'|'incomplete'|'completed'|'unstarted'>('all');
  const [passportSearch,setPassportSearch]=useState('');
  const [passportSort,setPassportSort]=useState<'book'|'closest'>('book');
  const [categoryFilter,setCategoryFilter]=useState('all');
  const [sort,setSort]=useState<'recent'|'az'|'crafted'|'value'|'category'>('recent');
  const [visible,setVisible]=useState(STICKER_PAGE_SIZE);
  const albumPage=useRef<HTMLElement>(null);
  const nextStickerToFocus=useRef<string|null>(null);
  const [selected,setSelected]=useState<InfiniteElement|null>(null);
  const detailsDialog=useRef<HTMLDialogElement>(null);
  const detailsClose=useRef<HTMLButtonElement>(null);
  const [viewVariant,setViewVariant]=useState<CollectorVariant>('normal');
  const [slotPicker,setSlotPicker]=useState<number|null>(null);
  const [pickerSearch,setPickerSearch]=useState('');
  const [pickerLimit,setPickerLimit]=useState(TROPHY_PICKER_PAGE_SIZE);
  const pickerGrid=useRef<HTMLDivElement>(null);
  const [frame,setFrame]=useState<FrameStyle>('classic');
  const [galleryNotice,setGalleryNotice]=useState('');
  const [exporting,setExporting]=useState(false);
  const [repairingArt,setRepairingArt]=useState(false);
  const [repairStatus,setRepairStatus]=useState('');
  const [spriteUploading,setSpriteUploading]=useState(false);
  const [spriteUploadStatus,setSpriteUploadStatus]=useState('');
  const spriteUploadRef=useRef<HTMLInputElement>(null);
  const spinSource = useRef<HTMLDivElement>(null);
  const [spinTarget, setSpinTarget] = useState<{id: string; variant: CollectorVariant; image: HTMLImageElement | null} | null>(null);
  const pendingSpriteTarget=useRef<{id:string;name:string}|null>(null);
  const {setActiveTab, materials, oddkinCollection, exportSaveData, importSaveData}=useGame();
  // Recover real Foundry art for an older Craft discovery lacking a sprite.
  // This is a read-only projection: no recipe, uploaded image or save changes.
  const materialArtwork = useMemo(() => {
    const byName = new Map<string, string>();
    for (const material of materials) {
      if (!material.customSpriteUrl || isProceduralDefault(material)) continue;
      byName.set(discoveryIdentity(material.displayName), material.customSpriteUrl);
    }
    return byName;
  }, [materials]);
  const shared=useMemo(()=>mergeSharedDiscoveries(elements,materials,oddkinCollection),[elements,materials,oddkinCollection]);

  const hasSelectedItem = selected !== null;
  useLayoutEffect(() => {
    const dialog = detailsDialog.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    detailsClose.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [hasSelectedItem]);

  useEffect(() => {
    const handleBack = (event: Event) => {
      if (!detailsDialog.current?.open) return;
      event.stopImmediatePropagation();
      setSelected(null);
    };
    window.addEventListener('boop-native-back', handleBack, true);
    return () => window.removeEventListener('boop-native-back', handleBack, true);
  }, []);

  useEffect(()=>setQuery(initialSearch),[initialSearch]);
  useEffect(()=>{
    const refresh=()=>{setElements(readCraftElements());setRoom(readCollectorRoom());};
    window.addEventListener(SAVE_CHANGED_EVENT,refresh);
    window.addEventListener(SAVE_IMPORTED_EVENT,refresh);
    return()=>{window.removeEventListener(SAVE_CHANGED_EVENT,refresh);window.removeEventListener(SAVE_IMPORTED_EVENT,refresh);};
  },[]);
  useEffect(()=>{
    const open=()=>{setTab('room');setSlotPicker(null);};
    // The archive is lazily loaded. Remember profile-navigation requests until
    // the Collection screen has actually mounted, not just for 80ms.
    if(sessionStorage.getItem('boop-open-trophy-room')==='1'){
      sessionStorage.removeItem('boop-open-trophy-room');
      open();
    }
    window.addEventListener('boop-open-trophy-room',open);
    return()=>window.removeEventListener('boop-open-trophy-room',open);
  },[]);
  const catalog=useMemo<InfiniteElement[]>(()=>{
    const seen=new Set<string>();
    return shared.filter(el=>{
      const key=el?.name ? discoveryIdentity(el.name) : undefined;
      if(!key||seen.has(key))return false;
      seen.add(key);return true;
    }).map(item => {
      const linked = !item.customSpriteUrl ? materialArtwork.get(discoveryIdentity(item.name)) : undefined;
      return normalizeElementStats({ ...item, ...(linked ? { customSpriteUrl: linked } : {}) });
    });
  },[shared,materialArtwork]);
  const categoryIndex=useMemo(()=>buildCollectionCategoryIndex(catalog),[catalog]);
  const valueBook=useMemo(()=>buildCollectionValueBook(shared),[shared]);
  const byName=useMemo(()=>new Map<string,InfiniteElement>(catalog.map(e=>[discoveryIdentity(e.name),e] as [string,InfiniteElement])),[catalog]);
  const passport=useMemo(()=>buildCollectionPassport(catalog),[catalog]);
  const passportStats=useMemo(()=>passportTotals(passport),[passport]);
  const passportQuery = searchableText(passportSearch);
  const pickerQuery = searchableText(pickerSearch);
  const pickerMatches = slotPicker===null ? [] : catalog.filter(item=>searchableText(item.name).includes(pickerQuery));
  const filteredPages = passport.filter(page => {
    if (passportFilter === 'incomplete' && (page.complete || !page.count)) return false;
    if (passportFilter === 'completed' && !page.complete) return false;
    if (passportFilter === 'unstarted' && page.count) return false;
    return !passportQuery || [page.title, page.subtitle, ...page.names].some(text => searchableText(text).includes(passportQuery));
  });
  if (passportSort === 'closest') {
    filteredPages.sort((a, b) => Number(a.complete) - Number(b.complete) || b.percent - a.percent);
  }
  const family=useMemo(()=>selected?buildDiscoveryFamily(selected.name,catalog):null,[selected,catalog]);
  const custom=useMemo(()=>new Map(catalog.flatMap(e=>e.customSpriteUrl
    ? [[e.name.toLowerCase(),e.customSpriteUrl] as const]:[])),[catalog]);
  const shown=useMemo<InfiniteElement[]>(()=>{
    const q=searchableText(query);
    const list=catalog.filter(e=>(!q||searchableText(displayConceptName(e)).includes(q)||
      searchableText(e.connection ?? '').includes(q)||searchableText(indexedCategory(e,categoryIndex)).includes(q)) && (categoryFilter==='all' || indexedCategory(e,categoryIndex)===categoryFilter) && (filter==='all'||
      (filter==='shiny'&&availableVariants(e).includes('shiny'))||
      (filter==='celestial'&&Boolean(e.unlockedCelestial))||
      (filter==='holo'&&Boolean(e.unlockedHolo))||
      (filter==='glitch'&&Boolean(e.unlockedGlitch))||
      (filter==='legendary'&&rarityRank(e.rarityTier)>=rarityRank('legendary'))||
      (filter==='evolved'&&evolutionFor(e).level>0)));
    if(sort==='az'||sort==='category')list.sort((a,b)=>a.name.localeCompare(b.name));
    else if(sort==='value')list.sort((a,b)=>elementValue(b,'best',valueBook).coins-elementValue(a,'best',valueBook).coins || a.name.localeCompare(b.name));
    else if(sort==='crafted')list.sort((a,b)=>(b.craftCount||0)-(a.craftCount||0));
    else list.sort((a,b)=>(b.discoveredAt||0)-(a.discoveredAt||0));
    return list;
  },[catalog,query,sort,filter,categoryFilter,valueBook,categoryIndex]);
  const categoryCounts=useMemo(()=>collectionCategoryCounts(catalog,categoryIndex),[catalog,categoryIndex]);
  const visibleGroups=useMemo(()=>{
    if (sort !== 'category') return [{ name: sort === 'recent' ? 'Newest discoveries' : sort === 'az' ? 'Name A–Z' : sort === 'crafted' ? 'Most crafted' : 'By guide value', count: shown.length, items: shown.slice(0, visible) }];
    const grouped = new Map<string, { name: string; count: number; items: InfiniteElement[] }>();
    shown.forEach((item, index) => {
      const name = indexedCategory(item, categoryIndex);
      let group = grouped.get(name);
      if (!group) {
        group = { name, count: 0, items: [] };
        grouped.set(name, group);
      }
      group.count++;
      if (index < visible) group.items.push(item);
    });
    return categoryCounts.flatMap(({ name }) => {
      const group = grouped.get(name);
      return group?.items.length ? [group] : [];
    });
  },[shown,visible,categoryCounts,sort,categoryIndex]);
  useEffect(()=>setVisible(STICKER_PAGE_SIZE),[query,sort,filter,categoryFilter]);
  useLayoutEffect(()=>{
    const id=nextStickerToFocus.current;
    nextStickerToFocus.current=null;
    if(id===null)return;
    albumPage.current?.querySelector<HTMLButtonElement>(`button[data-collection-id="${CSS.escape(id)}"]`)?.focus();
  },[visible]);
  useEffect(()=>{
    if(categoryFilter!=='all' && !categoryCounts.some(entry=>entry.name===categoryFilter))setCategoryFilter('all');
  },[categoryCounts,categoryFilter]);
  const shinyCount=catalog.filter(e=>availableVariants(e).includes('shiny')).length;
  const celestialCount=catalog.filter(e=>Boolean(e.unlockedCelestial)).length;
  const holoCount=catalog.filter(e=>Boolean(e.unlockedHolo)).length;
  const glitchCount=catalog.filter(e=>Boolean(e.unlockedGlitch)).length;
  const legendaryCount=catalog.filter(e=>rarityRank(e.rarityTier)>=rarityRank('legendary')).length;
  const evolvedCount=catalog.filter(e=>evolutionFor(e).level>0).length;

  const repairMissing=async()=>{
    if(repairingArt)return;
    setRepairingArt(true);setRepairStatus('Checking saved sprites without generating new images…');
    try {
      const result=await queueMissingArtwork(catalog,5);
      setRepairStatus(result.queued
        ? `Queued ${result.queued} missing ${result.queued===1?'sprite':'sprites'} (checked ${result.checked}). Check again for more.`
        : `Checked ${result.checked} sprite ${result.checked===1?'entry':'entries'}; none newly queued.`);
    }catch {
      setRepairStatus('Could not inspect some saved artwork. Your collection is unchanged.');
    }finally{setRepairingArt(false);}
  };
  // Remember the clicked collectible before Android's native file picker
  // opens, so an unrelated gallery selection cannot redirect the upload.
  const openSpritePicker=(item:InfiniteElement)=>{
    if(spriteUploading || !spriteUploadRef.current)return;
    pendingSpriteTarget.current={id:item.id,name:item.name};
    setSpriteUploadStatus('');
    spriteUploadRef.current.value='';
    spriteUploadRef.current.click();
  };
  const replaceCollectionSprite=async(file:File|undefined)=>{
    const target=pendingSpriteTarget.current;
    if(!file || !target || spriteUploading)return;
    setSpriteUploading(true);
    setSpriteUploadStatus(`Replacing ${target.name}'s artwork…`);
    try{
      const sprite=await fileToSprite(file);
      await persistSpriteEdit({type:'craft',id:target.id,name:target.name},sprite,{
        materials,exportSaveData,importSaveData,
      });
      const updated=[...readCraftElements()];
      setElements(updated);
      const replacement=updated.find(item=>discoveryIdentity(item.name)===discoveryIdentity(target.name));
      if(replacement)setSelected(previous=>previous&&discoveryIdentity(previous.name)===discoveryIdentity(target.name)?normalizeElementStats(replacement):previous);
      setSpriteUploadStatus(`${target.name} sprite replaced in Collection, Sprites and linked Foundry entries.`);
    }catch(error){
      setSpriteUploadStatus(error instanceof Error?error.message:'Could not replace the sprite. Your existing artwork was kept.');
    }finally{
      setSpriteUploading(false);
      pendingSpriteTarget.current=null;
      if(spriteUploadRef.current)spriteUploadRef.current.value='';
    }
  };
  const openItem=(item:InfiniteElement)=>{
    setSelected(item);
    setViewVariant(elementValue(item).variant);
  };
  const persistRoom=(next:TrophyRoom)=>{
    const safe={...next,slots:next.slots.map(slot=>{
      if(!slot)return null;
      const found=byName.get(discoveryIdentity(slot.name));
      return found&&availableVariants(found).includes(slot.variant)?slot:null;
    })};
    setRoom(safe);saveCollectorRoom(safe);
  };
  const chooseSlot=(index:number)=>{
    const current=room.slots[index];
    setFrame(current?.frame||'classic');
    setViewVariant(current?.variant||'normal');
    setPickerSearch('');
    setPickerLimit(TROPHY_PICKER_PAGE_SIZE);
    setSlotPicker(index);
  };
  const showMoreTrophies=()=>{
    setPickerLimit(limit=>limit+TROPHY_PICKER_PAGE_SIZE);
    requestAnimationFrame(()=>{
      pickerGrid.current?.children.item(pickerLimit)?.querySelector<HTMLButtonElement>('button')?.focus();
    });
  };
  const assign=(item:InfiniteElement,variant:CollectorVariant)=>{
    if(slotPicker===null)return;
    if(!availableVariants(item).includes(variant))return;
    const next=[...room.slots];
    next[slotPicker]={name:item.name,variant,frame};
    persistRoom({...room,slots:next});
    setSlotPicker(null);
  };
  const moveSlot=(from:number,to:number)=>{
    if(!Number.isInteger(from)||!room.slots[from]||from===to||to<0||to>=room.slots.length)return;
    const next=[...room.slots];[next[from],next[to]]=[next[to],next[from]];
    persistRoom({...room,slots:next});
  };
  const shareRoom=async()=>{
    setExporting(true);setGalleryNotice('');
    try{
      const blob=await exportTrophyPostcard(room,catalog);
      const file=new File([blob],'boop-trophy-room.png',{type:'image/png'});
      if(navigator.canShare?.({files:[file]})&&navigator.share){
        await navigator.share({title:'My Boop trophy room',files:[file]});
        setGalleryNotice('Trophy room ready to share.');
      }else{
        const url=URL.createObjectURL(blob);
        const anchor=document.createElement('a');anchor.href=url;anchor.download='boop-trophy-room.png';document.body.appendChild(anchor);anchor.click();anchor.remove();
        setTimeout(()=>URL.revokeObjectURL(url),30_000);
        setGalleryNotice('Trophy room PNG created. Share the image with friends.');
      }
    }catch(error){
      setGalleryNotice(error instanceof Error&&error.name==='AbortError'?'Sharing cancelled.':'Could not create the image on this device.');
    }finally{setExporting(false);}
  };
  const latestRecipes=(item:InfiniteElement)=>normalizeElementStats(item).recipeHistory||[];
  const descendants=(item:InfiniteElement)=>catalog.filter(e=>
    (e.recipeHistory||[]).some(r=>(r.procedure?.unary ? [r.first] : [r.first,r.second]).some(n=>n.trim().toLowerCase()===item.name.trim().toLowerCase()))).slice(0,12);

  const spinning = Boolean(selected && spinTarget?.id === selected.id && spinTarget.variant === viewVariant);
  useEffect(() => { setSpinTarget(null); }, [selected?.id, viewVariant]);
  return <CraftSprites.Provider value={custom}>
    <section ref={albumPage} className="boop-album-page">
      <header className="boop-album-header">
        <div className="boop-album-title"><span className="boop-album-mark"><BookOpen size={23}/></span>
          <div><small>YOUR PERSONAL COLLECTION</small><h1>Collection.</h1><p>A little museum of everything you've discovered.</p></div>
        </div>
        <div className="boop-collection-wallet"><span className="boop-collected-count">{catalog.length.toLocaleString()} collected</span><WalletBalance/><StudioShop/></div>
      </header>
      <input ref={spriteUploadRef} type="file" accept="image/png,image/webp,image/jpeg" className="hidden"
        aria-label="Choose replacement sprite image" onChange={event=>void replaceCollectionSprite(event.target.files?.[0])}/>
      {repairStatus&&<p className="boop-album-repair-status" role="status">{repairStatus}</p>}
      {spriteUploadStatus&&<p className="boop-album-repair-status" role="status" aria-live="polite">{spriteUploadStatus}</p>}
      <nav className="boop-album-tabs" aria-label="Collection views">
        {([{id:'album',label:'Sticker album',icon:LayoutGrid},{id:'sets',label:'Passport',icon:Sparkles},{id:'quests',label:'Quests',icon:Compass},
          {id:'room',label:'Trophy room',icon:Trophy},{id:'foundry',label:'Foundry archive',icon:GalleryVerticalEnd}] as const)
          .map(t=><button type="button" key={t.id} aria-current={tab===t.id?'page':undefined} onClick={()=>setTab(t.id)}><t.icon size={16}/>{t.label}</button>)}
      </nav>
      {tab==='album'&&<>
        <div className="boop-album-controls"><label className="boop-album-search"><Search size={18}/><input aria-label="Search collectibles" placeholder="Find a discovery…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        </div>
            <div className="boop-album-categories">
          <label htmlFor="boop-collection-category">Category
            <select id="boop-collection-category" aria-label="Collection category" value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)}>
              <option value="all">All categories ({catalog.length})</option>
              {categoryCounts.map(entry=><option key={entry.name} value={entry.name}>{entry.name} ({entry.count})</option>)}
            </select>
          </label>
          <small>{categoryCounts.length} discovered categories · New families unlock with 3 related discoveries</small>
            </div>
        <details className="boop-album-refine">
          <summary>Filters & collection tools{filter !== 'all' || categoryFilter !== 'all' ? ' · Active filters' : ''}</summary>
          <div className="boop-album-refine-content">
          <select aria-label="Sort collectibles" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="recent">Newest first</option><option value="az">Name A–Z</option><option value="crafted">Most crafted</option><option value="value">Highest value</option><option value="category">Group by category</option></select>

            <div className="boop-album-filter-row">{([{id:'all',label:'All stickers'},{id:'shiny',label:'✦ Shiny'},{id:'celestial',label:'✶ Celestial'},{id:'holo',label:'◈ Holo'},{id:'glitch',label:'⟡ Glitch'},{id:'legendary',label:'★ Legendary+'},{id:'evolved',label:'❋ Evolved'}] as const).map(f=><button key={f.id} aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
          <div className="boop-album-summary" aria-label="Collection statistics">
            <div><strong>{catalog.length.toLocaleString()}</strong><small>Collected</small></div>
            <div><strong>{shinyCount}</strong><small>Shiny forms</small></div>
            <div><strong>{celestialCount}</strong><small>Celestial</small></div>
            <div><strong>{evolvedCount}</strong><small>Evolved</small></div>
          </div>
          <p className="boop-rarity-counts">◈ Holo {holoCount} · ⟡ Glitch {glitchCount} · ★ Legendary+ {legendaryCount} · 7 rarity tiers</p>
            <div className="boop-album-header-actions">
          <button type="button" className="boop-album-outline-button" disabled={repairingArt} onClick={()=>void repairMissing()}><Sparkles size={16}/>{repairingArt?'Checking…':'Find missing art'}</button>
          <button type="button" className="boop-album-outline-button" onClick={()=>setActiveTab('infinite-craft')}><Plus size={16}/> Discover more</button>
            </div>
          </div>
        </details>
        <div className="boop-album-section-label"><span>DISCOVERY INDEX</span><small>{shown.length} stickers</small></div>
        {shown.length?<div className="boop-album-category-sections">{visibleGroups.map(group=>
          <section className="boop-album-category-section" key={group.name} aria-label={group.name}>
            <div className="boop-album-category-heading"><h3>{group.name}</h3><small>{group.count} matching</small></div>
            <div className="boop-sticker-grid">{group.items.map((item,i)=><CollectorCard key={item.id} item={item} index={i} onOpen={()=>openItem(item)} onReplace={()=>openSpritePicker(item)} uploading={spriteUploading} valueBook={valueBook}/>)}</div>
          </section>
        )}</div>
          :<div className="boop-album-empty">No stickers match these filters. Choose another category or finish.</div>}
        {shown.length>visible&&<button type="button" className="boop-album-load" onClick={event=>{
          if(event.detail===0)nextStickerToFocus.current=shown[visible]?.id??null;
          setVisible(n=>n+STICKER_PAGE_SIZE);
        }}>Show more stickers <ChevronRight size={15}/></button>}
      </>}
      {tab==='sets'&&<>
        <div className="boop-passport-header">
          <div><h2>{passportStats.total} worlds to discover</h2>
            <p>Earn bronze and silver stamps as you explore, gold for each completed set, and platinum when every sticker also has its shiny form. Existing progress counts automatically.</p></div>
          <div className="boop-passport-totals"><span><b>{passportStats.stamps}/{passportStats.total}</b>Stamped</span><span><b>{passportStats.completed}</b>Complete</span><span><b>{passportStats.platinum}</b>Platinum</span></div>
        </div>
        <div className="boop-passport-controls">
          <label className="boop-album-search"><Search size={18} /><input aria-label="Search Passport pages" placeholder="Find a page or sticker…" value={passportSearch} onChange={event => setPassportSearch(event.target.value)} /></label>
          <label className="boop-passport-sort">Sort pages
            <select value={passportSort} onChange={event => setPassportSort(event.target.value === 'closest' ? 'closest' : 'book')}>
              <option value="book">Passport order</option>
              <option value="closest">Closest to gold</option>
            </select>
          </label>
        </div>
        <div className="boop-passport-filters" role="group" aria-label="Filter passport pages">
          {([{id:'all',label:'All pages'},{id:'incomplete',label:'In progress'},{id:'unstarted',label:'Unstarted'},{id:'completed',label:'Completed'}] as const).map(item=>
            <button key={item.id} type="button" aria-pressed={passportFilter===item.id} onClick={()=>setPassportFilter(item.id)}>{item.label}</button>)}
        </div>
        {!filteredPages.length && <p className="boop-album-empty" role="status">No Passport pages match.</p>}
        <div className="boop-album-set-list">{filteredPages.map(page => (
          <section className="boop-album-set" key={page.id}>
            <div className="boop-album-set-header"><span className="boop-set-icon">{page.emoji}</span><div><h2>{page.title}</h2><small>{page.subtitle}</small></div>
              <span className={`boop-passport-medal level-${page.medal.toLowerCase()}`} aria-label={`${page.medal} passport medal`}>{page.medal==='Unstarted'?'○':page.medal==='Platinum'?'✦':'★'} {page.medal}</span><b>{page.count}/{page.total}</b></div>
            <p className="boop-passport-page-details">{page.percent}% collected · {page.shinyCount}/{page.total} shiny forms · {page.nextMissing?`Next target: ${page.nextMissing}`:'All stickers discovered!'}</p>
            <div className="boop-album-set-meter"><i style={{width:`${page.percent}%`}}/></div>
            <div className="boop-sticker-grid boop-sticker-grid--set">{page.names.map((name,i)=>{
              const item=byName.get(discoveryIdentity(name));
              return item?<CollectorCard key={name} item={item} index={i} onOpen={()=>openItem(item)} onReplace={()=>openSpritePicker(item)} uploading={spriteUploading} valueBook={valueBook}/>
                :<div key={name} className="boop-sticker-card boop-sticker-locked"><span className="boop-sticker-index">#{String(i+1).padStart(3,'0')}</span><span className="boop-sticker-missing"><Lock size={23}/><span>?</span></span><span className="boop-sticker-name">{name}</span><span className="boop-sticker-footer"><small>Not discovered</small></span></div>;
            })}</div>
            {page.complete&&<div className="boop-set-completed"><Check size={16}/> Gold completion stamp earned! {page.medal==='Platinum'?'Platinum mastery unlocked!':`Unlock all ${page.total} shiny forms for platinum.`}</div>}
          </section>
        ))}</div>
      </>}
      {tab === 'quests' && <ExplorerQuests elements={catalog} goldPages={passportStats.completed} onCraft={() => setActiveTab('infinite-craft')} />}
      {tab==='room'&&<>
        <div className="boop-room-toolbar"><div><h2>Your trophy room</h2><p>Arrange 12 favourites. Tap a frame to choose a collectible, or drag frames to swap them.</p></div>
          <button disabled={exporting} className="boop-album-outline-button" onClick={()=>void shareRoom()}><Share2 size={16}/>{exporting?'Preparing…':'Share gallery'}</button>
        </div>
        <div className="boop-room-themes" role="group" aria-label="Trophy room background">
          {([{id:'gallery',label:'Gallery white'},{id:'studio',label:'Soft studio'},{id:'night',label:'Midnight museum'}] as const).map(theme=>
            <button key={theme.id} aria-pressed={room.theme===theme.id} onClick={()=>persistRoom({...room,theme:theme.id})}>{theme.label}</button>)}
        </div>
        <div className={`boop-trophy-room theme-${room.theme}`}>
          <div className="boop-room-plaque">THE LITTLE MUSEUM <small>YOUR FAVOURITE DISCOVERIES</small></div>
          <div className="boop-room-shelves">{room.slots.map((slot,i)=>{
            const item=slot?byName.get(discoveryIdentity(slot.name)):null;
            return <div key={i} draggable={Boolean(item)}
              onDragStart={event=>{
                if(item)event.dataTransfer.setData(TROPHY_SLOT_DRAG_TYPE,String(i));
              }}
              onDragOver={event=>{
                if(event.dataTransfer.types.includes(TROPHY_SLOT_DRAG_TYPE))event.preventDefault();
              }}
              onDrop={event=>{
                const source=event.dataTransfer.getData(TROPHY_SLOT_DRAG_TYPE);
                if(!source)return;
                event.preventDefault();
                moveSlot(Number(source),i);
              }}
              className={`boop-trophy-slot ${slot?'has-art':''} frame-${slot?.frame||'classic'}`}>
              <button className="boop-trophy-pick" type="button" onClick={()=>chooseSlot(i)}
                aria-label={item?`Change trophy ${i+1}: ${item.name}`:`Place trophy in slot ${i+1}`}>
                {item&&slot?<><CollectibleArt item={item} variant={slot.variant}/><strong>{item.name}</strong><small>{slot.variant==='normal'?evolutionFor(item).tier.name:slot.variant}</small></>
                  :<><Plus size={28}/><strong>Place a sticker</strong><small>Slot {i+1}</small></>}
              </button>
              {item&&<button className="boop-trophy-remove" onClick={()=>persistRoom({...room,slots:room.slots.map((s,j)=>i===j?null:s)})} aria-label={`Remove ${item.name} from display`}><X size={15}/></button>}
            </div>;
          })}</div>
        </div>
        {galleryNotice&&<p className="boop-gallery-notice" role="status">{galleryNotice}</p>}
        <p className="boop-album-footnote">Your room is included in Boop's device backup and cloud collection save. Sharing exports a PNG; it does not expose your private profile data.</p>
      </>}
      {tab==='foundry'&&<Suspense fallback={<div className="boop-album-empty">Opening the Foundry archive…</div>}>
        <LegacyArchive inspectedItem={inspectedItem} onCloseInspect={onCloseInspect}/>
      </Suspense>}
    </section>

    {selected&&<dialog ref={detailsDialog} className="boop-album-modal-backdrop" aria-label={`${selected.name} collectible details`}
      onCancel={event=>{event.preventDefault();setSelected(null);}}
      onClick={event=>{if(event.target===event.currentTarget)setSelected(null);}}>
      <section className="boop-album-detail">
        <button ref={detailsClose} className="boop-album-close" aria-label="Close details" onClick={()=>setSelected(null)}><X size={21}/></button>
        <div className="boop-album-detail-hero">
          <div ref={spinSource} style={{display:'contents'}}><CollectibleArt item={selected} variant={viewVariant} animateStarter={!spinning}/></div>
          <div><span className="boop-album-kicker">COLLECTION STICKER</span><h2>{selected.name}</h2><p>{selected.explanation||'A curious new object for your collection.'}</p><RarityBadges item={selected}/></div>
        </div>
        <button type="button" className="boop-spin-toggle" aria-expanded={spinning}
          onClick={()=>setSpinTarget(spinning ? null : {id:selected.id, variant:viewVariant, image:spinSource.current?.querySelector('img') ?? null})}>
          {spinning?'Close 3D preview':'Spin in 3D'}
        </button>
        {spinning && <Suspense fallback={<p role="status">Opening 3D preview…</p>}>
          <SpriteTurntable image={spinTarget?.image ?? null} name={selected.name}/>
        </Suspense>}
        <div className="boop-collection-sprite-tools">
          <button type="button" className="boop-collection-replace" disabled={spriteUploading}
            onClick={()=>openSpritePicker(selected)}><Upload size={17}/>{spriteUploading?'Saving artwork…':'Replace sprite'}</button>
          <small>Choose PNG, WebP or JPG. Changes appear in Collection, Sprites and Foundry without AI credits.</small>
        </div>
        {spriteUploadStatus&&<p className="boop-collection-upload-status" role="status">{spriteUploadStatus}</p>}
        <div className="boop-album-detail-tabs" role="group" aria-label="Collector colorway">
          {(['normal','shiny','celestial','holo','glitch'] as const).map(variant=><button key={variant}
            disabled={!availableVariants(selected).includes(variant)}
            aria-pressed={viewVariant===variant} onClick={()=>setViewVariant(variant)}>
            {COLLECTOR_VARIANT_LABELS[variant]}
            {!availableVariants(selected).includes(variant)&&<Lock size={12}/>}
          </button>)}
        </div>
        <ElementValuePanel element={selected} variant={viewVariant} valueBook={valueBook}/>
        <div className="boop-album-detail-metadata">
          <span><b>Discovered</b>{selected.discoveredAt?new Date(selected.discoveredAt).toLocaleDateString():'Starter'}</span>
          <span><b>Category</b>{indexedCategory(selected,categoryIndex)}</span>
          <span><b>Crafted</b>{normalizeElementStats(selected).craftCount||0} times</span>
          <span><b>Recipes</b>{latestRecipes(selected).length}</span>
          <span><b>Finishes</b>{availableVariants(selected).length}/5</span>
        </div>
        <div className="boop-album-evolution">
          <div className="boop-album-section-label"><span>DISCOVERY EVOLUTION</span><small>{evolutionFor(selected).tier.marker} {evolutionFor(selected).tier.name}</small></div>
          <div className="boop-evolution-milestones">{(['Discovered','Awakened','Ascended','Legendary'] as const).map((step,i)=><span key={step} className={evolutionFor(selected).level>=i?'is-unlocked':''}>{step}</span>)}</div>
          <div className="boop-album-set-meter"><i style={{width:`${evolutionFor(selected).progress}%`}}/></div>
          <small>{evolutionFor(selected).next
            ?`Next: ${evolutionFor(selected).next.minimumCrafts} crafts${evolutionFor(selected).next.minimumRecipes?` and ${evolutionFor(selected).next.minimumRecipes} distinct recipes`:''}.`
            :'Highest evolution reached. Your collection keeps growing.'}</small>
        </div>
        {family&&<section className="boop-family-tree" aria-label={`Discovery family tree for ${selected.name}`}>
          <div className="boop-album-section-label"><span><GitBranch size={17}/> DISCOVERY FAMILY TREE</span><small>Up to two generations</small></div>
          <p>Follow your saved recipe history backward to ingredients and forward to discoveries. Tap an owned element to explore its family.</p>
          <div className="boop-family-generation"><h4>Ancestors · ingredients</h4><div className="boop-family-nodes">
            {family.ancestors.length?family.ancestors.map((node,index)=>{
              const related=byName.get(discoveryIdentity(node.name));
              return <button key={`ancestor-${index}`} type="button" disabled={!related} onClick={()=>related&&openItem(related)}
                title={`Generation ${node.depth} parent`}><small>GEN {node.depth}</small><b>{node.emoji} {node.name}</b></button>;
            }):<span className="boop-family-empty">No recorded parent recipes yet.</span>}
          </div></div>
          <div className="boop-family-root"><span>✦</span><strong>{selected.emoji} {selected.name}</strong><small>SELECTED DISCOVERY</small></div>
          <div className="boop-family-generation"><h4>Descendants · creations</h4><div className="boop-family-nodes">
            {family.descendants.length?family.descendants.map((node,index)=>{
              const related=byName.get(discoveryIdentity(node.name));
              return <button key={`descendant-${index}`} type="button" disabled={!related} onClick={()=>related&&openItem(related)}
                title={`Generation ${node.depth} descendant`}><small>GEN {node.depth}</small><b>{node.emoji} {node.name}</b></button>;
            }):<span className="boop-family-empty">Combine this element to grow its family.</span>}
          </div></div>
        </section>}
        <div className="boop-album-detail-section"><h3><GitBranch size={17}/> Known recipes</h3>
          {latestRecipes(selected).length?latestRecipes(selected).map((recipe,i)=><div className="boop-recipe-chip" key={i}><span>{recipe.first}</span>{!recipe.procedure?.unary && <>＋<span>{recipe.second}</span></>}{recipe.procedure && <span>{recipe.procedure.name}</span>}<b>→ {selected.name}</b><small>{recipe.count}×</small></div>)
            :<p>No alternate recipes recorded yet. Keep experimenting.</p>}</div>
        <div className="boop-album-detail-section"><h3><Shuffle size={17}/> Discoveries made from this</h3>
          {descendants(selected).length?<div className="boop-descendant-row">{descendants(selected).map(item=><button key={item.id} onClick={()=>openItem(item)}>{item.emoji} {item.name}</button>)}</div>
            :<p>Craft with this element to discover what it can become.</p>}</div>
        <div className="boop-album-odds"><Star size={16}/> Published odds per craft: {rarityInfo(selected.rarityTier).label} {rarityChanceLabel(selected.rarityTier)} · Shiny 1 in {SHINY_ODDS.toLocaleString()} · Celestial 1 in {CELESTIAL_ODDS.toLocaleString()} · Holo 1 in {HOLO_ODDS.toLocaleString()} · Glitch 1 in {GLITCH_ODDS.toLocaleString()}. Rolls are independent; the rarest tier is retained.</div>
        <button className="boop-album-primary" onClick={()=>{setSelected(null);setTab('room');chooseSlot(room.slots.findIndex(slot=>!slot)>=0?room.slots.findIndex(slot=>!slot):0);}}><Trophy size={16}/> Display in trophy room</button>
      </section>
    </dialog>}

    {slotPicker!==null&&<div className="boop-album-modal-backdrop" onClick={()=>setSlotPicker(null)}>
      <section className="boop-trophy-picker" role="dialog" aria-modal="true" aria-label="Select display collectible" onClick={e=>e.stopPropagation()}>
        <div className="boop-trophy-picker-head"><div><small>DISPLAY SLOT {slotPicker+1}</small><h2>Choose a collectible</h2></div><button aria-label="Close trophy picker" onClick={()=>setSlotPicker(null)}><X/></button></div>
        <label className="boop-album-search"><Search size={18}/><input aria-label="Search trophy items" placeholder="Search your collection…" value={pickerSearch} onChange={e=>{setPickerSearch(e.target.value);setPickerLimit(TROPHY_PICKER_PAGE_SIZE);}}/></label>
        <div className="boop-picker-options"><span>Frame</span>{(['classic','gold','holo'] as const).map(v=><button key={v} aria-pressed={frame===v} onClick={()=>setFrame(v)}>{v}</button>)}</div>
        <div className="boop-trophy-picker-grid" ref={pickerGrid}>{pickerMatches.slice(0,pickerLimit).map(item=>
          <div className="boop-picker-item" key={item.id}><CollectibleArt item={item}/>
            <strong>{item.name}</strong>
            <div>{availableVariants(item).map(variant=><button key={variant} onClick={()=>assign(item,variant)}
              aria-label={`Display ${variant} ${item.name}`}>{variant==='normal'?'Place':COLLECTOR_VARIANT_LABELS[variant]}</button>)}</div>
          </div>)}</div>
        {!pickerMatches.length&&<p role="status" className="boop-album-empty">{pickerQuery?'No collectibles match this search.':'Discover an item to place it here.'}</p>}
        {pickerMatches.length>pickerLimit&&<button type="button" className="boop-album-load" onClick={showMoreTrophies}>Show more collectibles <ChevronRight size={15}/></button>}
      </section>
    </div>}
  </CraftSprites.Provider>;
}
