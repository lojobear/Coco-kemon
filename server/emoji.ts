import type { Express } from 'express';
import { generateGeminiImage, publicFailure, ApiFailure, type GeminiImageResult } from './gemini.js';
import { emojiKey } from '../src/lib/emojiGeometry.js';
import { cachedWork } from './persistentCache.js';
import { clientId, takeAiBudget } from './rateLimit.js';
import { BOOP_SPRITE_ART_STYLE, SPRITE_SHAPE_DIRECTION, spriteColorDirection, spriteSubjectDirection, senseArtDirection } from './spriteStyle.js';
import { DEFAULT_SPRITE_ART_STYLE, isSpriteArtStyle, isPixelSpriteStyle, spriteStyleSize, styleDirection, type SpriteArtStyle } from '../src/lib/spriteArtStyles.js';
import { BOOP_MINI_REFERENCE_VERSION } from './spriteReference.js';

export const SUBJECT_FIRST_SPRITE_ENGINE_VERSION = 'v23-subject-first:tactics';
export const PREVIOUS_TACTICAL_SPRITE_ENGINE_VERSION = 'v22-tactical-isometric:tactics';
export const BOLD_FURNI_SPRITE_ENGINE_VERSION = 'v21-bold-isometric-furni:furni';
export const DETAILED_FURNI_SPRITE_ENGINE_VERSION = 'v20-detailed-isometric-furni:furni';
export const LEGACY_FURNI_SPRITE_ENGINE_VERSION = `${BOOP_MINI_REFERENCE_VERSION}:furni`;
export const CLASSIC_SPRITE_ENGINE_VERSION = `${BOOP_MINI_REFERENCE_VERSION}:classic`;
export const SPRITE_ENGINE_VERSION = 'v32-arcade-32bit:arcade';
export const STARTER_PIXEL_SPRITE_ENGINE_VERSION = 'boop-starter-pixel-v1';
export const TACTICAL_SPRITE_ENGINE_VERSION = `${BOOP_MINI_REFERENCE_VERSION}:tactics`;

type ImageGenerator = (prompt: string) => Promise<GeminiImageResult>;

const SHINY_SPRITE_DIRECTION = [
  'SHINY / ALTERNATE COLORWAY: This is a RARE SHINY variant of the SAME item, not a different subject.',
  'Change the primary and secondary pigment colors substantially from its ordinary real-world palette.',
  'Use an unmistakable alternative colorway: luminous violet/cyan/rose/gold accents selected for contrast and collector appeal.',
  'Keep the characteristic silhouette and recognizable object parts intact. Do not just add glitter or a golden border.',
  'Draw the changed pigments across the actual subject surfaces; it must look distinctly different at thumbnail size.',
  'Use a few sharp iridescent pixel highlights only within the subject, with NO external glow or particles.',
  'Never write SHINY or any words.',
].join('\n');

export function buildSpritePrompt(key: string, variation = '', shiny = false, style: SpriteArtStyle = DEFAULT_SPRITE_ART_STYLE): string {
  const meaning = key.toLowerCase() === 'steam' ? 'A pale blue curl of water vapor from boiling water.' : senseArtDirection(key);
  if (style === 'arcade') {
    const size = spriteStyleSize(style);
    const geyser = /^mentos geyser$/i.test(key.trim());
    const subject = geyser
      ? 'An upright cola bottle with a swooping stripe on its label fills the lower half. A narrow jet erupts from the open neck into two broad curling sprays capped with foam. Three round mint discs tumble through the air.'
      : meaning || spriteSubjectDirection(key);
    return [
      `ART STYLE ID: ${style}`,
      `Create a highly detailed 2.5D pixel sprite of ${JSON.stringify(key)}. One iconic subject, isolated on a perfectly flat #FF00FF background for removal. ${subject}`,
      styleDirection(style),
      'Give the two defining features room to read at thumbnail size. Freeze actions at peak motion with a sweeping silhouette, separated splash or impact accents only where appropriate. Leave clear gaps between parts. For hybrids integrate both ideas in a single form. Preserve anatomy and add faces only when called for.',
      shiny ? SHINY_SPRITE_DIRECTION : geyser
        ? 'Dark cola, cherry-red label, amber spray with ivory foam and white mints shaded ice blue.'
        : spriteColorDirection(key),
      `Square transparent PNG. Use a ${size}x${size}-style pixel grid with nearest-neighbour scaling. Center the whole silhouette at 92% of the canvas on its longest axis. Keep clear margins on every side. Leave the key colour entirely outside the artwork. No lettering, logos, frame, floor, cast shadow, scenery or unrelated props.`,
      variation ? `Variation token: ${JSON.stringify(variation)}. Draw the same subject afresh with a different pose or identifying detail.` : '',
    ].filter(Boolean).join('\n');
  }
  if (style === 'bdsp') {
    return [
      `ART STYLE ID: ${style}`,
      `SUBJECT: ${JSON.stringify(key)}. ${meaning || spriteSubjectDirection(key)}`,
      styleDirection(style),
      'Keep distinctive anatomy, real materials and the natural local palette unless a shiny variant was requested. For hybrids, keep the main silhouette and integrate the second idea into it; do not add unrelated props.',
      'OUTPUT: One fully visible, centered subject, occupying about 78% of the square on its longest axis with clear margins. Transparent PNG; if native alpha is unavailable use only perfectly flat #FF00FF for removal. No floor, cast shadow, pedestal, scenery, border, lettering, logos or watermarks. Image only.',
      shiny ? 'SHINY / ALTERNATE COLORWAY: This is not a different subject. Keep the same model, silhouette, camera and matte finish. Change the primary and secondary pigment colors substantially, with no glitter, particles or glow.' : '',
      variation ? `Variation token: ${JSON.stringify(variation)}. Draw a fresh standalone depiction of the same subject with small pose or material-detail changes; keep the camera and composition.` : '',
    ].filter(Boolean).join('\n');
  }
  if (style === 'party') {
    return [
      `ART STYLE ID: ${style}`,
      styleDirection(style).replace('[SUBJECT]', () => JSON.stringify(key)),
      meaning ? `SUBJECT: ${meaning}` : '',
      shiny ? SHINY_SPRITE_DIRECTION : '',
      variation ? `Variation token: ${JSON.stringify(variation)}. Draw a fresh pose or angle of this same subject.` : '',
    ].filter(Boolean).join('\n');
  }
  const pixel = isPixelSpriteStyle(style);
  return [
    style === 'monstermenu' ? `Create one readable handheld roster pixel icon of this exact subject: ${JSON.stringify(key)}.`
      : pixel ? `Create a highly detailed 2.5D pixel sprite of this exact subject: ${JSON.stringify(key)}.` : `Create one premium inventory sprite for this exact subject: ${JSON.stringify(key)}.`,
    `SHAPE PRIORITY: ${SPRITE_SHAPE_DIRECTION}`,
    style !== 'classic' ? `ART STYLE ID: ${style}\nART DIRECTION: ${styleDirection(style)}\nThis art direction replaces all default pixel-art styling. One isolated object centered with generous margins on uniform #FF00FF magenta for transparency; no background scene, floor, text, frame or cast shadow.` : '',
    `SUBJECT DESIGN: ${meaning || spriteSubjectDirection(key)}`,
    `SUBJECT-BASED PALETTE: ${spriteColorDirection(key)}`,
    pixel ? 'DESIGN BRIEF: For hybrids, keep the primary subject recognizable and express the secondary concept through material, colour, or small accents. Show edible surfaces for foods and natural contours for living things. Use texture and highlights appropriate to the actual material. Match detail density to the selected style and keep it readable at inventory size.' : '',
    pixel ? `RENDER: One coherent subject in a three-quarter view where appropriate, showing depth and structure. Use a crisp ${spriteStyleSize(style)}x${spriteStyleSize(style)}-style pixel grid, enlarged with nearest-neighbour scaling. Draw deliberate square pixel clusters, stepped highlights and shadows, sharp edges and a readable silhouette; no smooth gradients or antialiasing.` : '',
    pixel ? 'OUTPUT: Square transparent PNG, whole subject in frame with clear margins. No backdrop, pedestal, cast shadow, unrelated props or caption. For generators without native alpha, use only uniform #FF00FF chroma for removal; never leave magenta in the final sprite.' : '',
    shiny ? SHINY_SPRITE_DIRECTION : '',
    variation
      ? `Generate a fresh standalone depiction, not an edit or reuse of another sprite. Variation token: ${JSON.stringify(variation)}. Preserve this exact named subject while changing pose, orientation, or small details; no previous image is supplied.`
      : '',
    '',
    style === 'classic' ? BOOP_SPRITE_ART_STYLE : '',
    style === 'classic' ? 'MENU ICON READABILITY: Keep the Classic Boop isometric depth and subject-specific materials. Group shading into three or four broad, crisp colour steps per material and favor the lower end of the palette range. Use a continuous dark local-colour contour, simplify small details into readable pixel clusters, and keep one or two signature details.' : '',
    '',
    'SUBJECT FIDELITY',
    '- First identify the clearest literal visual interpretation of the name, then draw that.',
    '- Show the distinctive parts named in SUBJECT DESIGN. Keep the real geometry of subjects that are themselves bars, blocks, or tiles.',
    '- A sword must unmistakably be a sword; dirt a mound of dirt; a robot a coherent robot; a gemstone a faceted gemstone; a fossil a fossil; a tablet/device a device.',
    '- For compound or fictional concepts, combine only the strongest recognizable visual cues into one coherent sprite.',
    '- Do not invent a crystal, orb, mascot, slime, or magic blob unless the subject actually calls for one.',
    '- Inanimate objects do not get eyes, mouths, teeth, arms, or legs unless the concept explicitly requires them.',
    '- Creatures need coherent anatomy and a normal limb count for their implied body plan unless the concept explicitly says otherwise.',
    '',
    'FINAL CHECK',
    style === 'boop' ? '- Quality gate: clean 32px silhouette; preserve only the distinct subject details readable at collection size, with a restrained stepped palette and a transparent-ready margin.' : style !== 'classic' ? '- Quality gate: recognizable coherent subject, clean silhouette, centered isolated icon; follow the selected art direction and uniform magenta background.' : '- Quality gate: a compact recognizable 2:1 isometric silhouette occupying 55–70% of a 112px canvas; 1–2px local-colour outlines, up to 48 clustered pixel shades, one or two crisp identity details, coherent parts, no noise, corrupted fragments, fake smooth gradients or missing limbs.',
    '- No source or previous sprite image is provided. Do not hallucinate or copy any other discovery. The exact requested name and subject anatomy exclusively determine the depicted content.',
    '- Output image only.',
  ].filter(Boolean).join('\n');
}

function validBase64Image(result: GeminiImageResult): GeminiImageResult {
  if (!result || typeof result.data !== 'string' || typeof result.mimeType !== 'string') {
    throw new ApiFailure(502, 'The image model returned an invalid sprite.');
  }
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(result.mimeType)) {
    throw new ApiFailure(502, 'The image model returned an unsupported image type.');
  }
  if (result.data.length < 100 || result.data.length > 16_000_000 || !/^[A-Za-z0-9+/=\r\n]+$/.test(result.data)) {
    throw new ApiFailure(502, 'The image model returned invalid image data.');
  }
  return result;
}

export function registerEmojiRoute(app: Express, generateImage: ImageGenerator = generateGeminiImage) {
  const completed = new Map<string, GeminiImageResult>();
  const pending = new Map<string, Promise<GeminiImageResult>>();
  // Count real in-flight generations. The previous `pending.size` check never saw the default
  // (cached) path, so only rerolls were ever limited.
  const MAX_ACTIVE_GENERATIONS = 6;
  let active = 0;
  const generate = async (prompt: string, client: string) => {
    if (active >= MAX_ACTIVE_GENERATIONS) throw new ApiFailure(429, 'Sprite artist is busy. Try again shortly.');
    takeAiBudget(client, 5);
    active++;
    try {
      return validBase64Image(await generateImage(prompt));
    } finally {
      active--;
    }
  };

  app.post('/api/element-emoji', async (req, res) => {
    try {
      if (typeof req.body?.name !== 'string' || !req.body.name.trim() || req.body.name.length > 160) {
        throw new ApiFailure(400, 'Provide an element name under 160 characters.');
      }

      const client = clientId(req);
      const key = emojiKey(req.body.name);
      const regenerate = req.body?.regenerate === true;
      const shiny = req.body?.shiny === true;
      if (req.body?.style !== undefined && (!regenerate || !isSpriteArtStyle(req.body.style))) {
        throw new ApiFailure(400, 'Choose a valid art style for an explicit reroll.');
      }
      const style: SpriteArtStyle = isSpriteArtStyle(req.body?.style) ? req.body.style : DEFAULT_SPRITE_ART_STYLE;
      const variation = typeof req.body?.variation === 'string' ? req.body.variation.trim().slice(0, 64) : '';
      // Different identity at *all* cache layers, so a shiny cannot reuse or
      // overwrite the normal sprite even if both are generated concurrently.
      const cacheKey = `${SPRITE_ENGINE_VERSION}:${shiny ? 'shiny:' : ''}${key}`;
      const pendingKey = regenerate ? `${cacheKey}:regenerate:${style}:${variation || 'fresh'}` : cacheKey;

      let image = regenerate ? undefined : completed.get(cacheKey);
      if (!image) {
        if (!regenerate) {
          // Default art is generated once per engine version and then reused from Cloudflare's
          // persistent edge cache. This removes repeat image-model calls without changing art quality.
          const resolved = await cachedWork<GeminiImageResult>('element-sprite-v9', cacheKey, () => generate(buildSpritePrompt(key, '', shiny), client));
          image = validBase64Image(resolved.value);
        } else if (variation) {
          // A new variation token requests new art; retrying the same token is idempotent.
          // Keep previews separate from canonical sprites, including style and shiny identity.
          const resolved = await cachedWork<GeminiImageResult>('element-sprite-reroll-v1', pendingKey, () => generate(buildSpritePrompt(key, variation, shiny, style), client), 86400);
          image = validBase64Image(resolved.value);
        } else {
          // Explicit rerolls stay fresh by design. Same simultaneous reroll is still deduplicated.
          let job = pending.get(pendingKey);
          if (!job) {
            job = generate(buildSpritePrompt(key, variation, shiny, style), client);
            pending.set(pendingKey, job);
          }
          try {
            image = await job;
          } finally {
            pending.delete(pendingKey);
          }
        }

        // Rerolls are previews, not replacements for the canonical sprite.
        // Only default generations populate the shared in-memory cache.
        if (!regenerate) {
          if (completed.size >= 500) completed.delete(completed.keys().next().value!);
          completed.set(cacheKey, image);
        }
      }

      res.json({
        imageBase64: image.data,
        mimeType: image.mimeType,
        provenance: `${image.model.startsWith('@cf/') ? 'cloudflare-workers-ai'
          : image.model.startsWith('runware:') ? 'runware-flux'
            : image.model === 'muse_image' ? 'runway-muse' : 'gemini-native-image'}-${isPixelSpriteStyle(style) ? 'pixel-art' : 'sprite-art'}`,
        model: image.model,
        engineVersion: SPRITE_ENGINE_VERSION,
        shiny,
        style,
      });
    } catch (error) {
      const failure = publicFailure(error);
      res.status(failure.status).json({ error: failure.error });
    }
  });
}
