import type { Process } from '../src/types.js';
import { qualifiedConceptName } from '../src/lib/conceptMeaning.js';
import { normalizeElementName, validNewElementName } from '../src/lib/infiniteCraftData.js';
import { record, validMaterial, validOddkin } from '../src/lib/validation.js';

const MARKER = 'PROCESS CONTRACT DATA: ';
interface Contrast { action: string; result: string }
interface ProcessRules { allowLife?: boolean; contrasts?: Contrast[] }

export function processContract(process: Process, inputs: string[], rules: ProcessRules = {}): string {
  const { allowLife = false, contrasts = [] } = rules;
  const contrastNotes = contrasts.length
    ? '\n- These exact inputs already produce these results through incompatible actions. Do not reuse them for this action: ' + JSON.stringify(contrasts)
    : '';
  return `${MARKER}${JSON.stringify({ processId: process.id, inputs, allowLife, contrasts })}
PROCESS CONTRACT:
- Selected action: ${process.name} (${process.category}). Meaning: ${process.verb}. ${process.description}
- Apply this action to the ingredients together. Every supplied ingredient must contribute a specific material, function, flavor, structure, character or cultural association.
- Contrast test: compare with Mix and with an opposing action. A Freeze result must be caused by cooling; it cannot be the heated or fermented result just renamed. Related actions may share a result when their actual effects justify it.${contrastNotes}
- Never silently ignore the second ingredient, even if a familiar unary recipe exists. Never return either unchanged parent as a new discovery.
- Prefer a recognizable transformation. An ordinary result such as Raisin is better than a random rare item or a decorative adjective. Fantasy actions must grant a specific function tied to the parents.
- If there is no meaningful transformation, return no_reaction with a concise observation explaining why this action does not change these inputs. Do not fabricate filler to avoid a failed experiment.
- Alongside the result, include recipeCheck: {"processId":"${process.id}","contributions":[{"input":"exact input name","contribution":"short factual role in the result"}],"processEffect":"short player-facing description of the selected action's effect"}. Include one contribution per supplied ingredient, including repeated ingredients. Use specific roles and a concrete change. This is a concise recipe explanation.
END PROCESS CONTRACT`;
}

const shortText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 500;

const normalize = (values: string[]) => values.map(normalizeElementName).sort();
const emptyLineage = { depth: 0, generation: 0, parentIds: [] };
const emptyOddkinLineage = { depth: 0, parentMaterialIds: [], fullAncestryChain: [] };

/** Reject invalid provider outcomes before fallback or cache persistence. */
export function acceptProcessResponse(raw: string, prompt: string): string | null {
  const line = prompt.split('\n').find(line => line.startsWith(MARKER));
  if (!line) return raw;
  try {
    const contract = JSON.parse(line.slice(MARKER.length)) as { processId: string; inputs: string[] } & Required<ProcessRules>;
    const parsed = JSON.parse(raw);
    if (!record(parsed)) return null;
    if (parsed.status === 'no_reaction') {
      return parsed.material == null && parsed.oddkin == null && parsed.recipeCheck == null && shortText(parsed.explanation) ? raw : null;
    }
    const check = parsed.recipeCheck;
    if (check?.processId !== contract.processId || !shortText(check.processEffect) || !Array.isArray(check.contributions)) return null;
    const names = normalize(contract.inputs);
    if (check.contributions.length !== names.length ||
        !check.contributions.every(c => record(c) && shortText(c.input) && shortText(c.contribution) &&
          normalizeElementName(c.input) !== normalizeElementName(c.contribution))) return null;
    const supplied = normalize(check.contributions.map(c => c.input));
    if (!names.every((name, index) => name === supplied[index])) return null;

    const banned = new Set([...names, ...contract.contrasts.map(contrast => normalizeElementName(contrast.result))]);
    if (parsed.status === 'new_material' && record(parsed.material) && parsed.oddkin == null) {
      const material = parsed.material;
      if (!shortText(material.displayName)) return null;
      const name = qualifiedConceptName(material.displayName,
        {
          explanation: [parsed.explanation, material.discoveryExplanation].join(' '),
          description: material.description, category: material.category,
          recipe: {first: contract.inputs[0], second: contract.inputs[1] || ''},
        });
      if (!validNewElementName(name) || banned.has(normalizeElementName(name)) || banned.has(normalizeElementName(material.displayName))) return null;
      if (!shortText(material.discoveryExplanation) && !shortText(parsed.explanation)) return null;
      return validMaterial({ ...material, displayName: name, canonicalName: name.toUpperCase(), id: 'generated',
        lineage: emptyLineage, discoveredAt: 0, possibleProcessAffinities: [] }) ? raw : null;
    }
    if (parsed.status === 'life_emergence' && contract.allowLife && record(parsed.oddkin) && parsed.material == null) {
      const oddkin = parsed.oddkin;
      if (!shortText(oddkin.speciesName) || !validNewElementName(oddkin.speciesName) || banned.has(normalizeElementName(oddkin.speciesName))) return null;
      return validOddkin({ ...oddkin, speciesId: 'generated', ancestryTags: [], discoveredAt: 0, encounterCount: 1,
        variantFormsDiscovered: ['standard'], lineage: emptyOddkinLineage }) ? raw : null;
    }
    return null;
  } catch {
    return null;
  }
}
