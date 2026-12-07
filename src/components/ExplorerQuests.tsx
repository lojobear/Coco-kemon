import { useEffect, useMemo, useState } from 'react';
import { Check, Compass } from 'lucide-react';
import { earnedDiscoveries, explorerQuests } from '../lib/explorerProgress';
import { getCollectionStats } from '../lib/elementStats';
import type { InfiniteElement } from '../lib/infiniteCraftData';
import { readEconomy } from '../lib/saveData';
import { orderDeliveryCount } from '../lib/orderProgress';

export function ExplorerQuests({ elements, goldPages, onCraft }: {
  elements: InfiniteElement[];
  goldPages: number;
  onCraft: () => void;
}) {
  const [, setDate] = useState(() => new Date().toDateString());
  useEffect(() => {
    const refresh = () => setDate(new Date().toDateString());
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const discoveries = useMemo(() => earnedDiscoveries(elements), [elements]);
  const totals = useMemo(() => getCollectionStats(elements), [elements]);
  const orders = orderDeliveryCount(readEconomy().orders);
  const groups = explorerQuests(discoveries, {
    crafts: totals.totalCrafts, recipes: totals.uniqueRecipes, goldPages, orders,
  });

  return <section className="boop-explorer-quests" aria-label="Explorer quests">
    <div className="boop-passport-header">
      <div><h2><Compass size={22} /> Explorer quests</h2>
        <p>Play as usual. Quests track your discoveries and milestones automatically.</p>
      </div>
      <button type="button" className="boop-album-outline-button" onClick={onCraft}>Go to Craft</button>
    </div>
    <div className="boop-quest-groups">{groups.map(group => {
      const complete = group.quests.filter(quest => quest.current >= quest.target).length;
      return <section className="boop-profile-panel" key={group.id}>
        <h3>{group.title} <small>{complete}/{group.quests.length} complete</small></h3>
        <p>{group.schedule}</p>
        <div className="boop-profile-milestones">{group.quests.map(quest => {
          const progress = Math.min(quest.current, quest.target);
          return <div key={quest.title}>
            <strong>{progress === quest.target && <Check size={16} aria-label="Complete" />} {quest.title}</strong>
            <span>{progress}/{quest.target}</span>
            <progress aria-label={quest.title} value={progress} max={quest.target} />
          </div>;
        })}</div>
      </section>;
    })}</div>
  </section>;
}
