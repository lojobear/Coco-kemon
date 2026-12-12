import { CANONICAL_INFINITE_CRAFT_RECIPES, makePairKey } from './infiniteCraftData.js';
import { CULTURE_RECIPES } from './cultureRecipes.js';
import { TRAIL_RECIPES } from './discoveryTrails.js';
import { PLAYFUL_RECIPES } from './playfulRecipes.js';
/** Discoveries recovered from retired collections that lacked a permanent recipe. */
export const RETIRED_COLLECTOR_RECIPES = {
  [makePairKey('Swamp', 'Water')]: { result: 'Peat', emoji: '🌿', category: 'Plants & Nature', connection: 'ecology', explanation: 'Waterlogged swamp plants accumulate as peat because low oxygen slows decay.' },
  [makePairKey('Stone', 'Earth')]: { result: 'Earthworks', emoji: '⛰️', category: 'Buildings & Structures', connection: 'function', explanation: 'Piled earth and placed stones reshape the ground into banks and terraces.' },
  [makePairKey('Sandstorm', 'Fire')]: { result: 'Pyroclastic Flow', emoji: '🌋', category: 'Science & Medicine', connection: 'science', explanation: 'A pyroclastic flow has a sandstorm’s moving particles and fire’s searing heat.' },
  [makePairKey('Stone', 'Wave')]: { result: 'Pebble Beach', emoji: '🏖️', category: 'Places & Geography', connection: 'geography', explanation: 'Waves roll and sort stones along the shore until they form a pebble beach.' },
  [makePairKey('Plant', 'Tree')]: { result: 'Afforestation', emoji: '🌱', category: 'Plants & Nature', connection: 'ecology', explanation: 'Planting enough trees on open land can establish a new forest.' },
  [makePairKey('Steam', 'Sword')]: { result: 'Turbine Blade', emoji: '⚙️', category: 'Technology', connection: 'technology', explanation: 'A sword supplies the blade shape, while steam supplies the flow that turns the turbine.' },
  [makePairKey('Iceberg', 'Thunderstorm')]: { result: 'Iceberg Drift', emoji: '🧊', category: 'Places & Geography', connection: 'geography', explanation: 'A thunderstorm’s winds can push a floating iceberg across the water.' },
};

/** Shared deterministic precedence: new playful routes never replace existing
 * authored combinations. The server may also resolve legacy Foundry pairs. */
export const BUILT_IN_PAIR_RECIPES:Record<string,{result:string;emoji:string;explanation?:string;connection?:string;category?:string}> = {
  ...RETIRED_COLLECTOR_RECIPES, ...PLAYFUL_RECIPES, ...CULTURE_RECIPES, ...TRAIL_RECIPES, ...CANONICAL_INFINITE_CRAFT_RECIPES,
};
