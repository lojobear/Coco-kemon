import { discoveryIdentity } from './unifiedCollection';
export const DECORATIONS = [
 {id:'plain',name:'Charcoal',reputation:0},
 {id:'stars',name:'Starfield',reputation:3},
 {id:'leaves',name:'Garden Glow',reputation:9},
 {id:'orbits',name:'Orbital Rings',reputation:18},
] as const;
export type Decoration = typeof DECORATIONS[number]['id'];
export const ORDER_BOARD_SLOTS = { daily: 4, weekly: 5, monthly: 6, event: 4 } as const;
export type OrderCadence = keyof typeof ORDER_BOARD_SLOTS;
export type OrderReceipt = { period: number; claimed: number[] };
export type CalendarProgress = { completed: number; reputation: number; boards: Partial<Record<OrderCadence, OrderReceipt>> };
export interface OrderProgress {
 version:1;cycles:[number,number,number];delivered:Record<string,number>;decoration:Decoration;
 calendar?: CalendarProgress;
}
export const emptyOrderProgress=():OrderProgress=>({version:1,cycles:[0,0,0],delivered:{},decoration:'plain'});
export const orderReputation=(p:OrderProgress)=>p.cycles.reduce((n,count,i)=>n+count*(i+1),p.calendar?.reputation ?? 0);
export const orderDeliveryCount=(p?:OrderProgress)=>p?.cycles.reduce((sum,count)=>sum+count,p.calendar?.completed ?? 0) ?? 0;
const validCounter = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= 1_000_000_000;
function validCalendar(value: unknown): value is CalendarProgress {
 if (!value || typeof value !== 'object') return false;
 const calendar = value as CalendarProgress;
 if (!validCounter(calendar.completed) || !validCounter(calendar.reputation)
   || !calendar.boards || typeof calendar.boards !== 'object' || Array.isArray(calendar.boards)) return false;
 return Object.entries(calendar.boards).every(([cadence, receipt]) => {
   if (!Object.hasOwn(ORDER_BOARD_SLOTS, cadence) || !receipt || !validCounter(receipt.period) || !Array.isArray(receipt.claimed)) return false;
   const slots = ORDER_BOARD_SLOTS[cadence as OrderCadence];
   return receipt.claimed.length <= slots && new Set(receipt.claimed).size === receipt.claimed.length
     && receipt.claimed.every(slot => validCounter(slot) && slot < slots);
 });
}
export function validOrderProgress(value:unknown):value is OrderProgress {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const p=value as OrderProgress;
 if(p.version!==1||!Array.isArray(p.cycles)||p.cycles.length!==3||!p.cycles.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1_000_000_000))return false;
 if(p.calendar!==undefined&&!validCalendar(p.calendar))return false;
 if(!p.delivered||typeof p.delivered!=='object'||Array.isArray(p.delivered)||!Object.entries(p.delivered).every(([name,count])=>name.length>0&&name.length<=160&&discoveryIdentity(name)===name&&Number.isSafeInteger(count)&&count>=0))return false;
 return DECORATIONS.some(d=>d.id===p.decoration&&orderReputation(p)>=d.reputation);
}
