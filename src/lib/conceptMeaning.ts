/** Qualify only supported senses with clear context; never invent a second owned copy. */
const SENSES: Record<string, readonly (readonly [string, RegExp])[]> = {
  crush: [
    ['drink', /\b(?:soda|soft drinks?|drinks?|beverage|cola|fizzy|carbonated|orange pop|orange crush)\b/i],
    ['action', /\b(?:hammer|mallet|pestle|pulveriz\w*|pulveris\w*|smash\w*|shatter\w*|grind\w*|flatten\w*|squash\w*|crushing force|verb)\b/i],
    ['romance', /\b(?:love|romantic|romance|infatuat\w*|attraction|admirer|sweetheart|flirt\w*|smitten)\b/i],
    ['compaction', /\b(?:compactor|compaction|scrapyard|wrecking yard|crumpled car)\b/i],
  ],
  pitch: [['music', /\b(?:note|tone|frequency|melody|sound)\b/i], ['baseball', /\b(?:baseball|pitcher|batter)\b/i], ['tar', /\b(?:asphalt|tar|resin)\b/i]],
  spring: [['season', /\b(?:season|winter|flowers|bloom)\b/i], ['coil', /\b(?:coil|metal|mechanical|suspension)\b/i], ['water', /\b(?:groundwater|aquifer|water source|hot water)\b/i]],
  jam: [['fruit', /\b(?:berries|fruit|preserve|toast|strawberry)\b/i], ['traffic', /\b(?:traffic|cars|highway|congestion)\b/i], ['music', /\b(?:improvise|band|musicians|music)\b/i]],
  smoker: [['barbecue', /\b(?:barbecue|barbeque|bbq|brisket|grill|meat|wood chips|smoking food)\b/i], ['cigarettes', /\b(?:cigarette|cigarettes|tobacco|nicotine|smoking person)\b/i]],
  bass: [['fish', /\b(?:fish|fishing|lake|freshwater)\b/i], ['instrument', /\b(?:guitar|instrument|music|strings)\b/i]],
  mouse: [['computer', /\b(?:computer|cursor|click|usb)\b/i], ['animal', /\b(?:rodent|animal|cheese|mammal)\b/i]],
  bat: [['sports', /\b(?:baseball|cricket|sports|batter)\b/i], ['animal', /\b(?:mammal|animal|nocturnal|cave)\b/i]],
  crane: [['machine', /\b(?:construction|lifting|machine|hoist)\b/i], ['bird', /\b(?:bird|feathers|wetland)\b/i]],
  seal: [['animal', /\b(?:mammal|flippers|marine|animal)\b/i], ['stamp', /\b(?:wax|stamp|document|emblem)\b/i]],
  bank: [['finance', /\b(?:money|finance|loan|deposit)\b/i], ['river', /\b(?:river|shore|stream)\b/i]],
};
export const MEANING_GUIDE = 'Respect the meaning in parentheses on each input. For any ambiguous result, including a brand, verb or feeling, append a short, reusable meaning in parentheses. Examples include Crush (drink), Crush (action), Crush (romance), Crush (compaction), Mouse (computer) and Mouse (animal). Explain the intended meaning through both ingredients. Leave unambiguous names alone.';

interface MeaningContext {
  explanation?: string;
  description?: string;
  category?: string;
  connection?: string;
  recipe?: { first: string; second: string };
}

const crushAliases = new Map([
  ['soda','drink'], ['soft drink','drink'], ['beverage','drink'], ['orange soda','drink'],
  ['verb','action'], ['crushing','action'], ['smash','action'],
  ['feeling','romance'], ['emotion','romance'], ['infatuation','romance'], ['romantic','romance'],
  ['car crusher','compaction'], ['crushed car','compaction'],
]);

/** The qualifier travels with the name through existing IDs, recipes, saves and artwork keys. */
export function qualifiedConceptName(name: string, context: string | MeaningContext = ''): string {
  const clean = name.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const explicit = clean.match(/^crush\s*\(([^()]+)\)$/i);
  if (explicit) {
    const qualifier = explicit[1].trim().toLowerCase();
    return clean.slice(0,5) + ' (' + (crushAliases.get(qualifier) || qualifier) + ')';
  }
  if (/\([^()]+\)$/.test(clean)) return clean.replace(/\((?:barbeque|bbq)\)$/i, '(barbecue)').replace(/\(cigarette\)$/i, '(cigarettes)');
  const key = clean.toLowerCase();
  if (!Object.hasOwn(SENSES, key)) return clean;
  const data = typeof context === 'string' ? { explanation: context } : context;
  const inputs = [data.recipe?.first, data.recipe?.second].filter(Boolean).join(' ');
  const evidence = [data.explanation, data.description, inputs].filter(Boolean).join(' ');
  if (key === 'crush' && /\b(?:car|vehicle|automobile)\b/i.test(evidence) &&
      /\b(?:pressure|compactor|scrapyard|hydraulic press)\b/i.test(evidence)) return clean + ' (compaction)';

  // Prefer concrete evidence. Broad legacy shelves are only a fallback.
  const matching = SENSES[key].filter(([, pattern]) => pattern.test(evidence));
  if (matching.length === 1) return clean + ' (' + matching[0][0] + ')';
  if (matching.length > 1) return clean;
  if (key === 'crush') {
    const hint = [data.category, data.connection].join(' ');
    if (/\b(?:drink|beverage|soda|food)\b/i.test(hint)) return clean + ' (drink)';
    if (/\b(?:romance|emotion|feeling)\b/i.test(hint)) return clean + ' (romance)';
    if (/\b(?:verb|action)\b/i.test(hint)) return clean + ' (action)';
  }
  return clean;
}

export function pairConceptName(outcome: MeaningContext & {result:string}, first:string, second:string):string {
  return qualifiedConceptName(outcome.result, { ...outcome, recipe: {first, second} });
}

export function displayConceptName(item: MeaningContext & {name: string}): string {
  const qualified = qualifiedConceptName(item.name, item);
  return Object.hasOwn(SENSES, qualified.toLowerCase()) ? qualified + ' (unspecified)' : qualified;
}

export function meaningCategory(name: string): string | undefined {
  const key = name.toLowerCase();
  if (/^(?:smoker \(barbecue\)|bass \(instrument\)|bat \(sports\)|seal \(stamp\))$/.test(key)) return key.startsWith('bass') ? 'Arts & Music' : 'Tools & Objects';
  if (/^(?:smoker \(cigarettes\))$/.test(key)) return 'People & Professions';
  if (/^(?:bass \(fish\)|mouse \(animal\)|bat \(animal\)|crane \(bird\)|seal \(animal\))$/.test(key)) return 'Animals';
  if (/^(?:mouse \(computer\)|crane \(machine\))$/.test(key)) return 'Technology';
  if (key === 'bank (river)') return 'Places & Geography';
  if (key === 'bank (finance)') return 'Buildings & Structures';
  const qualifier=key.match(/\(([^()]+)\)$/)?.[1];
  const categories: Record<string,string> = {
    drink:'Food & Drink',beverage:'Food & Drink',soda:'Food & Drink',
    action:'Language & Ideas',verb:'Language & Ideas',romance:'Language & Ideas',compaction:'Vehicles',
    baseball:'Sports & Recreation',tar:'Materials & Minerals',season:'Weather & Climate',
    coil:'Tools & Objects',water:'Elements & Energy',traffic:'Vehicles',
    animal:'Animals',bird:'Animals',fish:'Animals',snake:'Animals',
    computer:'Technology',programming:'Technology',software:'Technology',language:'Technology',
    instrument:'Arts & Music',music:'Arts & Music',color:'Arts & Music',
    food:'Food & Drink',fruit:'Food & Drink',coffee:'Food & Drink',
    person:'People & Professions',profession:'People & Professions',
    country:'Places & Geography',island:'Places & Geography',river:'Places & Geography',
    planet:'Space & Cosmos',element:'Materials & Minerals',metal:'Materials & Minerals',gemstone:'Materials & Minerals',
    mythology:'Fantasy & Mythology',god:'Fantasy & Mythology',
  };
  return qualifier && Object.hasOwn(categories, qualifier) ? categories[qualifier] : undefined;
}
