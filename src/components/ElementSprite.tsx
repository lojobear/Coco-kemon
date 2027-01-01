import { arcadeOriginal } from '../lib/arcadeOriginals';
import { SpriteImage } from './SpriteImage';
import { livingSpriteMotion } from '../lib/livingSpriteMotion';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getElementEmoji } from '../lib/elementEmoji';
import { spriteVariantKey } from '../lib/spriteVariant';
import { generateMaterialSprite } from '../lib/pixelRenderer';
import { generateFreshPixelArt } from '../lib/freshPixelArt';
import { observeSpriteViewport } from '../lib/spriteViewport';
import type { Material } from '../types';

const motionQuery = '(prefers-reduced-motion: no-preference)';
const watchMotion = (listener: () => void) => {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};
const motionAllowed = () => window.matchMedia(motionQuery).matches;

function AnimatedStarter({ source, alt }: { source: string; alt: string }) {
  const animate = useSyncExternalStore(watchMotion, motionAllowed, () => false);
  return <SpriteImage src={animate ? source.replace('.png', '-motion.png') : source} alt={alt} draggable={false} decoding="async"/>;
}

/** Uploaded/rerolled art always wins. Generated defaults share one durable cache. */
export function ElementSprite({ name, custom, fallback, className = '', alt = '', idle = true, isShiny = false, category, animateStarter = false }: {
  name: string; custom?: string; fallback?: string; className?: string; alt?: string; idle?: boolean; isShiny?: boolean; category?: string; animateStarter?: boolean;
}) {
  const [art, setArt] = useState<{ key: string; url: string }>();
  // The first frame is ALWAYS a new hand-drawn pixel sprite, never a generic
  // emoji or empty box, including offline and while AI requests are queued.
  const freshArt = useMemo(() => generateFreshPixelArt(name), [name]);
  const [error, setError] = useState('');
  const [temporary, setTemporary] = useState<{ key: string; url: string }>();
  const [retry, setRetry] = useState(0);
  const host = useRef<HTMLSpanElement>(null);
  const motion = useMemo(() => livingSpriteMotion(name, category), [name, category]);
  const key = spriteVariantKey(name, isShiny);
  const normalKey = spriteVariantKey(name);
  useEffect(() => {
    const listener = (event: Event) => { if ((event as CustomEvent).detail === key) setRetry(n => n + 1); };
    window.addEventListener('oddkin-emoji-retry', listener);
    return () => window.removeEventListener('oddkin-emoji-retry', listener);
  }, [key]);
  useEffect(() => {
    if (custom && !isShiny) return;
    let cancelled = false;
    setError('');
    // Scrolling through an inventory should retrieve saved artwork, not queue
    // hundreds of new AI image requests just because the item is visible.
    const load = () => { void getElementEmoji(name, false, '', false, isShiny).then(async shinyUrl => {
      // Older collections have normal artwork but no separate shiny art yet.
      // Reuse it only as the base for a clearly recolored preview. Never save
      // that preview in the shiny cache or mislabel normal art as native shiny.
      const normalUrl = !shinyUrl && isShiny
        ? await getElementEmoji(name, false, '', false).catch(() => '') : '';
      if (cancelled) return;
      if (shinyUrl) setArt({ key, url: shinyUrl });
      else if (normalUrl) setArt({ key: normalKey, url: normalUrl });
      else {
        // The AI image service can exhaust its daily quota. Render an unmistakable
        // local pixel preview instead of leaving every ungenerated item as an emoji.
        // Never persist this temporary preview as finished AI art.
        try {
          const preview = generateFreshPixelArt(name);
          if (preview) setTemporary({ key, url: preview });
        } catch {
          // Browsers without a canvas can still display the item's emoji.
        }
      }
    }).catch(e => {
      if (cancelled) return;
      setError(e instanceof Error ? e.message : String(e));
      try {
        const preview = generateFreshPixelArt(name);
        if (preview) setTemporary({ key, url: preview });
      } catch {
        // Browser canvas unavailable: keep the original emoji as last resort.
      }
    }); };
    // Share one observer across the entire collection; lazy artwork reads do
    // not request AI and stop as soon as the sprite enters the viewport.
    const unobserve = host.current ? observeSpriteViewport(host.current, load) : (() => { load(); return () => undefined; })();
    return () => { cancelled = true; unobserve(); };
  }, [key, custom, retry, isShiny, normalKey]);
  const starter = name.trim().toLowerCase();
  const toyboxDefault = ['water', 'fire', 'wind', 'earth'].includes(starter) ? `/toybox/starter-v2/${starter}.png` : undefined;
  const ownShiny = isShiny && art?.key === key && Boolean(art.url);
  const url = (isShiny && ownShiny ? art?.url : undefined)
    || custom
    || (art?.key === key || (isShiny && art?.key === normalKey) ? art?.url : undefined)
    || arcadeOriginal(name)
    || toyboxDefault
    || (temporary?.key === key ? temporary.url : undefined);
  const useStarterFrames = animateStarter && !isShiny && toyboxDefault !== undefined && url === toyboxDefault;
  return <span ref={host} data-living-motion={motion} data-starter-motion={useStarterFrames || undefined} className={`element-emoji${idle ? ' sprite-idle' : ''}${isShiny ? ' boop-shiny-sprite' : ''}${ownShiny ? ' boop-shiny-authored' : ''} ${className}`} title={error ? `Sprite unavailable: ${error} Retry in Sprites.` : isShiny ? `Shiny variant of ${name}` : undefined}>
    {useStarterFrames ? <AnimatedStarter source={toyboxDefault} alt={alt || name}/> :
      <SpriteImage cleanMask={Boolean(url && url !== temporary?.url)} src={url || ((fallback?.startsWith('data:') || fallback?.startsWith('/')) ? fallback : freshArt)} alt={alt || name} draggable={false} decoding="async"/>}
    {!url && <span className="boop-preview-cue" title={error ? 'Artwork unavailable. Retry in Sprites.' : 'Preview artwork. Check Sprites for availability.'} aria-label={error ? 'Artwork unavailable' : 'Preview artwork'}>{error ? '!' : '…'}</span>}
  </span>;
}
// Legacy default art is a locally generated canvas image. Remember whether a
// particular saved image is the old default so repeated tab visits never
// redraw every 64x64 procedural thumbnail just to check that fact.
const proceduralDefaults = new Map<string, { source: string; signature: string; isDefault: boolean }>();
export function isProceduralDefault(material: Material): boolean {
  const source = material.customSpriteUrl;
  if (!source?.startsWith('data:image/png;base64,')) return false;
  const identity = material.id;
  const signature = JSON.stringify([material.canonicalName, material.spriteDescriptor, material.semanticTags]);
  const existing = proceduralDefaults.get(identity);
  if (existing && existing.source === source && existing.signature === signature) return existing.isDefault;
  const isDefault = source === generateMaterialSprite(material);
  if (proceduralDefaults.size >= 256) proceduralDefaults.delete(proceduralDefaults.keys().next().value!);
  proceduralDefaults.set(identity, { source, signature, isDefault });
  return isDefault;
}
export const MaterialSprite = React.memo(function MaterialSprite({ material, className, alt = '', idle = true, isShiny = false }: { material: Material; className?: string; alt?: string; idle?: boolean; isShiny?: boolean }) {
  const fresh = useMemo(() => generateFreshPixelArt(material.displayName), [material.displayName]);
  // Avoid synthesizing an unused legacy image for ordinary Craft discoveries.
  const legacyDefault = useMemo(() => isProceduralDefault(material), [material]);
  // Preserve uploaded or remotely saved artwork. A legacy procedurally
  // generated icon may be replaced with the new hand-authored preview.
  const custom = legacyDefault ? undefined : material.customSpriteUrl;
  return <ElementSprite name={material.displayName} category={material.category} custom={custom} fallback={fresh} className={className} alt={alt} idle={idle} isShiny={isShiny} />;
});
