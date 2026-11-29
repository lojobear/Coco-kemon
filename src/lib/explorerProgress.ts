import { collectionCategoryCounts } from './collectionCategories';
import { availableVariants } from './collectorData';
import type { InfiniteElement } from './infiniteCraftData';
import { rarityRank } from './rarity';
import { isSuppliedStarter } from './starterIdentity';
import { discoveryIdentity } from './unifiedCollection';

export const discoveryTime = (item: InfiniteElement) => item.discoveredAt || item.firstCraftedAt || 0;

export function earnedDiscoveries(elements: readonly InfiniteElement[]) {
  const seen = new Set<string>();
  return elements.filter(item => {
    const identity = discoveryIdentity(item.name);
    if (!identity || isSuppliedStarter(item) || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

function dayStart(time: number) {
  return new Date(time).setHours(0, 0, 0, 0);
}

export function discoveryStreaks(discoveries: readonly InfiniteElement[], now: number) {
  const today = dayStart(now);
  const days = [...new Set(discoveries.map(discoveryTime).filter(time => time > 0 && time <= now).map(dayStart))]
    .sort((a, b) => a - b);
  let run = 0;
  let best = 0;
  let previous = 0;
  for (const stamp of days) {
    const priorDay = new Date(stamp);
    priorDay.setDate(priorDay.getDate() - 1);
    run = priorDay.getTime() === previous ? run + 1 : 1;
    best = Math.max(best, run);
    previous = stamp;
  }
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  return { current: previous >= yesterday.getTime() ? run : 0, best, activeDays: days.length };
}

export function explorerQuests(
  discoveries: readonly InfiniteElement[],
  totals: { crafts: number; recipes: number; goldPages: number; orders: number },
  now = Date.now(),
) {
  const today = dayStart(now);
  const monday = new Date(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const inPeriod = (start: number) => discoveries.filter(item => {
    const time = discoveryTime(item);
    return time > 0 && time >= start && time <= now;
  });
  const todayFinds = inPeriod(today);
  const weekFinds = inPeriod(monday.getTime());
  const weekShinies = discoveries.filter(item => {
    const time = item.shinyDiscoveredAt || 0;
    return time > 0 && time >= monday.getTime() && time <= now;
  });
  return [
    { id: 'daily', title: 'Daily', schedule: 'Resets at local midnight', quests: [
      { title: 'First find of the day', current: todayFinds.length, target: 1 },
      { title: 'Discover 3 items', current: todayFinds.length, target: 3 },
      { title: 'Discover items in 2 categories', current: collectionCategoryCounts(todayFinds).length, target: 2 },
    ] },
    { id: 'weekly', title: 'Weekly', schedule: 'Resets Monday at local midnight', quests: [
      { title: 'Discover 12 items', current: weekFinds.length, target: 12 },
      { title: 'Find 3 Rare or better items', current: weekFinds.filter(item => rarityRank(item.rarityTier) >= rarityRank('rare')).length, target: 3 },
      { title: 'Unlock a shiny form', current: weekShinies.length, target: 1 },
    ] },
    { id: 'lifetime', title: 'Lifetime', schedule: 'Progress carries across days', quests: [
      { title: 'Complete 25 crafts', current: totals.crafts, target: 25 },
      { title: 'Record 50 recipes', current: totals.recipes, target: 50 },
      { title: 'Unlock 5 special forms', current: discoveries.reduce((total, item) => total + availableVariants(item).length - 1, 0), target: 5 },
      { title: 'Earn 3 gold Passport pages', current: totals.goldPages, target: 3 },
      { title: 'Deliver 5 Orders', current: totals.orders, target: 5 },
    ] },
  ];
}
