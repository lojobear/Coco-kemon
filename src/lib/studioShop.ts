import type { Economy } from './economy';
import type { InfiniteElement } from './infiniteCraftData';
import { ROOM_REWARDS, roomRewardUnlocked, type RoomDecoration } from './roomProgress';

import {
  LEGACY_STUDIO_FINISHES, STUDIO_FINISHES, STUDIO_ROOM_STYLES, type StudioFinish, type StudioFinishId,
} from './studioFinishes';

const SHOP_DECORATIONS = [
  { id: 'fern', price: 3500 },
  { id: 'terrarium', price: 5500 },
  { id: 'orbit-lamp', price: 8500 },
  { id: 'aquarium', price: 12000 },
  { id: 'crystal-cluster', price: 15500 },
] as const satisfies ReadonlyArray<{ id: RoomDecoration; price: number }>;

export type StudioShopItemId = StudioFinishId | typeof SHOP_DECORATIONS[number]['id'];
export type StudioShopItem =
  | (StudioFinish & { kind: 'finish' })
  | (typeof SHOP_DECORATIONS[number] & { kind: 'decoration'; name: string });

export const STUDIO_SHOP_ITEMS: readonly StudioShopItem[] = [
  ...STUDIO_FINISHES.map(finish => ({ ...finish, kind: 'finish' as const })),
  ...SHOP_DECORATIONS.map(item => ({
    ...item,
    kind: 'decoration' as const,
    name: ROOM_REWARDS.find(reward => reward.id === item.id)!.name,
  })),
];

function validFinishIds(value: unknown, available: readonly { id: string }[]): boolean {
  return Array.isArray(value) && value.length <= available.length
    && new Set(value).size === value.length
    && Array.from(value).every(id => available.some(finish => finish.id === id));
}

export function validStudioPurchases(value: unknown): boolean {
  return validFinishIds(value, LEGACY_STUDIO_FINISHES);
}

export function validStudioStylePurchases(value: unknown): boolean {
  return validFinishIds(value, STUDIO_ROOM_STYLES);
}

export function ownsStudioFinish(finish: StudioFinish, economy: Economy): boolean {
  return 'design' in finish
    ? economy.studioStylePurchases?.includes(finish.id) === true
    : economy.studioPurchases?.includes(finish.id) === true;
}

export function studioItemOwned(
  item: StudioShopItem, economy: Economy, collection: readonly InfiniteElement[], reputation: number,
  clawPrizes: readonly RoomDecoration[] = [],
): boolean {
  if (item.kind === 'finish') return ownsStudioFinish(item, economy);
  return ROOM_REWARDS.some(reward =>
    reward.id === item.id && roomRewardUnlocked(reward, collection, reputation, clawPrizes),
  );
}

export function applyStudioPurchase(
  id: StudioShopItemId, economy: Economy, collection: readonly InfiniteElement[], reputation: number,
  clawPrizes: readonly RoomDecoration[] = [],
) {
  const item = STUDIO_SHOP_ITEMS.find(candidate => candidate.id === id);
  if (!item) throw new Error('This item is unavailable.');
  if (studioItemOwned(item, economy, collection, reputation, clawPrizes)) throw new Error('This item is already unlocked.');
  if (economy.coins < item.price) throw new Error('You need more Boop Coins to unlock this item.');
  const next: Economy = { ...economy, coins: economy.coins - item.price };
  if (item.kind === 'finish') {
    // Store the expanded catalog separately so released builds can still read the wallet.
    if ('design' in item) next.studioStylePurchases = [...(economy.studioStylePurchases ?? []), item.id];
    else next.studioPurchases = [...(economy.studioPurchases ?? []), item.id];
  }
  return { item, economy: next };
}
