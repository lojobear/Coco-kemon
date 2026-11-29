import { useEffect, useId, useRef, useState } from 'react';
import { Store, X } from 'lucide-react';
import { WalletBalance } from './ElementValue';
import { useOrderSnapshot } from './BoopOrders';
import { emptyOrderProgress, orderReputation } from '../lib/orderProgress';
import { applyStudioFinish, roomBackdrop } from '../lib/roomDesign';
import { purchaseStudioItem, readPersonalRooms } from '../lib/saveData';
import { STUDIO_SHOP_ITEMS, studioItemOwned, type StudioShopItem } from '../lib/studioShop';
import './studio-shop.css';

export function StudioShop({ onPurchase }: { onPurchase?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { wallet, collection } = useOrderSnapshot();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<StudioShopItem['kind']>('finish');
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

  return <>
    <button type="button" className="boop-studio-shop-trigger" onClick={() => {
      setMessage('');
      setOpen(true);
      dialog.current?.showModal();
    }}><Store size={17} aria-hidden="true"/> Studio Shop</button>
    <dialog ref={dialog} className="boop-studio-shop-dialog" aria-labelledby={titleId}
      onCancel={event => { if (pending) event.preventDefault(); }} onClose={() => setOpen(false)}>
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
        <div className="boop-studio-shop-categories" aria-label="Shop categories" role="group">
          <button type="button" aria-pressed={category === 'finish'} onClick={() => setCategory('finish')}>Exclusive finishes</button>
          <button type="button" aria-pressed={category === 'decoration'} onClick={() => setCategory('decoration')}>Décor</button>
        </div>
        <ul className="boop-studio-shop-grid">
          {STUDIO_SHOP_ITEMS.filter(item => item.kind === category).map(item => {
            const owned = studioItemOwned(item, wallet, collection, reputation, clawPrizes);
            const cost = item.price.toLocaleString();
            const short = Math.max(0, item.price - wallet.coins);
            return <li key={item.id}>
              <img className={`boop-shop-art is-${item.kind}`}
                src={item.kind === 'finish' ? roomBackdrop({ appearance: applyStudioFinish(item) }, '') : `/room/${item.id}.png`}
                alt="" loading="lazy"/>
              <strong>{item.name}</strong>
              <small>{item.kind === 'finish' ? item.description : 'Also unlocks through play.'}</small>
              <button type="button" disabled={pending || owned || short > 0}
                aria-label={owned ? `${item.name} unlocked` : `Unlock ${item.name} for ${cost} coins`}
                onClick={() => void buy(item)}>
                {owned ? 'Unlocked' : `${cost} coins`}
              </button>
              {!owned && short > 0 && <small>{short.toLocaleString()} more needed</small>}
            </li>;
          })}
        </ul>
      </>}
    </dialog>
  </>;
}
