import type { Economy } from './economy';
import type { InfiniteElement } from './infiniteCraftData';
import { ROOM_REWARDS, roomRewardUnlocked, type RoomDecoration } from './roomProgress';

export const STUDIO_FINISHES = [
  { id: 'prism-arcade', name: 'Prism Arcade', price: 6000, description: 'Neon wall strips and a luminous grid floor.', wall: '#342154', floor: '#282142', accent: '#66f1ed', pattern: 'tiles' },
  { id: 'goldwood', name: 'Goldwood Lounge', price: 11000, description: 'Brass wall trim and diamond inlays.', wall: '#704438', floor: '#574031', accent: '#ffe3a0', pattern: 'planks' },
  { id: 'deep-space', name: 'Deep Space', price: 18000, description: 'A starfield above an illuminated floor trim.', wall: '#1c3448', floor: '#193942', accent: '#b9deff', pattern: 'tiles' },
] as const;

const SHOP_DECORATIONS = [
  { id: 'fern', price: 3500 },
  { id: 'terrarium', price: 5500 },
  { id: 'orbit-lamp', price: 8500 },
  { id: 'aquarium', price: 12000 },
  { id: 'crystal-cluster', price: 15500 },
] as const satisfies ReadonlyArray<{ id: RoomDecoration; price: number }>;

export type StudioFinishId = typeof STUDIO_FINISHES[number]['id'];
export type StudioShopItemId = StudioFinishId | typeof SHOP_DECORATIONS[number]['id'];
export type StudioShopItem =
  | (typeof STUDIO_FINISHES[number] & { kind: 'finish' })
  | (typeof SHOP_DECORATIONS[number] & { kind: 'decoration'; name: string });

export const STUDIO_SHOP_ITEMS: readonly StudioShopItem[] = [
  ...STUDIO_FINISHES.map(finish => ({ ...finish, kind: 'finish' as const })),
  ...SHOP_DECORATIONS.map(item => ({
    ...item,
    kind: 'decoration' as const,
    name: ROOM_REWARDS.find(reward => reward.id === item.id)!.name,
  })),
];

export function validStudioPurchases(value: unknown): value is StudioFinishId[] {
  return Array.isArray(value) && value.length <= STUDIO_FINISHES.length
    && new Set(value).size === value.length
    && value.every(id => STUDIO_FINISHES.some(finish => finish.id === id));
}

export function studioItemOwned(
  item: StudioShopItem, economy: Economy, collection: readonly InfiniteElement[], reputation: number,
  clawPrizes: readonly RoomDecoration[] = [],
): boolean {
  if (item.kind === 'finish') return economy.studioPurchases?.includes(item.id) === true;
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
  if (item.kind === 'finish') next.studioPurchases = [...(economy.studioPurchases ?? []), item.id];
  return { item, economy: next };
}
