// Stable IDs and prices are part of the save format. Display order can change.
export const STUDIO_STYLE_COLLECTIONS = [
  'Arcade', 'Garden', 'Coastal', 'Cosmic', 'Workshop', 'Café',
  'Fantasy', 'Industrial', 'Retro', 'Winter',
] as const;

type StyleCollection = typeof STUDIO_STYLE_COLLECTIONS[number];
type FloorPattern = 'planks' | 'tiles' | 'plain';
type StyleRow = readonly [
  id: string, name: string, price: number, wall: string, floor: string, accent: string, pattern: FloorPattern,
];

const COLLECTIONS = {
  Arcade: [
    ['pixel-pop', 'Pixel Pop', 4500, '#302169', '#272144', '#ff78d4', 'tiles'],
    ['laser-lagoon', 'Laser Lagoon', 7000, '#133951', '#162941', '#64ffd4', 'tiles'],
    ['afterburn', 'Afterburn Arcade', 9500, '#562436', '#2d212a', '#ff864f', 'planks'],
    ['violet-voltage', 'Violet Voltage', 13000, '#391b60', '#271841', '#c2a0ff', 'plain'],
    ['high-score-hall', 'High Score Hall', 17500, '#212648', '#1e2639', '#ffe46e', 'tiles'],
  ],
  Garden: [
    ['moss-library', 'Moss Library', 5000, '#46624b', '#604939', '#c1e6ad', 'planks'],
    ['wisteria-walk', 'Wisteria Walk', 7200, '#726089', '#4a5469', '#f0c7ff', 'tiles'],
    ['citrus-glasshouse', 'Citrus Glasshouse', 9800, '#68783f', '#9a6e46', '#fff28d', 'tiles'],
    ['rainforest-room', 'Rainforest Room', 14200, '#154e47', '#243e36', '#a4ffb8', 'plain'],
    ['lotus-courtyard', 'Lotus Courtyard', 18800, '#496563', '#6c4660', '#ffc9e9', 'tiles'],
  ],
  Coastal: [
    ['salt-air', 'Salt Air Studio', 4200, '#5f8296', '#9e8064', '#e6fbff', 'planks'],
    ['coral-cove', 'Coral Cove', 6700, '#974d55', '#5b6665', '#ffca96', 'tiles'],
    ['tidal-glass', 'Tidal Glass', 9300, '#226c7a', '#254653', '#99f7ed', 'plain'],
    ['lighthouse-loft', 'Lighthouse Loft', 12800, '#3b557b', '#714d49', '#ffe3b4', 'planks'],
    ['midnight-reef', 'Midnight Reef', 17200, '#123746', '#222d50', '#8ee5ff', 'tiles'],
  ],
  Cosmic: [
    ['lunar-lab', 'Lunar Lab', 5400, '#48566c', '#303548', '#d1e5f9', 'tiles'],
    ['orbit-nine', 'Orbit Nine', 8200, '#242c68', '#394964', '#78e7ff', 'plain'],
    ['mars-dust', 'Mars Dust', 10500, '#783c36', '#56302e', '#ffba75', 'tiles'],
    ['nebula-suite', 'Nebula Suite', 15700, '#4e276a', '#2c224b', '#ffa1df', 'planks'],
    ['event-horizon', 'Event Horizon', 24000, '#1b2141', '#18192d', '#b7c5ff', 'tiles'],
  ],
  Workshop: [
    ['paper-plane', 'Paper Plane Studio', 3800, '#786d57', '#654d3a', '#fce6b1', 'planks'],
    ['blueprint-bay', 'Blueprint Bay', 6000, '#204e77', '#29394b', '#a5e4ff', 'tiles'],
    ['pottery-porch', 'Pottery Porch', 8700, '#9a5946', '#705243', '#ffd0a7', 'planks'],
    ['brass-bench', 'Brass Bench', 12000, '#586050', '#504433', '#e9b967', 'plain'],
    ['inventors-attic', 'Inventor’s Attic', 16400, '#624253', '#493a3c', '#ffcd93', 'tiles'],
  ],
  'Café': [
    ['matcha-morning', 'Matcha Morning', 4300, '#536c44', '#7c6048', '#f1e1aa', 'planks'],
    ['peach-patisserie', 'Peach Patisserie', 6600, '#a05e62', '#806074', '#ffe0b7', 'tiles'],
    ['espresso-corner', 'Espresso Corner', 9000, '#6b413a', '#4c3832', '#edba88', 'planks'],
    ['blueberry-bakery', 'Blueberry Bakery', 12300, '#4e4d87', '#594957', '#efe2ff', 'plain'],
    ['night-market-tea', 'Night Market Tea', 16600, '#323d56', '#573944', '#ffbd83', 'tiles'],
  ],
  Fantasy: [
    ['alchemists-den', 'Alchemist’s Den', 5500, '#54436e', '#3f3a49', '#e6b8ff', 'planks'],
    ['fae-court', 'Fae Court', 8400, '#315c4f', '#414a57', '#c6ffce', 'tiles'],
    ['dragon-ember', 'Dragon Ember', 11800, '#602937', '#493135', '#ffb477', 'plain'],
    ['moon-runes', 'Moon Runes', 15200, '#292f62', '#343556', '#bbdbff', 'tiles'],
    ['gilded-portal', 'Gilded Portal', 22000, '#482e4f', '#3c334c', '#ffdf91', 'planks'],
  ],
  Industrial: [
    ['foundry-floor', 'Foundry Floor', 4800, '#555962', '#393d45', '#ffcf76', 'tiles'],
    ['signal-tower', 'Signal Tower', 7300, '#2e5661', '#3d4848', '#9cece4', 'plain'],
    ['copperworks', 'Copperworks', 10200, '#785345', '#5c433a', '#efa680', 'planks'],
    ['subway-terminal', 'Subway Terminal', 13800, '#454d6c', '#3d4254', '#f0d9a3', 'tiles'],
    ['zero-pressure', 'Zero Pressure', 18700, '#2a4650', '#303c4b', '#d2faed', 'plain'],
  ],
  Retro: [
    ['soda-shop', 'Soda Shop', 4600, '#9c5260', '#5b6472', '#ffe4b8', 'tiles'],
    ['sunburst-78', 'Sunburst ’78', 7100, '#7f4b47', '#765a43', '#ffc66d', 'planks'],
    ['cassette-club', 'Cassette Club', 9700, '#49385f', '#374052', '#fba1bf', 'plain'],
    ['vhs-lounge', 'VHS Lounge', 13200, '#3b4c71', '#4a3f57', '#91f4e0', 'tiles'],
    ['analog-dream', 'Analog Dream', 17900, '#6c4783', '#3f3c62', '#e3bafb', 'planks'],
  ],
  Winter: [
    ['first-frost', 'First Frost', 5100, '#536d83', '#4c5e72', '#e1f7ff', 'tiles'],
    ['cocoa-cabin', 'Cocoa Cabin', 7700, '#754b43', '#5d4337', '#ffc79a', 'planks'],
    ['glacier-room', 'Glacier Room', 10700, '#3a6277', '#334967', '#92f7ff', 'plain'],
    ['snowlight-den', 'Snowlight Den', 14800, '#565d89', '#474767', '#efe9ff', 'tiles'],
    ['aurora-lodge', 'Aurora Lodge', 20400, '#243c60', '#302a55', '#92f7c9', 'planks'],
  ],
} as const satisfies Record<StyleCollection, readonly StyleRow[]>;

export type StudioStyleId = typeof COLLECTIONS[StyleCollection][number][0];

const COLLECTION_DESCRIPTIONS: Record<StyleCollection, string> = {
  Arcade: 'Glowing panels and arcade graphics.',
  Garden: 'Leafy murals and garden trellises.',
  Coastal: 'Rippled tiles and a seaside mural.',
  Cosmic: 'Orbit diagrams across a starfield.',
  Workshop: 'Drafting lines and tool-board grids.',
  'Café': 'Scalloped trim and bistro tile accents.',
  Fantasy: 'Wall runes and a floor sigil.',
  Industrial: 'Riveted panels and hazard stripes.',
  Retro: 'Bold stripes and repeating geometric prints.',
  Winter: 'Snowflake accents and crystalline trim.',
};

export const STUDIO_ROOM_STYLES = STUDIO_STYLE_COLLECTIONS.flatMap(collection =>
  COLLECTIONS[collection].map(([id, name, price, wall, floor, accent, pattern], design) => ({
    id, name, price, wall, floor, accent, pattern, collection, design,
    description: COLLECTION_DESCRIPTIONS[collection],
  })),
);

export const LEGACY_STUDIO_FINISHES = [
  { id: 'prism-arcade', name: 'Prism Arcade', price: 6000, description: 'Neon wall strips and a luminous grid floor.', wall: '#342154', floor: '#282142', accent: '#66f1ed', pattern: 'tiles', collection: 'Arcade' },
  { id: 'goldwood', name: 'Goldwood Lounge', price: 11000, description: 'Brass wall trim and diamond inlays.', wall: '#704438', floor: '#574031', accent: '#ffe3a0', pattern: 'planks', collection: 'Workshop' },
  { id: 'deep-space', name: 'Deep Space', price: 18000, description: 'A starfield above an illuminated floor trim.', wall: '#1c3448', floor: '#193942', accent: '#b9deff', pattern: 'tiles', collection: 'Cosmic' },
] as const;

export type LegacyStudioFinishId = typeof LEGACY_STUDIO_FINISHES[number]['id'];
export type StudioFinishId = LegacyStudioFinishId | StudioStyleId;
export const STUDIO_FINISHES = [...LEGACY_STUDIO_FINISHES, ...STUDIO_ROOM_STYLES];
export type StudioFinish = typeof STUDIO_FINISHES[number];

export function findStudioFinish(id: StudioFinishId | undefined): StudioFinish | undefined {
  return STUDIO_FINISHES.find(finish => finish.id === id);
}
