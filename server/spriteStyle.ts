/** Boop v19 slightly larger, sharper isometric furni style, preserving the approved look.
 * No image input is sent to the AI; reroll isolation remains enabled. */
export const BOOP_SPRITE_ART_STYLE_LEGACY = [
 'BOOP v19 COMPACT ISOMETRIC FURNI PIXEL ART. Illustrate only the named subject as a charming small retro game-object sprite, like classic virtual-hotel furniture, independently from every other sprite.',
 'Use a 2:1 isometric or slight three-quarter object view, showing its top and side faces where appropriate. Center in a 112x112 canvas; the item occupies roughly 55–70% of canvas width and height, about 62–76 pixels, with clear transparent margins.',
 'Precise 1–2px local-colour stair-stepped outlines and small dark accents; slightly finer, separated pixel clusters for readable seams, facets, textures and material edges. Add one or two tiny subject-specific details, plus tidy highlights and stepped shading. Avoid thick uniform black sticker outlines, tiny muddy noise, oversized full-frame heroes and flat badges.',
 'Subject-specific bright 20–48 flat pixel colours only where the object needs them; distinct light/mid/shadow groups and crisp one-pixel specular highlights. Preserve material textures, functional anatomy and strong readability without muddy universal brown tint, blur, anti-aliased edges, dithering haze or noise.',
 'Each item has a distinct recognizable silhouette, not a generic cube, plate, crate or pedestal unless the subject actually is one. No unrelated accessories or previous-image motifs.',
 'One isolated pixel-art object on absolutely uniform #FF00FF magenta chroma background for transparency removal. No floor, scenery, cast shadow, frame, writing or extra subjects.',
 'Rerolls are fresh standalone depictions; never reuse the prior subject or image. Crisp hard-edged pixels only; no photoreal 3D rendering or disconnected fragments.'
].join('\n');
export const BOOP_SPRITE_ART_STYLE = [
 'BOOP v19 COMPACT ISOMETRIC FURNI PIXEL ART. Draw one recognizable collectible of the named subject, with its actual shape and materials.',
 'Use a 2:1 isometric or slight three-quarter view. Center in a 112x112 canvas, with the object occupying 55–70% and clear margins.',
 'Use 20–48 flat pixel colours, broad stepped shading, a thin dark local-colour outline, and one or two tiny subject-specific details.',
 'Output a single crisp silhouette isolated on uniform #FF00FF for clean transparency. Keep details connected rather than disconnected fragments, with clear local hues in place of a muddy universal brown tint.',
].join('\n');
export const SPRITE_SHAPE_DIRECTION = 'Build the silhouette from the named subject before choosing perspective. Follow its real outline and proportions on every side. Keep the same natural material across adjoining faces unless the subject actually has a material boundary. Use a subject-defined silhouette with no display base.';

/**
 * Translate actions, abstract concepts and unusual discoveries into a specific
 * visual subject before asking an image model to draw the sprite.
 * An activity must never be silently depicted as a coloured cube or tile.
 */
const SENSE_ART = new Map([
  ['crush (drink)', 'An upright chilled orange soda bottle with bright citrus slices on its unlettered label, bubbles in the liquid and beads of condensation.'],
  ['crush (action)', 'A heavy hammer striking a rock at the instant it splits, with jagged stone chips flying from the impact.'],
  ['crush (romance)', 'A blushing heart with shy eyes, rosy cheeks and a tiny second heart floating above it.'],
  ['crush (compaction)', 'A crumpled car compressed by a scrapyard press, with buckled doors and tilted wheels still visible.'],
]);

export function senseArtDirection(name: string): string {
  const key = name.trim().toLowerCase();
  const specific = SENSE_ART.get(key);
  if (specific) return specific;
  const match = key.match(/^(.+) \(([^()]{1,48})\)$/u);
  if (!match) return '';
  return `Show only the ${JSON.stringify(match[2])} meaning of ${JSON.stringify(match[1])}. The parentheses clarify the subject. Never draw the words. Depict an action at its defining moment, an object by its identifying shape, or a feeling as a visual metaphor.`;
}

export function spriteSubjectDirection(name: string): string {
  const value = name.trim().toLowerCase();
  if (/acoustic lantern|sound lantern|sonic lantern/i.test(value))
    return 'Depict an unmistakable hanging camping lantern: round glass chamber glowing golden-orange, metal handle arch and feet, with three tiny cyan sound-wave arcs from its vent. Clear lantern anatomy, ONE coherent centered object, not a long abstract antenna or disconnected fragments.';
  if (/echo archive|sound archive|audio archive/i.test(value))
    return 'Depict a recognizable vintage audio tape archive: ONE upright cassette with two visible circular tape reels inside a rectangular silver-grey housing and tiny cyan echo-wave lines beside it. Strong continuous outline; no horizontal noise bands, blue glitch bars, stripes or fragmented floating pieces.';
  if (/\bglassblow(?:ing|er|n)?\b|\bmolten glass\b|\bblowpipe\b/i.test(value))
    return 'Depict an actual traditional glassblowing scene as ONE coherent collectible: a long metal blowpipe held diagonally with a large glowing orange molten glass bubble at the tip, shaped into a translucent blue-green glass vase, with visible rim, neck, reflections and heat. The tube and molten glass are the focus. NOT a cube, tile, box, block, diamond or square.';
  if (/\bspace rations?\b|\bastronaut (?:meal|food)\b|\bration pack\b/i.test(value))
    return 'Depict a distinct space food ration KIT: an open silver foil pouch with visible colourful prepared food inside, a small vacuum-sealed meal packet, and compact drink sachet. Recognizable food textures, metallic seals and packet folds. NOT a flat square plate, abstract diamond, geometric slab, empty block or crate.';
  if (/\b(?:weaving|pottery|painting|blacksmithing|glassmaking|carpentry|forging|baking|fishing|gardening|mining|cooking|engraving)\b/i.test(value))
    return 'This is an ACTIVITY. Represent the activity using its most iconic real, visually identifiable tool together with a distinct finished product. E.g., pottery means potter wheel and shaped clay pot; fishing means rod and recognizable fish; baking means loaf and rolling pin. Never an abstract material cube.';
  if (/\b(?:rations?|provisions|supplies|lunch|meal|snack|breakfast|dinner)\b/i.test(value))
    return 'Depict identifiable food ingredients or a complete plated meal and its container. Show actual recognizable food, contrasting textures and distinct components. A flat generic diamond is unacceptable.';
  if (/\b(?:dream|memory|emotion|energy|knowledge|idea|thought|time|sound)\b/i.test(value))
    return 'This is an ABSTRACT IDEA. Choose an iconic pictorial metaphor with recognizably shaped real objects (e.g. hourglass for time, cassette or bell for sound, book with luminous pages for knowledge), not a cube, blob, plate, diamond or invented geometric token.';
  return 'Choose a concrete shape recognizable by its outline alone. For a compound name, start with the silhouette of the main object or creature and adapt it to the modifier. For abstract names, choose one recognizable physical metaphor.';
}

/**
 * The model must not interpret the old brown references as a universal palette.
 * These instructions come from the actual NAME, with a varied deterministic
 * accent for strange/fictional names that do not fit a known material.
 */
const PALETTE_RULES: Array<{ matches: RegExp; direction: string }> = [
  { matches: /\b(?:forest|tree|leaf|plant|grass|moss|fern|ivy|cactus|herb|vine|jungle|flower)\b/i,
    direction: 'Vegetation should be lush emerald, lime, jade or mint, with distinct leaf shapes and perhaps naturally-coloured blossoms; never recolour the foliage brown.' },
  { matches: /\b(?:water|sea|ocean|rain|river|pond|lake|ice|frost|snow|glacier|cloud|mist|steam|wave)\b/i,
    direction: 'Aquatic or ice elements: crisp azure, teal, turquoise, cobalt or icy white. Use transparent-looking cool shaded planes; avoid any tan or brown.' },
  { matches: /\b(?:flame|fire|lava|ember|sun|solar|inferno|volcano|magma|heat)\b/i,
    direction: 'Heat and fire: hot scarlet, red-orange, vivid yellow with small bright centres; no universal brown shadow wash.' },
  { matches: /\b(?:tech|robot|cyber|machine|screen|phone|console|computer|battery|radio|electric|laser|pixel|arcade|digital)\b/i,
    direction: 'Tech and electronics: cool silver/graphite casing plus unique glowing cyan, royal blue, vivid red or green parts. Do not substitute wood or copper casing.' },
  { matches: /\b(?:gem|jewel|ruby|sapphire|emerald|diamond|crystal|magic|spell|wizard|potion|nebula|galaxy|cosmic|star)\b/i,
    direction: 'Magical/crystalline: rich saturated purple, sapphire, fuchsia, turquoise or bright gemstone hues with clean angular facets; no brown by default.' },
  { matches: /\b(?:berry|cherry|strawberry|apple|tomato|heart|rose|pepper)\b/i,
    direction: 'Fruit or red-flower elements: glossy cherry red, coral, ruby or leaf green with light peach highlights; never beige by default.' },
  { matches: /\b(?:fruit|pears?|peach|plum|banana|melon|avocado|pineapple|citrus|grape|kiwi|mango|papaya|guava)\b/i,
    direction: 'Use the fresh fruit’s natural flesh, peel and seed colours. Shade the same flesh and peel around the sides, including any visible cut surface.' },
  { matches: /\b(?:metal|steel|iron|chrome|silver|aluminum|aluminium|glass|mirror|ceramic)\b/i,
    direction: 'Metal, glass and ceramics: pale silver, blue-gray, turquoise or clean white highlights appropriate to the actual material, not a brown tint.' },
  { matches: /\b(?:bread|toast|burger|steak|chocolate|wood|treehouse|oak|log|leather|coffee|biscuit)\b/i,
    direction: 'Use warm brown ONLY on naturally brown ingredients or named wood/leather, with other ingredients in their true independent bright colours (tomato red, lettuce green, cheese yellow).' },
];
const INVENTED_PALETTES = [
  'Distinct bright cyan and midnight teal with a little clean white',
  'Distinct coral-pink and vivid raspberry with a warm cream highlight',
  'Distinct electric indigo and violet with light lilac highlights',
  'Distinct jade green and chartreuse with a cool ivory highlight',
  'Distinct cobalt blue and golden yellow with light cream accents',
  'Distinct fresh turquoise and tomato-red with light sky-blue accents',
  'Distinct rosy magenta and pale blue with cool pearl highlights',
  'Distinct ultramarine and mint green with white highlights',
];

/** Palette is varied by name but must not override the real identity/material. */
export function spriteColorDirection(name: string): string {
  const normalized = name.trim().toLowerCase();
  const matching = PALETTE_RULES.find(rule => rule.matches.test(normalized));
  if (matching) return matching.direction;
  let hash = 2166136261;
  for (const char of normalized) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const palette = INVENTED_PALETTES[(hash >>> 0) % INVENTED_PALETTES.length];
  return `For a recognizable subject, keep its real colours on every visible face. Only for a wholly invented subject, use ${palette} if it suits the material.`;
}
