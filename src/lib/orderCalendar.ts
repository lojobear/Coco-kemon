import { ORDER_BOARD_SLOTS, type OrderCadence, type OrderProgress } from './orderProgress';

export const ORDER_DAY_MS = 86_400_000;
export const ORDER_CADENCES = Object.keys(ORDER_BOARD_SLOTS) as OrderCadence[];

export function orderPeriod(cadence: OrderCadence, now: number) {
  const day = Math.floor(now / ORDER_DAY_MS);
  if (cadence === 'daily') return { period: day, endsAt: (day + 1) * ORDER_DAY_MS };
  if (cadence !== 'monthly') {
    const week = Math.floor((day + 3) / 7);
    return { period: week, endsAt: ((week + 1) * 7 - 3) * ORDER_DAY_MS };
  }
  const date = new Date(now);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  return { period: year * 12 + month, endsAt: Date.UTC(year, month + 1, 1) };
}

const CATALOG = {
  daily: ['Mountain', 'Mud', 'Steam', 'Lava', 'Lake', 'Wave', 'Smoke', 'Dust', 'Volcano', 'Tornado',
    'Brick', 'Cloud', 'Stone', 'Ocean', 'Sandstorm', 'Plant', 'Storm', 'Tsunami', 'Geyser', 'Spark', 'Heat', 'Wall', 'Sand', 'Tea'],
  weekly: ['Thunderstorm', 'Thunder Egg', 'Glass', 'Sea Lantern', 'Island', 'Metal', 'Dune', 'Obsidian', 'House',
    'Swamp', 'Tree', 'Forest', 'River', 'Dandelion', 'Seed', 'Rain', 'Rainbow', 'Lightning', 'Fulgurite', 'Sword',
    'Engine', 'Cold', 'Circuit', 'Farm', 'Wheat', 'Life', 'Ice', 'Fish', 'Bug', 'Teapot', 'Snow', 'Grilled Fish'],
  monthly: ['Storm Wren', 'Glasswing', 'Prism Koi', 'Moon Jelly', 'Lunar Garden', 'Continent', 'Planet', 'Sun',
    'Solar System', 'Galaxy', 'Universe', 'Lens', 'Village', 'Town', 'City', 'Metropolis', 'Jungle', 'Flower', 'Perfume',
    'Greenhouse', 'Sky', 'Dragon', 'Train', 'Car', 'Airplane', 'Kite', 'Hourglass', 'Time', 'Fossil', 'Dinosaur',
    'Fruit', 'Fire Truck', 'Moon', 'Eclipse', 'Tide', 'Computer', 'Internet', 'Bread', 'Space', 'Mermaid',
    'Snow Globe', 'Wind Chime', 'Ice Cream', 'Treasure Island'],
} as const;

const EVENTS = [
  { title: 'Stormwatch Week', emoji: '⛈️', description: 'Stock the mountain observatory for a week of wild weather.',
    items: ['Steam', 'Cloud', 'Storm', 'Thunderstorm', 'Thunder Egg', 'Storm Wren', 'Lightning', 'Rain'] },
  { title: 'Glass Fair', emoji: '🦋', description: 'Fill the glassmakers’ display with finds from the furnace and beyond.',
    items: ['Lava', 'Stone', 'Sand', 'Glass', 'Glasswing', 'Prism Koi', 'Lens', 'Fulgurite'] },
  { title: 'Moonlit Market', emoji: '🌙', description: 'Supply a night market where the sea meets the sky.',
    items: ['Lake', 'Ocean', 'Sea Lantern', 'Moon Jelly', 'Lunar Garden', 'Moon', 'Eclipse', 'Tide'] },
  { title: 'Garden Festival', emoji: '🌿', description: 'Help grow a festival from its first seed to full bloom.',
    items: ['Plant', 'Tree', 'Dandelion', 'Seed', 'Farm', 'Wheat', 'Greenhouse', 'Flower'] },
  { title: 'Workshop Open House', emoji: '⚙️', description: 'Bring materials, tools, and working inventions for the studio show.',
    items: ['Brick', 'Metal', 'Circuit', 'Engine', 'Computer', 'Train', 'Car', 'Airplane'] },
  { title: 'Winter Lanterns', emoji: '❄️', description: 'Fill the winter display with frozen finds and warm comforts.',
    items: ['Cold', 'Ice', 'Snow', 'Blizzard', 'Iceberg', 'Snow Globe', 'Tea', 'Teapot'] },
  { title: 'Sky Voyage', emoji: '🪐', description: 'Help the observatory build a collection that reaches into space.',
    items: ['Cloud', 'Rainbow', 'Kite', 'Planet', 'Sun', 'Space', 'Solar System', 'Galaxy'] },
  { title: 'Harbor Week', emoji: '⚓', description: 'Supply the harbor with discoveries from shore and sea.',
    items: ['Wave', 'Ocean', 'Island', 'Fish', 'Boat', 'Sailor', 'Pirate Ship', 'Treasure'] },
];

const TERMS = {
  daily: { quantity: 1, reputation: 1, bonus: 90, customer: 'Local market', emoji: '☀️' },
  weekly: { quantity: 2, reputation: 2, bonus: 350, customer: 'Crafting guild', emoji: '📦' },
  monthly: { quantity: 3, reputation: 4, bonus: 1100, customer: 'Collector’s exchange', emoji: '🏅' },
  event: { quantity: 1, reputation: 2, bonus: 220, customer: 'Event organizer', emoji: '🎪' },
} as const;

export const EVENT_COMPLETION_COINS = 900;

function selectOrders(pool: readonly string[], slots: number, rotation: number) {
  // Alternate halves so consecutive rotations change, then shuffle within each half.
  const choices = pool.filter((_, index) => (index & 1) === (rotation & 1));
  let seed = rotation >>> 0;
  for (let index = choices.length - 1; index > 0; index--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const swap = seed % (index + 1);
    [choices[index], choices[swap]] = [choices[swap], choices[index]];
  }
  return choices.slice(0, slots);
}

export function calendarBoard(cadence: OrderCadence, progress: OrderProgress, now: number) {
  const { period, endsAt } = orderPeriod(cadence, now);
  const receipt = progress.calendar?.boards[cadence];
  const claimed = receipt?.period === period ? receipt.claimed : [];
  const locked = (receipt?.period ?? period) > period;
  const event = cadence === 'event' ? EVENTS[((period % EVENTS.length) + EVENTS.length) % EVENTS.length] : undefined;
  const pool = cadence === 'event' ? event?.items ?? [] : CATALOG[cadence];
  const slots = ORDER_BOARD_SLOTS[cadence];
  const rotation = event ? Math.floor(period / EVENTS.length) : period;
  const terms = TERMS[cadence];
  const orders = selectOrders(pool, slots, rotation).map((name, slot) => {
    return {
      ...terms, id: name, slot, ticket: `${cadence}:${period}:${slot}:${name}`,
      customer: name, emoji: event?.emoji ?? terms.emoji, difficulty: terms.customer,
      request: `Deliver ${terms.quantity} normal ${terms.quantity === 1 ? 'copy' : 'copies'} of ${name}.`,
      accepts: [name], cadence, period, completed: claimed.includes(slot),
    };
  });
  return { cadence, period, endsAt, event, locked, orders, completed: claimed.length, slots };
}
