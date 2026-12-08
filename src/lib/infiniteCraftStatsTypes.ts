import type { DiscoveryRecipe } from './infiniteCraftData';

declare module './infiniteCraftData' {
  interface InfiniteElement {
    craftCount?: number;
    shinyCraftCount?: number;
    firstCraftedAt?: number;
    lastCraftedAt?: number;
    recipeHistory?: Array<DiscoveryRecipe & {
      count: number;
      firstSeenAt: number;
      lastSeenAt: number;
    }>;
  }
}

export {};
