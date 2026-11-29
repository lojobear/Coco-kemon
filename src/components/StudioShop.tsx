import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Store, X } from 'lucide-react';
import { WalletBalance } from './ElementValue';
import { useOrderSnapshot } from './BoopOrders';
import { emptyOrderProgress, orderReputation } from '../lib/orderProgress';
import { applyStudioFinish, roomBackdrop } from '../lib/roomDesign';
import { purchaseStudioItem, readPersonalRooms } from '../lib/saveData';
import { STUDIO_SHOP_ITEMS, studioItemOwned, type StudioShopItem } from '../lib/studioShop';
import { STUDIO_STYLE_COLLECTIONS } from '../lib/studioFinishes';
import './studio-shop.css';

type FinishListing = Extract<StudioShopItem, { kind: 'finish' }>;
const STYLE_BATCH = 12;

export function StudioShop({ onPurchase }: { onPurchase?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { wallet, collection } = useOrderSnapshot();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<StudioShopItem['kind']>('finish');
  const [query, setQuery] = useState('');
  const [styleCollection, setStyleCollection] = useState('');
  const [ownership, setOwnership] = useState('');
  const [limit, setLimit] = useState(STYLE_BATCH);
  const [preview, setPreview] = useState<FinishListing | null>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const previewBack = useRef<HTMLButtonElement>(null);
  const styleSearch = useRef<HTMLInputElement>(null);
  const catalogScrollTop = useRef(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const reputation = orderReputation(wallet.orders ?? emptyOrderProgress());
  const clawPrizes = open ? readPersonalRooms().clawPrizes : undefined;

  useEffect(() => {
    const back = (event: Event) => {
      if (!dialog.current?.open) return;
      event.stopImmediatePropagation();
      if (!pending) dialog.current.close();
    };
    window.addEventListener('boop-native-back', back, true);
    return () => window.removeEventListener('boop-native-back', back, true);
  }, [pending]);

  useEffect(() => {
    if (!open || !dialog.current || !previewTrigger.current) return;
    if (preview) {
      dialog.current.scrollTop = 0;
      previewBack.current?.focus({ preventScroll: true });
    } else {
      dialog.current.scrollTop = catalogScrollTop.current;
      const target = previewTrigger.current.isConnected ? previewTrigger.current : styleSearch.current;
      target?.focus();
      previewTrigger.current = null;
    }
  }, [open, preview]);

  const isOwned = (item: StudioShopItem) => studioItemOwned(item, wallet, collection, reputation, clawPrizes);
  const term = query.trim().toLocaleLowerCase();
  const items = open ? STUDIO_SHOP_ITEMS.filter(item => {
    if (item.kind !== category) return false;
    if (item.kind === 'decoration') return true;
    return (!styleCollection || item.collection === styleCollection)
      && (!term || `${item.name} ${item.collection} ${item.description}`.toLocaleLowerCase().includes(term))
      && (!ownership || isOwned(item) === (ownership === 'owned'));
  }) : [];
  const visible = items.slice(0, category === 'finish' ? limit : items.length);

  const buy = async (item: StudioShopItem) => {
    if (pending) return;
    setPending(true);
    setMessage('');
    try {
      const purchased = await purchaseStudioItem(item.id);
      onPurchase?.();
      setMessage(purchased.kind === 'finish'
        ? `${purchased.name} unlocked. Find it in Rooms → Edit room → Room designer.`
        : `${purchased.name} unlocked. Find it in Rooms → Edit room → Decorations.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save this purchase. Please try again.');
    } finally {
      setPending(false);
    }
  };

  const purchaseControls = (item: StudioShopItem) => {
    const owned = isOwned(item);
    const cost = item.price.toLocaleString();
    const short = Math.max(0, item.price - wallet.coins);
    return <>
      <button type="button" disabled={pending || owned || short > 0}
        aria-label={owned ? `${item.name} unlocked` : `Unlock ${item.name} for ${cost} coins`}
        onClick={() => void buy(item)}>
        {owned ? 'Unlocked' : `${cost} coins`}
      </button>
      {!owned && short > 0 && <small>{short.toLocaleString()} more needed</small>}
    </>;
  };

  return <>
    <button type="button" className="boop-studio-shop-trigger" onClick={() => {
      setMessage('');
      setOpen(true);
      dialog.current?.showModal();
    }}><Store size={17} aria-hidden="true"/> Studio Shop</button>
    <dialog ref={dialog} className="boop-studio-shop-dialog" aria-labelledby={titleId}
      onCancel={event => { if (pending) event.preventDefault(); }} onClose={() => {
        setOpen(false);
        setPreview(null);
        previewTrigger.current = null;
      }}>
      <header>
        <h2 id={titleId}>Studio Shop</h2>
        <button type="button" aria-label="Close Studio Shop" disabled={pending} onClick={() => dialog.current?.close()}>
          <X size={20}/>
        </button>
      </header>
      <WalletBalance/>
      <p>Spend Boop Coins on permanent room finishes and early décor unlocks.</p>
      <p role="status" className="boop-studio-shop-message">{message}</p>
      {open && <>
        {preview && <section className="boop-studio-style-preview" aria-label={`${preview.name} preview`}>
          <button ref={previewBack} type="button" onClick={() => setPreview(null)}>
            <ArrowLeft size={16} aria-hidden="true"/> Back to styles
          </button>
          <h3>{preview.name}</h3>
          <img className="boop-shop-art is-finish" src={roomBackdrop({ appearance: applyStudioFinish(preview) }, '')}
            alt={`${preview.name} room style`}/>
          <p>{preview.description}</p>
          <div className="boop-studio-style-purchase">{purchaseControls(preview)}</div>
        </section>}
        <div hidden={preview !== null}>
          <div className="boop-studio-shop-categories" aria-label="Shop categories" role="group">
            <button type="button" aria-pressed={category === 'finish'} onClick={() => setCategory('finish')}>Exclusive finishes</button>
            <button type="button" aria-pressed={category === 'decoration'} onClick={() => setCategory('decoration')}>Décor</button>
          </div>
          {category === 'finish' && <div className="boop-studio-style-filters">
            <label>Search styles<input ref={styleSearch} type="search" value={query} onChange={event => {
              setQuery(event.target.value); setLimit(STYLE_BATCH);
            }} placeholder="Name or theme"/></label>
            <label>Collection<select aria-label="Style collection" value={styleCollection} onChange={event => {
              setStyleCollection(event.target.value); setLimit(STYLE_BATCH);
            }}>
              <option value="">All collections</option>
              {STUDIO_STYLE_COLLECTIONS.map(name => <option key={name}>{name}</option>)}
            </select></label>
            <label>Ownership<select aria-label="Style ownership" value={ownership} onChange={event => {
              setOwnership(event.target.value); setLimit(STYLE_BATCH);
            }}>
              <option value="">All styles</option>
              <option value="locked">To unlock</option>
              <option value="owned">Unlocked</option>
            </select></label>
          </div>}
          {!visible.length && <p>No styles match these filters.</p>}
          <ul className="boop-studio-shop-grid">
            {visible.map(item => <li key={item.id}>
              {item.kind === 'finish'
                ? <button type="button" className="boop-shop-preview-trigger" aria-label={`Preview ${item.name}`}
                    onClick={event => {
                      previewTrigger.current = event.currentTarget;
                      catalogScrollTop.current = dialog.current?.scrollTop ?? 0;
                      setPreview(item);
                    }}>
                    <img className="boop-shop-art is-finish" src={roomBackdrop({ appearance: applyStudioFinish(item) }, '')}
                      alt="" loading="lazy"/>
                  </button>
                : <img className="boop-shop-art is-decoration" src={`/room/${item.id}.png`} alt="" loading="lazy"/>}
              <strong>{item.name}</strong>
              <small>{item.kind === 'finish' ? item.collection : 'Also unlocks through play.'}</small>
              {purchaseControls(item)}
            </li>)}
          </ul>
          {visible.length < items.length && <button type="button" className="boop-shop-show-more"
            onClick={() => setLimit(count => count + STYLE_BATCH)}>Show more styles ({items.length - visible.length} left)</button>}
        </div>
      </>}
    </dialog>
  </>;
}
