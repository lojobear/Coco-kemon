import assert from 'node:assert/strict';
import test from 'node:test';
import { activeOrders, applyOrderDelivery, orderGuide } from '../src/lib/boopOrders';
import { calendarBoard, EVENT_COMPLETION_COINS, ORDER_CADENCES, ORDER_DAY_MS, orderPeriod } from '../src/lib/orderCalendar';
import { availableCopies, emptyEconomy } from '../src/lib/economy';
import { emptyOrderProgress, orderDeliveryCount, orderReputation, validOrderProgress } from '../src/lib/orderProgress';
import { BUILT_IN_PAIR_RECIPES } from '../src/lib/builtInPairs';
import { makePairKey, STARTER_ELEMENTS, type InfiniteElement } from '../src/lib/infiniteCraftData';

const monday = Date.parse('2026-12-07T00:00:00Z');

test('boards change at UTC calendar boundaries, start with fresh tickets and share a stable lineup', () => {
  const progress = emptyOrderProgress();
  for (const [cadence, boundary] of [
    ['daily', monday], ['weekly', monday], ['event', monday], ['monthly', Date.parse('2027-01-01T00:00:00Z')],
  ] as const) {
    const before = calendarBoard(cadence, progress, boundary - 1);
    const after = calendarBoard(cadence, progress, boundary);
    assert.equal(before.endsAt, boundary);
    assert.equal(after.period, before.period + 1);
    assert.equal(after.orders.length, after.slots);
    assert.equal(new Set(after.orders.map(order => order.id)).size, after.slots);
    assert.notDeepEqual(after.orders.map(order => order.id), before.orders.map(order => order.id));
    assert.deepEqual(after, calendarBoard(cadence, progress, boundary + 1000));
    if (cadence === 'event') assert.notEqual(before.event?.title, after.event?.title);
  }
  assert.equal(orderPeriod('monthly', Date.parse('2028-02-28T22:00:00Z')).endsAt, Date.parse('2028-03-01T00:00:00Z'));
});

test('rotating boards cover a broad catalog with playable recipe guides', () => {
  const names = new Set<string>();
  for (let day = 0; day < 1100; day += 2) {
    for (const cadence of ORDER_CADENCES) {
      calendarBoard(cadence, emptyOrderProgress(), monday + day * ORDER_DAY_MS).orders.forEach(order => names.add(order.id));
    }
  }
  assert.ok(names.size >= 90, `only reached ${names.size} requests`);
  for (const name of names) {
    const owned = new Set(STARTER_ELEMENTS.map(item => item.name));
    for (const step of orderGuide(name)) {
      assert.ok(owned.has(step.first) && owned.has(step.second), name);
      assert.equal(BUILT_IN_PAIR_RECIPES[makePairKey(step.first,step.second)]?.result,step.result);
      owned.add(step.result);
    }
    assert.ok(owned.has(name), name);
  }
});

const crafts = (name: string, normal = 3): InfiniteElement => ({
  id: name.toLowerCase(), name, emoji: '✨', craftCount: normal + 1,
  copyCounts: { normal, shiny: 1 }, unlockedShiny: true,
});

test('scheduled delivery consumes the stipulated stock and rejects repeat, stale and clock rollback claims', () => {
  const economy = emptyEconomy();
  const board = calendarBoard('weekly', emptyOrderProgress(), monday);
  const order = board.orders[0];
  const item = crafts(order.id);
  assert.throws(() => applyOrderDelivery(economy,[crafts(order.id,1)],order.ticket,order.id,monday), /needs 2 normal copies/);
  const result = applyOrderDelivery(economy,[item],order.ticket,item.name,monday);
  assert.equal(availableCopies(item,result.economy,'normal'),1);
  assert.equal(availableCopies(item,result.economy,'shiny'),1);
  const progress = result.economy.orders!;
  assert.equal(orderReputation(progress),2);
  assert.equal(orderDeliveryCount(progress),1);
  assert.deepEqual(activeOrders(progress),activeOrders());
  assert.ok(validOrderProgress(JSON.parse(JSON.stringify(progress))));
  assert.equal(validOrderProgress({ ...progress, calendar: { ...progress.calendar, boards: { weekly: { period: board.period, claimed: [0,0] } } } }),false);
  assert.throws(() => applyOrderDelivery(result.economy,[item],order.ticket,item.name,monday),/changed/);
  assert.throws(() => applyOrderDelivery(result.economy,[item],order.ticket,item.name,board.endsAt),/changed/);
  const lastWeek = calendarBoard('weekly', progress, monday-1);
  assert.equal(lastWeek.locked,true);
  const old = lastWeek.orders[0];
  assert.throws(() => applyOrderDelivery(result.economy,[crafts(old.id)],old.ticket,old.id,monday-1),/changed/);
});

test('finishing an event grants its completion coins once and the next event starts fresh', () => {
  const board = calendarBoard('event', emptyOrderProgress(), monday);
  const inventory = board.orders.map(order => crafts(order.id));
  let economy = emptyEconomy();
  board.orders.forEach((order, index) => {
    const result = applyOrderDelivery(economy,inventory,order.ticket,order.id,monday);
    assert.equal(result.eventBonus, index === board.orders.length - 1 ? EVENT_COMPLETION_COINS : 0);
    assert.equal(result.economy.coins, economy.coins + result.reward);
    economy = result.economy;
  });
  assert.equal(calendarBoard('event',economy.orders!,monday).completed,board.slots);
  assert.equal(calendarBoard('event',economy.orders!,board.endsAt).completed,0);
  assert.equal(orderDeliveryCount(economy.orders),4);
  assert.throws(() => applyOrderDelivery(economy,inventory,board.orders[3].ticket,board.orders[3].id,monday),/changed/);
});
