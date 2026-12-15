import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGeminiImage, getGeminiImageModels, nextWorkersAiResetUtc } from '../server/gemini.js';
import { setWorkersAiBinding } from '../server/workersAi.js';
import { buildSpritePrompt } from '../server/emoji.js';

function verboseSpritePrompt() {
  return [
    'Create one premium pixel-art inventory sprite for this exact subject: "Obsidian Dragon".',
    'This is a reroll. Variation token: "upgrade-abc123". Keep the exact subject identity.',
    ...Array.from({ length: 30 }, () => 'Long high-quality material shading and distinctive anatomy instructions repeated for the premium image model.'),
  ].join('\n');
}

test('Subject-specific art direction avoids global brown cast and repeated generic shape', async () => {
  const { spriteColorDirection } = await import('../server/spriteStyle.js');
  const lake = spriteColorDirection('Ice Lake');
  const leaf = spriteColorDirection('Green Leaf');
  const battery = spriteColorDirection('Electric Battery');
  const bread = spriteColorDirection('Toasted Bread');
  assert.match(lake, /azure|cyan|teal/i);
  assert.match(leaf, /green|emerald/i);
  assert.match(battery, /silver|cyan/i);
  assert.match(bread, /brown/i);
  assert.notEqual(lake, leaf);
  assert.notEqual(lake, battery);
  const prompt = buildSpritePrompt('Ice Lake','',false,'classic');
  assert.match(prompt, /BOOP v19 COMPACT ISOMETRIC FURNI PIXEL ART/);
  assert.match(prompt, /112x112/);
  assert.match(prompt, /55–70%/);
  assert.match(prompt, /20–48 flat pixel colours/);
  assert.match(prompt, /disconnected fragments/i);
  assert.match(prompt, /muddy universal brown tint/i);
  assert.match(prompt, /SUBJECT-BASED PALETTE:.*Aquatic or ice elements/);
  assert.match(prompt, /#FF00FF/);
  assert.doesNotMatch(prompt, /thick nearly-black NAVY outer outline/);
});

test('Shiny and reroll keep the same object but different palette and geometry', () => {
  const shiny = buildSpritePrompt('Cobalt Battery', '', true, 'classic');
  assert.match(shiny, /SHINY \/ ALTERNATE COLORWAY/);
  assert.match(shiny, /cool silver\/graphite casing/);
  const reroll = buildSpritePrompt('Chess Table', 'new-angle', false, 'classic');
  assert.match(reroll, /Variation token: "new-angle"/);
});

test('Klein receives the complete Overworld Pixel Miniature prompt in one multipart image request', async () => {
  const calls: Array<{model: string; form: FormData}> = [];
  setWorkersAiBinding({
    run: async (model: string, input: any) => {
      const form = await new Response(input.multipart.body, { headers: { 'content-type': input.multipart.contentType } }).formData();
      calls.push({ model, form });
      return Response.json({ result: { image: 'A'.repeat(200) } });
    },
  });
  try {
    const prompt = buildSpritePrompt('Obsidian Dragon');
    const output = await generateGeminiImage(prompt);
    assert.equal(output.model, '@cf/black-forest-labs/flux-2-klein-4b');
    assert.deepEqual(calls.map(call => call.model), [output.model]);
    assert.equal(String(calls[0].form.get('prompt')).replace(/\r\n/g, '\n'), prompt);
    assert.match(prompt, /three-quarter orthographic camera/);
    assert.equal(calls[0].form.get('width'), '512');
    assert.equal(calls[0].form.getAll('input_image_0').length, 0);
  } finally {
    setWorkersAiBinding(undefined);
  }
});

test('provider limits are surfaced without calling another image model', async () => {
  const calls: string[] = [];
  setWorkersAiBinding({ run: async (model: string) => {
    calls.push(model);
    throw Object.assign(new Error('Request limit exceeded'), { status: 429 });
  } });
  try {
    await assert.rejects(generateGeminiImage(verboseSpritePrompt()), { status: 429 });
    assert.deepEqual(calls, ['@cf/black-forest-labs/flux-2-klein-4b']);
  } finally {
    setWorkersAiBinding(undefined);
  }
});

test('Steam uses a literal subject and flagged output does not trigger another model call', async () => {
  const prompt = buildSpritePrompt('steam');
  assert.match(prompt, /curl of water vapor from boiling water/);
  let calls = 0;
  setWorkersAiBinding({ run: async () => {
    calls++;
    throw new Error('3030: Your output has been flagged.');
  } });
  try {
    await assert.rejects(generateGeminiImage(prompt), {
      status: 422,
      message: /image provider blocked this sprite/,
    });
    assert.equal(calls, 1);
  } finally {
    setWorkersAiBinding(undefined);
  }
});

test('Gemini image fallback defaults to valid image model IDs', () => {
  const original = process.env.GEMINI_IMAGE_MODEL;
  try {
    delete process.env.GEMINI_IMAGE_MODEL;
    assert.deepEqual(getGeminiImageModels(), [
      'gemini-3.1-flash-lite-image',
      'gemini-3.1-flash-image',
    ]);
  } finally {
    if (original === undefined) delete process.env.GEMINI_IMAGE_MODEL;
    else process.env.GEMINI_IMAGE_MODEL = original;
  }
});

test('Gemini image retries a second image model after an unavailable first model', async () => {
  const original = process.env.GEMINI_IMAGE_MODEL;
  const calls: string[] = [];
  setWorkersAiBinding(undefined);
  try {
    delete process.env.GEMINI_IMAGE_MODEL;
    const fakeClient = {
      models: {
        generateContent: async ({ model }: { model: string }) => {
          calls.push(model);
          if (calls.length === 1) throw Object.assign(new Error('not found'), { status: 404 });
          return { candidates: [{ content: { parts: [{
            inlineData: { mimeType: 'image/png', data: 'B'.repeat(200) },
          }] } }] };
        },
      },
    };
    const result = await generateGeminiImage('one pixel-art item', fakeClient as any);
    assert.equal(result.model, 'gemini-3.1-flash-image');
    assert.deepEqual(calls, ['gemini-3.1-flash-lite-image', 'gemini-3.1-flash-image']);
  } finally {
    if (original === undefined) delete process.env.GEMINI_IMAGE_MODEL;
    else process.env.GEMINI_IMAGE_MODEL = original;
  }
});

test('Workers AI quota cooldown ends at the next UTC midnight (also across year boundary)', () => {
  assert.equal(nextWorkersAiResetUtc(Date.UTC(2026, 9, 25, 23, 45)), Date.UTC(2026, 9, 26));
  assert.equal(nextWorkersAiResetUtc(Date.UTC(2026, 11, 31, 23, 59)), Date.UTC(2027, 0, 1));
});


test('concrete semantic subjects survive premium image prompts', async () => {
  const {spriteSubjectDirection}=await import('../server/spriteStyle.js');
  assert.match(spriteSubjectDirection('Glassblowing'), /long metal blowpipe/);
  assert.match(spriteSubjectDirection('Space Rations'), /open silver foil pouch/);
  for (const [name, detail] of [['Glassblowing',/blowpipe/],['Space Rations',/food ration KIT/]] as const) {
    const premium=buildSpritePrompt(name, '', false, 'classic');
    assert.match(premium,/SUBJECT DESIGN:/);
    assert.match(premium,detail);

  }
});
