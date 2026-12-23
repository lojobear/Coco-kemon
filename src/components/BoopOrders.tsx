import { discoveryIdentity } from '../lib/unifiedCollection';
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Gift, PackageCheck, X, Star } from 'lucide-react';
import { commitOrderAction, readEconomy, readCraftElements, SAVE_CHANGED_EVENT, SAVE_IMPORTED_EVENT, SAVE_STATUS_EVENT } from '../lib/saveData';
import { availableCopies, type Economy } from '../lib/economy';
import { activeOrders, orderGuide, orderReward, type BoopOrder } from '../lib/boopOrders';
import { DECORATIONS, emptyOrderProgress, orderReputation, type OrderCadence } from '../lib/orderProgress';
import { calendarBoard, EVENT_COMPLETION_COINS, ORDER_CADENCES, ORDER_DAY_MS, orderPeriod } from '../lib/orderCalendar';
import { buildCollectionValueBook, type CollectionValueBook } from '../lib/elementValue';
import type { InfiniteElement } from '../lib/infiniteCraftData';
interface Snapshot {wallet:Economy;collection:InfiniteElement[]}
const snapshot=():Snapshot=>({wallet:readEconomy(),collection:readCraftElements()});
export function useOrderSnapshot(){
 const [state,setState]=useState(snapshot);
 useEffect(()=>{const refresh=()=>setState(snapshot());for(const event of [SAVE_CHANGED_EVENT,SAVE_IMPORTED_EVENT,SAVE_STATUS_EVENT])window.addEventListener(event,refresh);refresh();return()=>{for(const event of [SAVE_CHANGED_EVENT,SAVE_IMPORTED_EVENT,SAVE_STATUS_EVENT])window.removeEventListener(event,refresh);};},[]);
 return state;
}
type Stock = Map<string, { item: InfiniteElement; copies: number }>;
function OrderCard({order,stock,book,completed,busy,onDeliver}:{
 key?:string;order:BoopOrder;stock:Stock;book:CollectionValueBook;completed:boolean;busy:boolean;onDeliver:(ticket:string,name:string)=>void;
}){
 const match = (name:string) => stock.get(discoveryIdentity(name));
 const [chosenDiscovery, setChosenDiscovery] = useState<string>();
 // Track current inventory until the player explicitly picks a discovery.
 const selected = chosenDiscovery ?? order.accepts.find(name => (match(name)?.copies ?? 0) >= order.quantity) ?? order.accepts[0];
 const item=match(selected)?.item;
 const copies=match(selected)?.copies ?? 0;
 const ready = copies >= order.quantity;
 const requirement = `${order.quantity} normal crafted ${order.quantity === 1 ? 'copy' : 'copies'}`;
 const reward = item ? orderReward(order,item,book) : null;
 return <article className="boop-order-card">
  <header><span className="boop-order-customer" aria-hidden="true">{order.emoji}</span><div><small>{order.difficulty} · +{order.reputation} reputation</small><h3>{order.customer}</h3></div></header>
  <p>“{order.request}”</p>
  {completed ? <p className="boop-order-complete"><PackageCheck size={18} aria-hidden="true"/> Delivered</p> : <>
  {order.accepts.length > 1 ? <label>Choose one discovery<select aria-label={`Delivery for ${order.customer}`} value={selected} onChange={event => setChosenDiscovery(event.target.value)} disabled={busy}>{order.accepts.map(name=><option key={name} value={name}>{name} · {match(name)?.copies ?? 0} normal copies</option>)}</select></label>
    : <p>{copies} / {order.quantity} normal copies available</p>}
  <div className="boop-order-reward">{reward !== null ? `${reward.toLocaleString()} coins` : `Item value + ${order.bonus.toLocaleString()} coins`}<small>Uses {requirement}</small></div>
  <button type="button" className="boop-feature-primary boop-order-deliver" disabled={busy||!ready} onClick={()=>onDeliver(order.ticket,selected)}><PackageCheck size={17}/>{ready ? order.quantity === 1 ? 'Deliver copy' : `Deliver ${order.quantity} copies` : `Craft ${copies < 1 ? requirement : `${order.quantity-copies} more`} to deliver`}</button>
  <details><summary>Recipe clue</summary><p>Use Mix. Your discovery stays collected after delivery.</p><ol>{orderGuide(selected).map(step=><li key={step.result}>{step.first} + {step.second} → <strong>{step.result}</strong></li>)}</ol></details>
  </>}
 </article>;
}
const SECTIONS = [
 { id: 'regular', label: 'Regular' }, { id: 'daily', label: 'Daily' }, { id: 'weekly', label: 'Weekly' },
 { id: 'monthly', label: 'Monthly' }, { id: 'event', label: 'Events' },
] as const;
type Section = 'regular' | OrderCadence;
const resetDate = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});

export const BoopOrders=memo(function BoopOrders({state,blocked=false}:{state:Snapshot;blocked?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const titleId = useId();
 const [section,setSection] = useState<Section>('regular');
 const [open,setOpen] = useState(false);
 const [day,setDay] = useState(() => orderPeriod('daily',Date.now()).period);
 useEffect(()=>{const back=(event:Event)=>{if(!dialog.current?.open)return;event.stopImmediatePropagation();if(!busy)dialog.current.close();};window.addEventListener('boop-native-back',back);return()=>window.removeEventListener('boop-native-back',back);},[busy]);
 useEffect(() => {
  let timer: number | undefined;
  const sync = () => {
   window.clearTimeout(timer);
   const now = Date.now();
   const current = orderPeriod('daily', now);
   setDay(current.period);
   timer = window.setTimeout(sync, current.endsAt - now);
  };
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
 }, []);
 const progress = useMemo(() => state.wallet.orders ?? emptyOrderProgress(), [state.wallet.orders]);
 const regular = useMemo(() => activeOrders(progress), [progress]);
 const calendar = useMemo(() => ORDER_CADENCES.map(cadence => calendarBoard(cadence, progress, day * ORDER_DAY_MS)), [progress,day]);
 const board = calendar.find(board => board.cadence === section);
 const orders = board?.orders ?? regular;
 const reputation = orderReputation(progress);
 const stock = useMemo<Stock>(() => {
  const items: Stock = new Map();
  for (const item of state.collection) {
   const name = discoveryIdentity(item.name);
   if (!items.has(name)) items.set(name, { item, copies: availableCopies(item,state.wallet,'normal') });
  }
  return items;
 },[state.collection,state.wallet]);
 const book = useMemo(() => open ? buildCollectionValueBook(state.collection) : new Map<string,number>(),[open,state.collection]);
 const ready = (order:BoopOrder) => order.accepts.some(name => (stock.get(discoveryIdentity(name))?.copies ?? 0) >= order.quantity);
 const readyCounts = new Map<Section,number>([
  ['regular',regular.filter(ready).length],
  ...calendar.map(entry => [entry.cadence,entry.locked ? 0 : entry.orders.filter(order => !order.completed && ready(order)).length] as const),
 ]);
 const totalReady = [...readyCounts.values()].reduce((sum,count)=>sum+count,0);
 const next=DECORATIONS.find(decoration=>decoration.reputation>reputation);
 const change=async(action:Parameters<typeof commitOrderAction>[0])=>{
  if(busy)return;setBusy(true);setError('');setMessage('');
  try{
   const result=await commitOrderAction(action);
   if('reward' in result){
    setMessage(`Delivered ${result.item}: +${result.reward.toLocaleString()} coins, +${result.order.reputation} reputation.${result.unlocked.length?' Unlocked '+result.unlocked.map(d=>d.name).join(', ')+'.':''}${result.eventBonus ? ` Includes ${result.eventBonus.toLocaleString()} event completion coins.` : 'cadence' in result.order ? '' : ' A new order is ready.'}`);
    dialog.current?.scrollTo({top:0});
   }else setMessage('Board decoration equipped.');
  }
  catch(error){
   setError(error instanceof Error?error.message:'Your order could not be saved. Please retry.');
   dialog.current?.scrollTo({top:0});
  }
  finally{setBusy(false);}
 };
 return <div className="boop-orders-entry">
  <button type="button" className="boop-orders-trigger" aria-label={`Boop Orders, ${totalReady} ready to deliver, ${reputation} reputation`} aria-haspopup="dialog" disabled={blocked} onClick={() => { setDay(orderPeriod('daily',Date.now()).period); setOpen(true); dialog.current?.showModal(); }}><Gift size={18}/><strong>Orders</strong><span className="boop-orders-mobile-count" aria-hidden="true">{totalReady||''}</span><span>{totalReady?`${totalReady} ready to deliver`:'Rotating requests and events'}</span><span className="boop-orders-reputation"><Star size={14}/>{reputation}</span></button>
  <dialog ref={dialog} className="boop-orders-dialog" aria-labelledby={titleId} onClose={()=>setOpen(false)} onCancel={event=>{if(busy)event.preventDefault();}}>
   <header className="boop-orders-heading"><div><h2 id={titleId}>Boop Orders</h2><p>Deliver normal crafted copies to earn coins and reputation.</p></div><button type="button" disabled={busy} autoFocus aria-label="Close Boop Orders" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
   {open && <>
   <div className="boop-orders-balance"><span>★ {reputation} reputation</span><span>{state.wallet.coins.toLocaleString()} Boop Coins</span></div>
   <nav className="boop-order-sections" aria-label="Order boards">{SECTIONS.map(tab => <button key={tab.id}
     type="button" aria-pressed={section===tab.id} disabled={busy} onClick={()=>setSection(tab.id)}>
      {tab.label}{Boolean(readyCounts.get(tab.id)) && <small aria-label={`${readyCounts.get(tab.id)} ready`}>{readyCounts.get(tab.id)}</small>}
   </button>)}</nav>
   {board ? <section className="boop-order-schedule" aria-label={board.event ? 'Current event' : 'Board schedule'}>
    {board.event && <div><h3>{board.event.emoji} {board.event.title}</h3><p>{board.event.description}</p>
      <p>Complete all {board.slots} deliveries for {EVENT_COMPLETION_COINS.toLocaleString()} bonus coins.</p></div>}
    <p><strong>{board.completed}/{board.slots} delivered</strong> · Resets <time dateTime={new Date(board.endsAt).toISOString()}>{resetDate.format(board.endsAt)}</time></p>
    {board.locked && <p role="status">This device’s clock is earlier than the last saved rotation. Check the device date to continue.</p>}
   </section> : <p className="boop-orders-explainer">Regular requests stay open until delivered. Special copies are protected across all boards.</p>}
   {message&&<p role="status" className="boop-orders-success">{message}</p>}{error&&<p role="alert">{error}</p>}
   <div className="boop-orders-grid">{orders.map(order=><OrderCard key={order.ticket} order={order} stock={stock} book={book}
    completed={'completed' in order && order.completed === true} busy={busy || blocked || Boolean(board?.locked)} onDeliver={(ticket,name)=>void change({ticket,name})}/>)}</div>
   <section className="boop-orders-cosmetics" aria-label="Order reputation rewards"><h3>Make your board yours</h3><p>{next?`${next.name} unlocks at ${next.reputation} reputation. You have ${reputation}.`:'All board decorations unlocked. Keep delivering to grow your reputation.'}</p><div>{DECORATIONS.map(decoration=><button type="button" key={decoration.id} disabled={busy||blocked||reputation<decoration.reputation} aria-pressed={progress.decoration===decoration.id} onClick={()=>void change({decoration:decoration.id})}>{decoration.name}{reputation<decoration.reputation?` · ${decoration.reputation} rep`:progress.decoration===decoration.id?' · Equipped':''}</button>)}</div></section>
   </>}
  </dialog>
 </div>;
});
