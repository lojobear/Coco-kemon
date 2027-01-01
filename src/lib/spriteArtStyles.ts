/** Shared style choices for generation and explicit edits. */
export const SPRITE_ART_STYLES = {
  collectible: {
    label: 'Boop Collectible',
    description: 'Colorful isometric miniatures with bold outlines and crisp inventory-style pixels',
    prompt: 'Draw one original Boop collectible with a silhouette readable at handheld menu size. Use an elevated three-quarter orthographic view. Give furniture and geometric objects clear stepped isometric planes, and keep round forms and living subjects softly rounded in shape with compact miniature proportions. Keep the named subject recognizable. Use saturated local colours, warm top-left lighting, stepped three-to-five-tone shading per material, and a continuous bold near-black outer outline. Use thinner colored interior lines and one or two crisp identifying details, such as a weave, bright metal highlight or fabric seam, where the material calls for it. Keep intentional gaps clear and use tidy pixel clusters that read at small sizes. No franchise characters or branding.',
  },
  overworld: {
    label: 'Overworld Pixel Miniature',
    description: 'Rounded overworld miniatures with stepped pixel shading and bold black outlines',
    prompt: 'Draw an original overworld miniature from a slightly elevated front three-quarter orthographic camera. Use compact figurine proportions, rounded forms and enlarged defining features. Characters have larger heads and shorter limbs where appropriate. Keep recognizable objects in their own shapes. Use cheerful local colours and matte top-left lighting, rendered with three to five flat pixel shades per material. Use clean pixel clusters, stepped highlights, and a bold continuous near-black silhouette outline with finer coloured lines between parts. Preserve open spaces like handles and gaps between limbs. Use original designs with no franchise characters or branding.',
  },
  bdsp: {
    label: 'Overworld Miniature 3D',
    description: 'Rounded chibi miniatures with soft shading, matte colour and an elevated orthographic view',
    prompt: 'Faithfully match the overworld rendering of Pokémon Brilliant Diamond and Shining Pearl (2021 Nintendo Switch), not its battle art. Adapt the named subject as an original asset for that overworld. Miniature figurine proportions: compact body, enlarged defining features, and for characters a large head and short limbs. Objects remain objects. Smooth-shaded low-poly 3D geometry, rounded bevels, simplified forms and textures, smooth predominantly matte materials and tiny soft highlights. Cheerful saturated local colours, broad diffuse top-left lighting, gentle coloured shadows and subtle ambient occlusion only where parts meet. Slightly elevated front three-quarter orthographic camera with no perspective distortion. Clean silhouette with smooth antialiased contours, no drawn outlines. No pixel art, emoji, photoreal textures, excessive gloss, hard rim lights or dramatic lighting.',
  },
  party: {
    label: 'Party Menu Pixel',
    description: '32px three-quarter icons with compact silhouettes and cel shading',
    prompt: 'Miniature pixel art party menu icon of [SUBJECT], modeled on a 32x32 pixel grid upscaled with sharp, crisp nearest-neighbor pixel edges. Three-quarter front-facing icon pose with slightly exaggerated, compact proportions for clear readability at small scale. Continuous 1-pixel dark outer outline around the silhouette, with selective dark-tinted colored interior outlines instead of harsh black everywhere. Limited palette of roughly 10–15 colors with crisp 2-step cel-shading (base tone, shadow tone, and single-pixel specular highlights), zero anti-aliasing, zero gradients, and zero blur. Centered with generous breathing room on a completely flat, pure solid white (#FFFFFF) background with no drop shadows, borders, floor, text, or grid lines.',
  },
  toybox: {
    label: 'Toybox Isometric',
    description: 'Colorful three-quarter pixel art with dark outlines and detailed materials',
    prompt: 'Hand-drawn 192x192 isometric toybox pixel art. Use an elevated three-quarter view that makes the subject’s main parts and depth easy to read. Give the silhouette a bold near-black stepped outline, with thinner dark local outlines between parts. Use bright saturated local colours, broad lit planes and 3–5 clean stepped shades per material. Keep small subject-specific details crisp, such as painted markings, a fabric seam or woven fibers where the real object calls for them. Leave real gaps open and keep the subject readable at thumbnail size. Center it large with a clear margin. Use hard square pixels and a flat background for transparency. Avoid blur, gradients, noisy dithering, random props or base tiles.',
  },
  original: {
    label: 'Original 2.5D Pixel',
    description: 'Bright local colours, crisp outlines, and polished RPG inventory art',
    // Boop’s original v9 art direction. Lighting and colour are part of the style.
    prompt: 'High-end 32-bit crafting RPG inventory sprite with a polished 2.5D finish. Center the subject at 72–82% of the canvas. Use a crisp 1–2 pixel outline in a deep, saturated local colour. Keep 65–75% of the sprite in bright or medium-light local colours, with 4–6 hue-shifted colour steps and small coloured shadows. Use bright upper-left light, crisp rectangular highlights, layered planes and pixel-stepped bevels. Prefer a subtle three-quarter or isometric view where it helps show volume. Work on an implied 96x96 pixel grid. Show material-specific facets, joints, seams or veins where they help identify the subject. Avoid muddy brown casts, default black outlines, soft airbrushing and noisy texture.',
  },
  boop: { label: 'Boop Starter Pixel', description: 'Bold silhouettes, crisp 32px edges, and warm top-left light', prompt: 'Hand-authored-style 32x32 game sprite. One instantly recognizable subject with a clean silhouette, crisp dark navy or local-colour outline, and 8–16 flat colours in large, deliberate pixel clusters. Use top-left light, small stepped highlights and distinct lower-right shadows. Use the Boop starter treatment: bold shape, meaningful negative space, and one or two distinctive details that read at thumbnail size. Draw the requested subject with its own silhouette, local colours and anatomy. No white sticker border, gradients, antialiasing, texture noise, platform or external glow.' },
  classic: { label: 'Classic Boop', description: 'Isometric pixel art with bold, readable menu-icon silhouettes', prompt: '' },
  retro: { label: 'Retro 16-bit', description: 'Chunky pixels, classic RPG palette', prompt: 'Classic 16-bit RPG inventory pixel art; chunky square pixel clusters, limited 16–24 color palette, strong silhouette, stepped shadows, crisp hard edges. No gradients.' },
  hd: { label: 'HD Pixel Art', description: 'Fine pixels, richer textures', prompt: 'High-definition pixel art inventory icon; fine crisp pixel clusters, rich material texture, precise highlights, detailed readable silhouette, no smooth gradients or anti-aliasing.' },
  handheld: { label: 'Handheld Monster Pixel', description: 'Expressive collectible sprites with crisp outlines', prompt: 'Original handheld monster-collecting RPG inventory sprite, clean 1–2 pixel dark outlines, saturated local colours, compact expressive silhouette, crisp stepped highlights and shadows; no text or franchise branding.' },
  monstermenu: {
    label: 'Handheld Monster Menu',
    description: '32px roster icons with chunky outlines and up to eight colours',
    prompt: 'Original 32x32 handheld creature-collection roster icon that reads at actual menu size. Center one compact silhouette using a side or slight three-quarter pose. Use a one-pixel dark local outline, 4–8 flat colours, large connected shapes, one shadow step and tiny highlights. Preserve the named subject and its distinguishing parts; objects stay objects. Keep faces and patterns simple. Use original silhouettes and no franchise characters, symbols, interface, text or borders.',
  },
  sticker: {
    label: 'Pixel Sticker',
    description: 'Flat bright shapes with a crisp paper-cut border',
    prompt: 'Original 96x96 pixel sticker of the named subject, with flat saturated fills, simple overlapping shapes and a clean two-pixel ivory cutline hugging the silhouette. Show the most recognizable angle. Use one compact shadow colour inside the subject. Keep the area outside the cutline clear; no paper sheet, drop shadow, lettering or decorative frame.',
  },
  blueprint: {
    label: 'Blueprint Pixel',
    description: 'Cyan technical linework with navy recesses',
    prompt: 'Original 96x96 technical pixel illustration of the named subject. Trace its real structure in thin pale-cyan lines, with deep navy fills on the shadow faces and one brighter accent on important edges. Prefer a readable oblique view and use open negative spaces where the real subject has gaps. Keep diagram details inside the silhouette. No blueprint sheet, grid, measurements, arrows or labels.',
  },
  stamp: {
    label: 'Ink Stamp Pixel',
    description: 'Two-tone print with carved highlights and sharp edges',
    prompt: 'Original 64x64 pixel icon styled as a small carved ink print. Use exactly two opaque colours: deep indigo for bold ink areas and warm ivory for sparse carved highlights. Keep the shape instantly recognizable, with a few short stepped marks to suggest texture. Let true openings show through transparently. No paper rectangle, badge rim, lettering, drop shadow or gradients.',
  },
  arcade: {
    label: 'Arcade 32-bit',
    description: '192px arcade collectibles with plum outlines, stepped shading and bright square highlights',
    prompt: 'Detailed 32-bit arcade game inventory sprite. One tactile, playfully exaggerated collectible in a slightly elevated three-quarter view. Draw a bold silhouette in chunky square stair steps, with a continuous inky aubergine outline and fine interior lines in darker local colours. Warm upper-left light, punchy contrast, jewel-bright midtones and cool deep shadows. Sculpt the volume with clean stepped pixel clusters in 4–6 shades per material. Place tiny square highlights on the brightest edges. Use broad, distinct facets, crisp seams and one striking secondary colour. Hard pixel edges, no blur, gradients, dithering or soft glow.',
  },
  micro: { label: 'Micro 8-bit', description: 'Tiny 32px icons with a restricted palette', prompt: '32x32 original 8-bit pixel inventory icon, 4–8 colours, bold clusters, minimal detail, no gradients or antialiasing.' },
  gameboy: { label: 'Monochrome Handheld', description: 'Four green-gray shades, retro handheld look', prompt: 'Original classic monochrome handheld game sprite, four distinct olive-green and charcoal shades, crisp 48x48 pixel grid, strong silhouette, no extra colours.' },
  advance: { label: 'GBA-style Pixel', description: 'Colourful 64px handheld RPG art', prompt: 'Original 64x64 handheld RPG inventory icon with a rich but limited palette, crisp local-colour outlines, readable clusters, vibrant highlights and stepped shadows.' },
  furni: {
    label: 'Isometric Furni',
    description: 'Detailed 128px isometric pixel art with distinct materials and crisp shading',
    prompt: 'Original 128x128 virtual-hotel inventory pixel art. Use a classic 2:1 isometric view with near-vertical uprights and crisp stepped diagonals for furniture and objects with planar faces. Preserve natural poses and contours for living or irregular subjects. Show distinct parts, believable materials and fine details that identify this subject, such as joinery, trim, seams or surface grain where they belong. Keep broad readable colour clusters alongside the smaller details. Use thin local-colour outlines, shaded side faces and precise upper-left highlights. Use hard square pixels and a clear margin, with no smooth gradients, noisy dithering, decorative base or fake hardware.',
  },
  dungeon: { label: 'Dungeon RPG', description: 'Dark fantasy loot with dramatic highlights', prompt: 'Original dark fantasy dungeon loot pixel icon, deep cool shadows, bright metallic or magical highlights, strong silhouette, controlled 24-colour palette, sharp square pixels.' },
  cozy: { label: 'Cozy Farming Pixel', description: 'Warm, cheerful farming-game inventory art', prompt: 'Original cozy farming RPG inventory pixel art, warm cheerful colours, soft rounded pixel clusters, crisp brown or local-colour outlines, simple tactile material details.' },
  tactics: { label: 'Tactical Isometric', description: 'Detailed pixel art with angled views and crisp shading', prompt: 'Draw the named subject as detailed pixel art. Use a 3/4 view when it helps show the actual form, with deliberate colour clusters, crisp diagonal pixel stair-steps and restrained internal shading. All visible surfaces belong to the subject itself.' },
  neon: { label: 'Neon Cyber Pixel', description: 'Electric cyan and violet arcade pixels', prompt: 'Original cyberpunk pixel inventory icon, dark ink outline, electric cyan and violet accents, sharply stepped neon highlights confined to silhouette, no glow outside subject.' },
  dither: { label: 'Dithered Retro', description: 'Limited palette with deliberate checker shading', prompt: 'Original retro computer pixel art, 12–16 colour palette, deliberate ordered dithering on material shadow planes, crisp pixel clusters and strong readable silhouette.' },
  storybook: { label: 'Storybook Pixel', description: 'Painterly pixel clusters and jewel-tone colours', prompt: 'Original storybook fantasy pixel inventory icon, jewel tones, intricate hand-placed pixel clusters, soft colour ramps expressed as discrete pixels, clear silhouette.' },
  metal: { label: 'Metallic Pixel', description: 'High-contrast metallic inventory icons', prompt: 'Original polished metallic RPG pixel icon, crisp stepped specular highlights, dark contrast, material-specific colour, carefully placed bright pixel accents, no smooth gradients.' },
  porcelain: { label: 'Porcelain Miniature', description: 'Glazed ceramic collectible', prompt: 'Hand-painted glazed porcelain miniature, delicate ceramic detail, subtle glossy highlights, small collectible sculpture, smooth edges, no pedestal.' },
  origami: { label: 'Origami Sculpture', description: 'Folded paper geometric art', prompt: 'Original folded origami sculpture of the exact subject, crisp paper creases, angular folded planes, vivid paper colours, soft internal shading, isolated silhouette.' },
  glass: { label: 'Art Glass', description: 'Translucent sculpted glass collectible', prompt: 'Miniature sculpted art-glass collectible, richly coloured glass with controlled refraction, bright specular highlights and recognizable solid silhouette, no external glow or pedestal.' },
} as const;
export type SpriteArtStyle = keyof typeof SPRITE_ART_STYLES;
export const DEFAULT_SPRITE_ART_STYLE: SpriteArtStyle = 'arcade';
export function isSpriteArtStyle(value: unknown): value is SpriteArtStyle {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SPRITE_ART_STYLES, value);
}
export function styleDirection(style: SpriteArtStyle): string { return SPRITE_ART_STYLES[style].prompt; }
export function readPromptArtStyle(prompt: string): SpriteArtStyle {
  const value = prompt.match(/^ART STYLE ID: ([a-z]+)$/m)?.[1];
  return isSpriteArtStyle(value) ? value : 'classic';
}
export const PIXEL_STYLE_SIZES: Partial<Record<SpriteArtStyle, number>> = { collectible:112, overworld:96, party:32, toybox:192, original:96, boop:32, classic:112, retro:64, hd:192, handheld:96, monstermenu:32, sticker:96, blueprint:96, stamp:64, arcade:192, micro:32, gameboy:48, advance:64, furni:128, dungeon:96, cozy:64, tactics:128, neon:96, dither:96, storybook:128, metal:96 };
export function isPixelSpriteStyle(style: SpriteArtStyle): boolean { return PIXEL_STYLE_SIZES[style] !== undefined; }
export function spriteStyleSize(style: SpriteArtStyle):number { return PIXEL_STYLE_SIZES[style] ?? 512; }
