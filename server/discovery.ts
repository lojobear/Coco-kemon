import type { Material, Oddkin, Process } from '../src/types.js';
import { record, text, color } from '../src/lib/validation.js';
import { pairConceptName } from '../src/lib/conceptMeaning.js';
import { validNewElementName } from '../src/lib/infiniteCraftData.js';

export type ConceptConnection =
  | 'science'
  | 'function'
  | 'appearance'
  | 'mythology'
  | 'wordplay'
  | 'chemistry'
  | 'physics'
  | 'biology'
  | 'ecology'
  | 'technology'
  | 'history'
  | 'geography'
  | 'food'
  | 'pop-culture'
  | 'brand'
  | 'character'
  | 'comedy'
  | 'language';

export interface ConceptDNA {
  parents: [string, string];
  domains: string[];
  properties: string[];
  functions: string[];
  material?: string;
  state: 'solid' | 'liquid' | 'gas' | 'plasma' | 'energy' | 'abstract' | 'unknown';
  living: boolean;
  edible: boolean;
  powered: boolean;
  temperature: 'cold' | 'ambient' | 'hot' | 'variable' | 'unknown';
  scale: 'tiny' | 'small' | 'human' | 'large' | 'massive' | 'abstract' | 'unknown';
  chainPotential: number;
}

export interface ConceptResult {
  result: string;
  emoji: string;
  category?: string;
  explanation?: string;
  connection?: string;
  dna?: ConceptDNA;
  engineScore?: number;
  chainPotential?: number;
}

type Candidate = {
  result: string;
  emoji: string;
  explanation: string;
  connection: ConceptConnection;
  coherence?: number;
  surprise?: number;
  inputFit?: number;
  recognizability?: number;
  chainPotential?: number;
  novelty?: number;
};

const CONNECTIONS = new Set<ConceptConnection>([
  'science', 'function', 'appearance', 'mythology', 'wordplay',
  'chemistry', 'physics', 'biology', 'ecology', 'technology',
  'history', 'geography', 'food', 'pop-culture', 'brand',
  'character', 'comedy', 'language',
]);

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'inside', 'that', 'this', 'these', 'those',
  'its', 'their', 'then', 'than', 'over', 'under', 'through', 'using', 'use', 'used', 'becomes',
  'become', 'forms', 'form', 'creates', 'create', 'makes', 'make', 'made', 'both', 'each', 'when',
]);

const GENERIC_TERMS = new Set([
  'thing', 'object', 'stuff', 'mixture', 'fusion', 'hybrid', 'combo', 'entity', 'concept',
  'creation', 'compound', 'material', 'item', 'creature', 'being', 'product',
]);

const OVERUSED_ROOTS = [
  'quantum', 'cosmic', 'matrix', 'core', 'shard', 'crystal', 'neo', 'proto', 'mega', 'ultra',
  'fusion', 'hybrid', 'aether', 'void', 'stellar', 'energy', 'element', 'essence', 'orb',
];

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  chemistry: ['chemical', 'molecule', 'atom', 'acid', 'base', 'reaction', 'compound', 'element', 'salt', 'gas'],
  physics: ['energy', 'force', 'gravity', 'light', 'wave', 'pressure', 'motion', 'electric', 'magnetic', 'quantum'],
  biology: ['animal', 'plant', 'cell', 'organism', 'species', 'life', 'living', 'gene', 'blood', 'bone'],
  ecology: ['forest', 'ocean', 'river', 'ecosystem', 'habitat', 'climate', 'wildlife', 'reef', 'desert'],
  technology: ['machine', 'computer', 'robot', 'engine', 'device', 'digital', 'network', 'software', 'tool', 'mechanical'],
  mythology: ['myth', 'god', 'goddess', 'dragon', 'unicorn', 'phoenix', 'spirit', 'legend', 'magic'],
  geography: ['mountain', 'island', 'continent', 'country', 'city', 'river', 'ocean', 'valley', 'volcano'],
  history: ['ancient', 'empire', 'king', 'queen', 'medieval', 'historic', 'war', 'dynasty', 'civilization'],
  food: ['food', 'eat', 'edible', 'cook', 'bread', 'fruit', 'meat', 'soup', 'drink', 'dessert'],
  language: ['word', 'name', 'phrase', 'pun', 'language', 'letter', 'sound', 'meaning'],
  culture: ['movie', 'game', 'character', 'brand', 'music', 'comic', 'show', 'celebrity', 'pokemon'],
  time: ['time', 'clock', 'hour', 'day', 'night', 'future', 'past', 'age'],
};

const FUNCTION_WORDS = [
  'measure', 'store', 'protect', 'transport', 'cut', 'light', 'heat', 'cool', 'fly', 'swim',
  'grow', 'eat', 'power', 'communicate', 'build', 'heal', 'attack', 'defend', 'contain', 'signal',
  'explode', 'freeze', 'burn', 'filter', 'clean', 'connect', 'move', 'carry', 'write', 'read', 'see',
];

const PROPERTY_KEYWORDS = [
  'hot', 'cold', 'wet', 'dry', 'metallic', 'wooden', 'glass', 'stone', 'rock', 'liquid', 'solid',
  'gas', 'electric', 'magnetic', 'organic', 'crystal', 'frozen', 'fiery', 'bright', 'dark', 'soft',
  'hard', 'sharp', 'heavy', 'lightweight', 'transparent', 'poisonous', 'sweet', 'salty', 'spicy',
];

const resultUsage = new Map<string, number>();
const conceptRegistry = new Map<string, ConceptDNA>();
const recentResults: string[] = [];

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function words(s: string): string[] {
  return (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(Boolean);
}

function meaningfulTokens(s: string): string[] {
  return words(s).filter(w => w.length >= 3 && !STOP_WORDS.has(w));
}

function unique(values: string[], limit: number): string[] {
  return [...new Set(values.filter(Boolean))].slice(0, limit);
}

function hasIngredientReference(explanation: string, ingredient: string): boolean {
  const compactExplanation = normalize(explanation);
  const compactIngredient = normalize(ingredient);
  if (compactIngredient && compactExplanation.includes(compactIngredient)) return true;
  const explanationTokens = new Set(meaningfulTokens(explanation));
  return meaningfulTokens(ingredient).some(token => explanationTokens.has(token));
}

function lexicalOverlap(result: string, ingredient: string): boolean {
  const resultTokens = new Set(meaningfulTokens(result));
  return meaningfulTokens(ingredient).some(token => resultTokens.has(token));
}

/**
 * Independent quality gate for both freshly generated results and cache migration.
 * Rejects cosmetic recipes and single-parent renames before the scoring model
 * can reward them for repeating familiar ingredient tokens.
 *
 * This is intentionally narrow: real composite nouns such as "Sea Lion",
 * "Snow Globe" or "Fire Truck" are allowed when they are genuinely distinct.
 */
const DIRECT_SYNONYM_FAMILIES = [
  ['bbq', 'barbecue', 'barbeque', 'grill', 'grilling'],
  ['tv', 'television'],
  ['car', 'automobile'],
  ['bike', 'bicycle'],
  ['sofa', 'couch'],
  ['phone', 'telephone', 'cellphone', 'cell phone'],
  ['soda', 'soft drink', 'pop'],
  ['tornado', 'twister'],
  ['movie', 'film'],
  ['photo', 'photograph'],
];

/**
 * The server cannot independently look up whether an arbitrary phrase is an
 * established compound noun, so allow a small, explicit set of known real
 * concepts instead of automatically trusting ALL vocabulary from the inputs.
 * Server-side canonical recipes bypass the AI heuristic.
 */
const ESTABLISHED_COMPOUNDS = new Set([
  'fire truck', 'sea lion', 'snow globe', 'ice cream', 'peanut butter',
  'hot dog', 'french toast', 'apple pie', 'solar system', 'pot of gold',
  'electric grill', 'cloud nine', 'dark web', 'turkish delight',
  'coffee cake', 'rain forest', 'sand castle', 'salt water', 'blue moon',
  'flying fish', 'black hole', 'sea horse', 'coffee table', 'rain bow',
]);
const GENERIC_RENAME_TERMS = new Set([
  'delight','treat','special','surprise','dream','magic','mystery','wonder',
  'creation','fusion','mix','blend','hybrid','style','version','twist','combo',
]);

export function lowValueConceptReason(result: string, first: string, second: string): string | null {
  const clean = result.trim().replace(/[‐‑–—-]/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  const resultKey = normalize(clean);
  const parents = [first, second].map(normalize);
  if (!resultKey) return 'empty concept';
  if (!validNewElementName(result)) return 'element name must contain one to three words';
  if (parents.includes(resultKey)) return 'result only repeats an ingredient';

  // E.g. BBQ + Rain => "Grill", or Television + Fire => "TV".
  // Only an actual synonym of a parent is rejected, never a related object
  // with additional functionality (BBQ + Electricity => "Electric Grill").
  for (const family of DIRECT_SYNONYM_FAMILIES) {
    const aliases = family.map(normalize);
    if (aliases.includes(resultKey) && parents.some(parent => aliases.includes(parent))) {
      return 'result only renames one ingredient';
    }
  }

  // "Worm-Shaped Cloud" and "Cloud-Inspired Worm" do not create a
  // new useful discovery: they merely visually decorate an input.
  if (/\b(?:shaped|themed|inspired|like|styled|style|flavored|flavoured|infused|coated)\b/i.test(clean) &&
      (lexicalOverlap(clean, first) || lexicalOverlap(clean, second))) {
    return 'result is a cosmetic description of an ingredient';
  }

  // "Breakfast Food" + "Turkish Delight" -> "Breakfast Delight".
  // It borrows the nouns from different parents but creates no distinct object.
  // This was escaping the old validator because the words were not adjacent
  // within either original ingredient name.
  const firstWords = new Set(meaningfulTokens(first));
  const secondWords = new Set(meaningfulTokens(second));
  const outputWords = meaningfulTokens(clean);
  const compoundName = clean.replace(/\s+/g, ' ').trim();
  const borrowsFirst = outputWords.some(word => firstWords.has(word));
  const borrowsSecond = outputWords.some(word => secondWords.has(word));
  const allBorrowed = outputWords.length >= 2 && outputWords.every(word => firstWords.has(word) || secondWords.has(word));
  if (borrowsFirst && borrowsSecond && allBorrowed && !ESTABLISHED_COMPOUNDS.has(compoundName)) {
    return 'result stitches ingredient words without a distinct concept';
  }

  // Adding a generic advertising/rarity suffix to a borrowed ingredient name
  // is not a discovery (Breakfast Treat, Turkish Surprise, Cloud Dream).
  if (outputWords.length >= 2 && (borrowsFirst || borrowsSecond) &&
      outputWords.some(word => GENERIC_RENAME_TERMS.has(word)) &&
      outputWords.every(word => firstWords.has(word) || secondWords.has(word) || GENERIC_RENAME_TERMS.has(word))) {
    return 'result decorates an ingredient with a generic label';
  }

  // Block raw combination plus a generic intensifier, but not normal
  // compound nouns with new semantic identities.
  const resultWords = meaningfulTokens(clean);
  const newWords = resultWords.filter(token => !parents.some(parent => parent.includes(token)));
  if (resultWords.length >= 2 && resultWords.length <= 4 && newWords.length > 0 &&
      newWords.every(token =>
        ['giant','tiny','little','magic','mystic','super','mega','ultra','cosmic','quantum','shiny','special','new','hybrid','fusion'].includes(token)
      ) &&
      resultWords.some(token => parents.some(parent => parent.includes(token)))) {
    return 'result is an ingredient mashup with a generic modifier';
  }
  return null;
}

function lexicalSimilarity(a: string, b: string): number {
  const aa = new Set(meaningfulTokens(a));
  const bb = new Set(meaningfulTokens(b));
  if (!aa.size || !bb.size) return 0;
  let overlap = 0;
  for (const token of aa) if (bb.has(token)) overlap += 1;
  return overlap / Math.max(aa.size, bb.size);
}

function repeatedRoots(): Set<string> {
  const lowered = recentResults.slice(-40).map(result => result.toLowerCase());
  return new Set(OVERUSED_ROOTS.filter(root => lowered.filter(name => name.includes(root)).length >= 2));
}

function rememberResult(result: string) {
  recentResults.push(result);
  if (recentResults.length > 80) recentResults.splice(0, recentResults.length - 80);
}

function inferDomains(textBlob: string, connection: string, parentDomains: string[]): string[] {
  const lower = textBlob.toLowerCase();
  const domains = [...parentDomains];
  const routeDomain: Record<string, string> = {
    science: 'science', function: 'technology', appearance: 'visual', mythology: 'mythology',
    wordplay: 'language', chemistry: 'chemistry', physics: 'physics', biology: 'biology', ecology: 'ecology',
    technology: 'technology', history: 'history', geography: 'geography', food: 'food',
    'pop-culture': 'culture', brand: 'culture', character: 'culture', comedy: 'language', language: 'language',
  };
  if (routeDomain[connection]) domains.push(routeDomain[connection]);
  for (const [domain, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
    if (keywords.some(keyword => lower.includes(keyword))) domains.push(domain);
  }
  return unique(domains, 8);
}

function inferFunctions(textBlob: string, parentFunctions: string[]): string[] {
  const lower = textBlob.toLowerCase();
  const found = FUNCTION_WORDS.filter(word => lower.includes(word));
  return unique([...found, ...parentFunctions], 8);
}

function inferProperties(textBlob: string, parentProperties: string[]): string[] {
  const lower = textBlob.toLowerCase();
  const found = PROPERTY_KEYWORDS.filter(word => lower.includes(word));
  return unique([...found, ...parentProperties], 10);
}

function inferMaterial(textBlob: string): string | undefined {
  const lower = textBlob.toLowerCase();
  for (const material of ['glass', 'metal', 'wood', 'stone', 'rock', 'water', 'ice', 'crystal', 'ceramic', 'plastic', 'cloth', 'paper', 'sand']) {
    if (lower.includes(material)) return material;
  }
  return undefined;
}

function inferState(textBlob: string): ConceptDNA['state'] {
  const lower = textBlob.toLowerCase();
  if (/\b(plasma|ionized)\b/.test(lower)) return 'plasma';
  if (/\b(energy|light|electricity|radiation|heat)\b/.test(lower)) return 'energy';
  if (/\b(gas|vapor|steam|smoke|air|wind|cloud)\b/.test(lower)) return 'gas';
  if (/\b(liquid|water|ocean|river|juice|oil|soup|drink)\b/.test(lower)) return 'liquid';
  if (/\b(idea|time|language|music|emotion|dream|concept|memory)\b/.test(lower)) return 'abstract';
  if (/\b(rock|stone|glass|metal|wood|ice|crystal|machine|tool|animal|plant|food)\b/.test(lower)) return 'solid';
  return 'unknown';
}

function inferTemperature(textBlob: string): ConceptDNA['temperature'] {
  const lower = textBlob.toLowerCase();
  const hot = /\b(hot|fire|flame|burn|lava|sun|boil|heat|molten)\b/.test(lower);
  const cold = /\b(cold|ice|frozen|freeze|snow|frost|glacier)\b/.test(lower);
  if (hot && cold) return 'variable';
  if (hot) return 'hot';
  if (cold) return 'cold';
  return 'unknown';
}

function inferScale(textBlob: string): ConceptDNA['scale'] {
  const lower = textBlob.toLowerCase();
  if (/\b(atom|micro|tiny|mini|seed|grain|pixel)\b/.test(lower)) return 'tiny';
  if (/\b(insect|mouse|cup|phone|small)\b/.test(lower)) return 'small';
  if (/\b(person|human|bike|desk|door|human-sized)\b/.test(lower)) return 'human';
  if (/\b(house|tree|car|whale|large)\b/.test(lower)) return 'large';
  if (/\b(city|mountain|planet|star|galaxy|ocean|massive|giant)\b/.test(lower)) return 'massive';
  if (/\b(idea|time|language|emotion|dream|concept)\b/.test(lower)) return 'abstract';
  return 'unknown';
}

function inferDNA(candidate: Candidate, first: string, second: string): ConceptDNA {
  const firstDNA = conceptRegistry.get(normalize(first));
  const secondDNA = conceptRegistry.get(normalize(second));
  const inheritedDomains = [...(firstDNA?.domains || []), ...(secondDNA?.domains || [])].slice(0, 4);
  const inheritedProperties = [...(firstDNA?.properties || []), ...(secondDNA?.properties || [])].slice(0, 4);
  const inheritedFunctions = [...(firstDNA?.functions || []), ...(secondDNA?.functions || [])].slice(0, 3);
  const blob = `${candidate.result} ${candidate.explanation} ${candidate.connection}`;
  const domains = inferDomains(blob, candidate.connection, inheritedDomains);
  const properties = inferProperties(blob, inheritedProperties);
  const functions = inferFunctions(blob, inheritedFunctions);
  const resultWordCount = words(candidate.result).length;
  const hookCount = domains.length + Math.min(properties.length, 4) + Math.min(functions.length, 3);
  let chainPotential = Math.max(1, Math.min(5, Math.ceil(hookCount / 3)));
  if (resultWordCount >= 1 && resultWordCount <= 3 && hookCount >= 3) chainPotential = Math.min(5, chainPotential + 1);
  if (GENERIC_TERMS.has(candidate.result.toLowerCase())) chainPotential = Math.max(1, chainPotential - 2);

  const lower = blob.toLowerCase();
  return {
    parents: [first, second],
    domains,
    properties,
    functions,
    material: inferMaterial(blob),
    state: inferState(blob),
    living: /\b(living|animal|plant|organism|creature|person|human|bird|fish|insect|tree)\b/.test(lower),
    edible: /\b(edible|food|eat|drink|bread|fruit|meat|soup|dessert|candy|cake)\b/.test(lower),
    powered: /\b(power|powered|electric|battery|engine|motor|energy|fuel)\b/.test(lower),
    temperature: inferTemperature(blob),
    scale: inferScale(blob),
    chainPotential,
  };
}

function validOptionalScore(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5);
}

function candidateIsValid(c: unknown, first: string, second: string): c is Candidate {
  if (!record(c) || !text(c.result) || !validNewElementName(c.result) || !text(c.emoji) || c.emoji.length > 32) return false;
  if (!text(c.explanation) || c.explanation.length > 280 || !text(c.connection) || !CONNECTIONS.has(c.connection as ConceptConnection)) return false;
  if (![c.coherence, c.surprise, c.inputFit, c.recognizability, c.chainPotential, c.novelty].every(validOptionalScore)) return false;
  // Model scores are advisory, but very low fit is enough to reject a candidate early.
  if (typeof c.coherence === 'number' && c.coherence < 3) return false;
  if (typeof c.inputFit === 'number' && c.inputFit < 3) return false;

  const normalizedResult = normalize(c.result);
  const normalizedFirst = normalize(first);
  const normalizedSecond = normalize(second);
  const literal = new Set([
    normalize(first + second), normalize(second + first),
    normalize(`${first} ${second}`), normalize(`${second} ${first}`),
  ]);
  if (!normalizedResult || literal.has(normalizedResult)) return false;
  if (normalizedResult === normalizedFirst || normalizedResult === normalizedSecond) return false;
  if (lowValueConceptReason(c.result, first, second)) return false;
  return true;
}


/**
 * Human-readable reason a candidate failed validation, for server logs.
 * Mirrors candidateIsValid so on-call debugging can see which gate rejected what.
 */
export function candidateRejectionReason(c: unknown, first: string, second: string): string | null {
  if (!record(c)) return 'not an object';
  if (!text(c.result)) return 'missing result';
  if (c.result.length > 160) return `result too long (${c.result.length} chars)`;
  if (!validNewElementName(c.result)) return 'element name must contain one to three words';
  if (!text(c.emoji)) return 'missing emoji';
  if (c.emoji.length > 32) return 'emoji too long';
  if (!text(c.explanation)) return 'missing explanation';
  if (c.explanation.length > 280) return `explanation too long (${c.explanation.length} chars)`;
  if (!text(c.connection)) return 'missing connection';
  if (!CONNECTIONS.has(c.connection as ConceptConnection)) return `unknown connection "${c.connection}"`;
  if (![c.coherence, c.surprise, c.inputFit, c.recognizability, c.chainPotential, c.novelty].every(validOptionalScore)) return 'invalid optional score';
  if (typeof c.coherence === 'number' && c.coherence < 3) return `coherence ${c.coherence} < 3`;
  if (typeof c.inputFit === 'number' && c.inputFit < 3) return `inputFit ${c.inputFit} < 3`;
  const normalizedResult = normalize(c.result);
  if (!normalizedResult) return 'result normalizes to empty';
  const literal = new Set([
    normalize(first + second), normalize(second + first),
    normalize(`${first} ${second}`), normalize(`${second} ${first}`),
  ]);
  if (literal.has(normalizedResult)) return 'result is a literal mashup of the inputs';
  if (normalizedResult === normalize(first) || normalizedResult === normalize(second)) return 'result repeats an input';
  return lowValueConceptReason(c.result, first, second);
}

/**
 * Repair harmless formatting differences from smaller/cheaper text models,
 * without relaxing the semantic checks that reject lazy word mashups.
 * This runs BEFORE accepting a provider response so another provider can be
 * tried if the first one returned valid JSON but invalid discoveries.
 */
export function normalizeDiscoveryCandidates(raw: unknown, first: string, second: string): { candidates: Candidate[] } | undefined {
  if (!record(raw)) return;
  const entries: unknown[] = Array.isArray(raw.candidates) ? raw.candidates
    : Array.isArray(raw.results) ? raw.results
    : (typeof raw.result === 'string' || typeof raw.name === 'string') ? [raw] : [];
  if (!entries.length) return;

  const connections: Record<string, ConceptConnection> = {
    nature: 'ecology', natural: 'ecology', weather: 'science',
    alchemy: 'chemistry', invention: 'technology', engineering: 'technology',
    culture: 'pop-culture', pop_culture: 'pop-culture', popculture: 'pop-culture',
    humor: 'comedy', humour: 'comedy', joke: 'comedy', fantasy: 'mythology',
    logic: 'function', practical: 'function', metaphor: 'wordplay',
  };
  const normalized: Candidate[] = [];
  for (const entry of entries.slice(0, 6)) {
    if (!record(entry)) continue;
    const result = typeof entry.result === 'string' ? entry.result : typeof entry.name === 'string' ? entry.name : '';
    const explanation = typeof entry.explanation === 'string' ? entry.explanation
      : typeof entry.reason === 'string' ? entry.reason
      : typeof entry.reasoning === 'string' ? entry.reasoning : '';
    if (!result.trim() || !explanation.trim()) continue;
    const originalRoute = typeof entry.connection === 'string' ? entry.connection
      : typeof entry.category === 'string' ? entry.category : 'function';
    const route = originalRoute.trim().toLowerCase().replace(/\s+/g, '-');
    const connection: ConceptConnection = CONNECTIONS.has(route as ConceptConnection)
      ? route as ConceptConnection : connections[route] || 'function';
    const emoji = typeof entry.emoji === 'string' && entry.emoji.trim() ? entry.emoji.trim() : '✨';
    const candidate: Candidate = {
      result: pairConceptName({result, category: entry.category, connection, explanation, description: entry.description}, first, second),
      emoji, connection, explanation: explanation.trim(),
    };
    for (const key of ['coherence', 'surprise', 'inputFit', 'recognizability', 'chainPotential', 'novelty'] as const) {
      const score = entry[key];
      // Optional model scores are hints, not a reason to throw away a useful
      // result when one provider omits them or sends "4" instead of 4.
      const number = typeof score === 'number' ? score : typeof score === 'string' ? Number(score) : NaN;
      if (Number.isFinite(number) && number >= 1 && number <= 5) candidate[key] = Math.round(number);
    }
    if (!candidateRejectionReason(candidate, first, second)) normalized.push(candidate);
  }
  return normalized.length ? { candidates: normalized } : undefined;
}

const PLAYFUL_CONNECTIONS = new Set<ConceptConnection>(['wordplay','comedy','character','brand','pop-culture','mythology']);
export function groundedPlayfulnessBonus(candidate: {result:string;explanation:string;connection:string;inputFit?:number;coherence?:number},first:string,second:string):number {
  if(!PLAYFUL_CONNECTIONS.has(candidate.connection as ConceptConnection)||
    !hasIngredientReference(candidate.explanation,first)||!hasIngredientReference(candidate.explanation,second)||
    lowValueConceptReason(candidate.result,first,second)||
    (candidate.inputFit!==undefined&&candidate.inputFit<3)||(candidate.coherence!==undefined&&candidate.coherence<3))return 0;
  return 8+(!lexicalOverlap(candidate.result,first)&&!lexicalOverlap(candidate.result,second)?3:0);
}

function scoreCandidate(candidate: Candidate, first: string, second: string, routeFrequency: Map<string, number>): { score: number; dna: ConceptDNA } {
  const dna = inferDNA(candidate, first, second);
  const mentionsFirst = hasIngredientReference(candidate.explanation, first);
  const mentionsSecond = hasIngredientReference(candidate.explanation, second);
  const overlapsFirst = lexicalOverlap(candidate.result, first);
  const overlapsSecond = lexicalOverlap(candidate.result, second);
  const resultWords = words(candidate.result);
  const normalizedResult = normalize(candidate.result);

  let score = 0;

  // Ingredient contribution is the highest-value signal.
  if (mentionsFirst) score += 18;
  if (mentionsSecond) score += 18;
  // Naming an ingredient is not proof of a good two-parent transformation.
  // Ingredient references belong in the explanation, not necessarily the noun.
  if (overlapsFirst) score -= 2;
  if (overlapsSecond) score -= 2;
  if (!mentionsFirst && !mentionsSecond && !overlapsFirst && !overlapsSecond) score -= 32;
  if ((mentionsFirst || overlapsFirst) !== (mentionsSecond || overlapsSecond)) score -= 8;

  // Model self-scores are hints only; server-derived evidence remains dominant.
  if (candidate.inputFit) score += candidate.inputFit * 2;
  if (candidate.recognizability) score += candidate.recognizability * 1.5;
  if (candidate.chainPotential) score += candidate.chainPotential * 2;
  if (candidate.novelty) score += candidate.novelty;
  if (candidate.coherence) score += candidate.coherence * 2;
  if (candidate.surprise) score += candidate.surprise * 1.5;

  // Reward results that are easy to recognize and useful in later recipes.
  if (resultWords.length >= 1 && resultWords.length <= 3) score += 10;
  else if (resultWords.length === 4) score += 4;
  else if (resultWords.length > 6) score -= 10;
  score += dna.chainPotential * 6;
  score += Math.min(10, dna.domains.length * 2 + dna.functions.length + dna.properties.length);

  // A modest creative preference, not permission to ignore a parent. A
  // grounded cultural punchline can beat an equally good literal result.
  score += groundedPlayfulnessBonus(candidate, first, second);

  // Prefer candidates that explore a distinct relationship route.
  if ((routeFrequency.get(candidate.connection) || 0) === 1) score += 4;

  // Explanation quality matters, but verbosity does not.
  if (candidate.explanation.length >= 35 && candidate.explanation.length <= 220) score += 5;
  // A sentence that explicitly grounds both input names beats an invented
  // justification for what is essentially a renamed or decorated parent.
  if (mentionsFirst && mentionsSecond && !overlapsFirst && !overlapsSecond) score += 10;
  if (candidate.explanation.length < 18) score -= 5;

  // Penalize dead-end generic mashups and odd formatting.
  if (resultWords.some(word => GENERIC_TERMS.has(word))) score -= 18;
  if (/[^\p{L}\p{N}\s'’&+.-]/u.test(candidate.result.replace(/\s+\([^()]+\)$/, ''))) score -= 6;
  if (/^(super|mega|ultra|magic|mystic|cosmic|quantum|neo|proto)\s+/i.test(candidate.result)) score -= 8;
  if (/(matrix|core|shard|essence|orb)$/i.test(candidate.result) && !(mentionsFirst && mentionsSecond)) score -= 8;

  // Different recipes should not collapse into the same answer or naming family over and over.
  const usage = resultUsage.get(normalizedResult) || 0;
  score -= Math.min(18, usage * 4);
  const closestRecent = recentResults.reduce((max, result) => Math.max(max, lexicalSimilarity(candidate.result, result)), 0);
  score -= closestRecent * 18;
  const overused = repeatedRoots();
  if ([...overused].some(root => candidate.result.toLowerCase().includes(root))) score -= 16;

  return { score, dna };
}

export function conceptDNAFor(name: string): ConceptDNA | undefined {
  const dna = conceptRegistry.get(normalize(name));
  return dna ? { ...dna, domains: [...dna.domains], properties: [...dna.properties], functions: [...dna.functions], parents: [...dna.parents] as [string, string] } : undefined;
}

export function chooseConcept(parsed: unknown, first: string, second: string): ConceptResult | undefined {
  if (!record(parsed)) return;

  // Older model responses remain compatible.
  if (!Array.isArray(parsed.candidates)) {
    if (!text(parsed.result) || !validNewElementName(parsed.result) || !text(parsed.emoji) || parsed.emoji.length > 32) return;
    const fallback: Candidate = {
      result: pairConceptName({ ...parsed, result: parsed.result }, first, second),
      emoji: parsed.emoji.trim(),
      explanation: text(parsed.explanation) ? parsed.explanation.trim() : `${first} and ${second} combine into ${parsed.result.trim()}.`,
      connection: text(parsed.connection) && CONNECTIONS.has(parsed.connection as ConceptConnection) ? parsed.connection as ConceptConnection : 'science',
    };
    if (!candidateIsValid(fallback, first, second)) {
      console.warn(`[chooseConcept] ${first} + ${second}: single result rejected`, candidateRejectionReason(fallback, first, second));
      return;
    }
    const { score, dna } = scoreCandidate(fallback, first, second, new Map([[fallback.connection, 1]]));
    if (score < 18) {
      console.warn(`[chooseConcept] ${first} + ${second}: single result scored ${Math.round(score)} < 18`, { result: fallback.result });
      return;
    }
    conceptRegistry.set(normalize(fallback.result), dna);
    resultUsage.set(normalize(fallback.result), (resultUsage.get(normalize(fallback.result)) || 0) + 1);
    rememberResult(fallback.result);
    return {
      result: fallback.result,
      emoji: fallback.emoji,
      explanation: fallback.explanation,
      connection: fallback.connection,
      dna,
      engineScore: Math.round(score),
      chainPotential: dna.chainPotential,
    };
  }

  // Accept a broad candidate set; ranking is fully server-side.
  // Qualify before ranking so the registry and inherited traits use the same identity as saves.
  const rawCandidates: unknown[] = parsed.candidates.slice(0, 10).map((item: unknown) =>
    record(item) && text(item.result)
      ? { ...item, result: pairConceptName({ ...item, result: item.result }, first, second) }
      : item);
  const rejected: Array<{ result: string; reason: string }> = [];
  const candidates = rawCandidates.filter((c: unknown): c is Candidate => {
    if (candidateIsValid(c, first, second)) return true;
    const maybeResult = (c as { result?: unknown } | null)?.result;
    rejected.push({
      result: typeof maybeResult === 'string' ? maybeResult.slice(0, 60) : '?',
      reason: candidateRejectionReason(c, first, second) ?? 'unknown',
    });
    return false;
  });
  if (!candidates.length) {
    console.warn(`[chooseConcept] ${first} + ${second}: all ${rawCandidates.length} candidates rejected`, rejected);
    return;
  }

  const routeFrequency = new Map<string, number>();
  for (const candidate of candidates) routeFrequency.set(candidate.connection, (routeFrequency.get(candidate.connection) || 0) + 1);

  const ranked = candidates
    .map(candidate => ({ candidate, ...scoreCandidate(candidate, first, second, routeFrequency) }))
    .sort((a, b) => b.score - a.score || b.dna.chainPotential - a.dna.chainPotential || a.candidate.result.localeCompare(b.candidate.result));

  const winner = ranked[0];
  if (!winner || winner.score < 18) {
    console.warn(
      `[chooseConcept] ${first} + ${second}: best score ${winner ? Math.round(winner.score) : 'n/a'} < 18`,
      ranked.map(r => ({ result: r.candidate.result, score: Math.round(r.score) })),
    );
    return;
  }

  const result = winner.candidate.result.trim();
  const key = normalize(result);
  conceptRegistry.set(key, winner.dna);
  resultUsage.set(key, (resultUsage.get(key) || 0) + 1);
  rememberResult(result);

  return {
    result,
    emoji: winner.candidate.emoji.trim(),
    explanation: winner.candidate.explanation.trim(),
    connection: winner.candidate.connection,
    dna: winner.dna,
    engineScore: Math.round(winner.score),
    chainPotential: winner.dna.chainPotential,
  };
}

export function inheritanceFor(a: Material, b: Material | undefined, process: Pick<Process, 'id' | 'name'>) {
  const parents = [a, ...(b ? [b] : [])];
  const traits = parents.map(parent => {
    const p = parent.properties;
    const feature = p.crystalline ? 'faceted translucent plates' : p.metallic ? 'jointed metal armor' :
      p.organic ? 'leaflike frills and branching veins' : p.liquid ? 'a fluid body with rippling edges' :
      p.gaseous ? 'a wispy floating mantle' : p.mineral ? 'pebbled stone plating' : 'a patterned outer mantle';
    return `${parent.displayName}: ${feature}`;
  });
  if (parents.some(p => p.properties.conductive)) traits.push('Conductive ancestry: branching luminous veins');
  if (process.id === 'MOONLIGHT') traits.push('Moonlight exposure: softly glowing crescent markings');
  if (process.id === 'FOSSILIZE') traits.push('Fossilization: layered mineral ridges');
  if (process.id === 'ENCHANT') traits.push('Enchantment: luminous rings around inherited features');
  const locomotion = parents.some(p => p.properties.gaseous) ? 'float' : parents.some(p => p.properties.liquid) ? 'slither' :
    parents.some(p => p.properties.organic) ? 'hop' : 'crawl';
  return { traits, locomotion,
    primaryColor: a.spriteDescriptor.primaryColor,
    secondaryColor: (b || a).spriteDescriptor.secondaryColor,
    accentColor: process.id === 'MOONLIGHT' ? '#c4b5fd' : (b || a).spriteDescriptor.accentColor,
  };
}

export function applyInheritance(oddkin: Oddkin, a: Material, b: Material | undefined, process: Process): Oddkin {
  const inherited = inheritanceFor(a, b, process);
  return { ...oddkin,
    inheritedMaterialTraits: [...new Set([...inherited.traits, ...oddkin.inheritedMaterialTraits])].slice(0, 8),
    morphology: { ...oddkin.morphology, locomotion: inherited.locomotion as Oddkin['morphology']['locomotion'] },
    spriteSpecification: { ...oddkin.spriteSpecification,
      primaryColor: inherited.primaryColor, secondaryColor: inherited.secondaryColor, accentColor: inherited.accentColor,
      palette: [inherited.primaryColor, inherited.secondaryColor, inherited.accentColor, color(oddkin.spriteSpecification.outlineColor) ? oddkin.spriteSpecification.outlineColor : '#111827'],
      featureDetails: [...new Set([...inherited.traits, ...oddkin.spriteSpecification.featureDetails])].slice(0, 8),
    },
  };
}
