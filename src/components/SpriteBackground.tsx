import { useEffect, useMemo, useState } from 'react';
import { earnedDiscoveries } from '../lib/explorerProgress';
import { readCraftElements, SAVE_CHANGED_EVENT, SAVE_IMPORTED_EVENT } from '../lib/saveData';
import { CraftSprite, CraftSprites } from './CraftSprite';
import type { SpriteRotation } from './BackgroundControls';

const SPRITE_SLOTS = 6;

export function SpriteBackground({ rotation }: { rotation: SpriteRotation }) {
  const [elements, setElements] = useState(readCraftElements);
  const [offset, setOffset] = useState(0);
  const discoveries = useMemo(() => earnedDiscoveries(elements), [elements]);
  const art = useMemo(() => new Map(discoveries.flatMap(item => item.customSpriteUrl
    ? [[item.name.toLowerCase(), item.customSpriteUrl] as const] : [])), [discoveries]);

  useEffect(() => {
    const refresh = () => setElements(readCraftElements());
    window.addEventListener(SAVE_CHANGED_EVENT, refresh);
    window.addEventListener(SAVE_IMPORTED_EVENT, refresh);
    refresh();
    return () => {
      window.removeEventListener(SAVE_CHANGED_EVENT, refresh);
      window.removeEventListener(SAVE_IMPORTED_EVENT, refresh);
    };
  }, []);

  useEffect(() => {
    if (rotation === 'still' || discoveries.length < 2) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    const schedule = () => {
      window.clearInterval(timer);
      if (document.hidden || motion.matches) return;
      const step = discoveries.length > SPRITE_SLOTS ? SPRITE_SLOTS : 1;
      timer = window.setInterval(() => {
        if (!document.hidden && !motion.matches) setOffset(value => (value + step) % discoveries.length);
      }, rotation === 'quick' ? 10_000 : 30_000);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    motion.addEventListener('change', schedule);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', schedule);
      motion.removeEventListener('change', schedule);
    };
  }, [discoveries.length, rotation]);

  const visible = Array.from({ length: Math.min(discoveries.length, SPRITE_SLOTS) },
    (_, index) => discoveries[(offset + index) % discoveries.length]);
  return <CraftSprites.Provider value={art}>
    <div className="boop-sprite-background" aria-hidden="true">
      {visible.map(item => <div key={item.id} data-discovery={item.name}>
        <CraftSprite name={item.name} emoji={item.emoji} category={item.category} idle={false} />
      </div>)}
    </div>
  </CraftSprites.Provider>;
}
