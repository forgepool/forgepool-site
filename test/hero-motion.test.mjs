import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mountHeroMotion } from '../src/scripts/hero-motion.mjs';
import { bluePulse, sunPulse } from '../src/scripts/hero-light-effects.mjs';

function target(properties = {}) {
  const handlers = new Map();
  return {
    ...properties,
    addEventListener(type, handler) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(handler);
    },
    removeEventListener(type, handler) { handlers.get(type)?.delete(handler); },
    emit(type, payload = {}) {
      for (const handler of handlers.get(type) ?? []) handler(payload);
    },
  };
}

function fixture({ reduced = false, complete = true, width = 1672, height = 941, context = {}, rendererFailure = false } = {}) {
  const frames = new Map();
  const paints = [];
  let nextId = 0;
  let rendererCount = 0;
  const image = target({ complete, naturalWidth: width, naturalHeight: height });
  const canvas = { hidden: true, getContext: () => context };
  const label = { textContent: '' };
  const toggle = target({ hidden: true, dataset: {}, querySelector: () => label });
  const scene = { querySelector: selector => selector === 'img' ? image : canvas };
  const doc = target({
    hidden: false,
    querySelector: selector => selector === '[data-hero-scene]' ? scene : toggle,
  });
  const media = target({ matches: reduced });
  const win = {
    matchMedia: () => media,
    requestAnimationFrame: handler => { frames.set(++nextId, handler); return nextId; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  const controller = mountHeroMotion(doc, win, () => {
    rendererCount++;
    if (rendererFailure) throw new Error('test renderer failure');
    return time => paints.push(time);
  });
  const tick = time => {
    const next = [...frames.values()];
    frames.clear();
    next.forEach(handler => handler(time));
  };
  return { image, canvas, label, toggle, doc, media, frames, paints, tick, controller, getRendererCount: () => rendererCount };
}

test('light periods are bounded and loop without jumps', () => {
  for (const [pulse, period] of [[bluePulse, 8], [sunPulse, 9]]) {
    assert.equal(pulse(0), 0);
    assert.equal(pulse(period), 0);
    assert.ok(Math.abs(pulse(period / 2) - 1) < 1e-10);
    assert.ok(pulse(period - .001) < .001);
    for (let t = -period; t <= period * 2; t += .1) {
      assert.ok(pulse(t) >= 0 && pulse(t) <= 1);
    }
  }
});

test('motion starts lazily and caps paints to about 30 FPS', () => {
  const f = fixture();
  assert.equal(f.toggle.hidden, false);
  assert.equal(f.label.textContent, 'Animation pausieren');
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.getRendererCount(), 0);
  assert.equal(f.frames.size, 1);
  f.tick(0);
  f.tick(16);
  f.tick(34);
  assert.equal(f.canvas.hidden, false);
  assert.equal(f.getRendererCount(), 1);
  assert.equal(f.paints.length, 2);
  assert.ok(Math.abs(f.paints[1] - .034) < 1e-9);
  assert.equal(f.frames.size, 1);
});

test('pause shows original static image and resumes explicitly', () => {
  const f = fixture();
  f.tick(0);
  f.toggle.emit('click');
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.label.textContent, 'Animation starten');
  assert.equal(f.toggle.dataset.paused, 'true');
  assert.equal(f.frames.size, 0);
  f.toggle.emit('click');
  assert.equal(f.toggle.dataset.paused, 'false');
  f.tick(5000);
  assert.equal(f.canvas.hidden, false);
  assert.equal(f.paints.at(-1), 0);
  assert.equal(f.getRendererCount(), 1);
});

test('reduced motion is static until an explicit request; enabling reduction stops immediately', () => {
  const f = fixture({ reduced: true });
  assert.equal(f.toggle.dataset.paused, 'true');
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.frames.size, 0);
  assert.equal(f.getRendererCount(), 0);
  f.toggle.emit('click');
  f.tick(0);
  assert.equal(f.canvas.hidden, false);
  f.media.emit('change', { matches: true });
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.frames.size, 0);
  f.media.emit('change', { matches: false });
  assert.equal(f.frames.size, 0);
});

test('background tabs suspend animation, preserving manual pause and active time', () => {
  const f = fixture();
  f.tick(0);
  f.tick(34);
  f.doc.hidden = true;
  f.doc.emit('visibilitychange');
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.frames.size, 0);
  f.doc.hidden = false;
  f.doc.emit('visibilitychange');
  f.tick(5000);
  assert.ok(Math.abs(f.paints.at(-1) - .034) < 1e-9);
  f.toggle.emit('click');
  f.doc.hidden = true;
  f.doc.emit('visibilitychange');
  f.doc.hidden = false;
  f.doc.emit('visibilitychange');
  assert.equal(f.frames.size, 0);
});

test('waits for the image and does not expose a useless control on failure', () => {
  const f = fixture({ complete: false });
  assert.equal(f.toggle.hidden, true);
  assert.equal(f.frames.size, 0);
  f.image.emit('load');
  assert.equal(f.toggle.hidden, false);
  assert.equal(f.frames.size, 1);

  for (const options of [{ width: 0 }, { height: 900 }, { context: null }]) {
    const broken = fixture(options);
    assert.equal(broken.toggle.hidden, true);
    assert.equal(broken.canvas.hidden, true);
    assert.equal(broken.frames.size, 0);
  }
  const broken = fixture({ complete: false });
  broken.image.emit('error');
  broken.image.emit('load');
  assert.equal(broken.toggle.hidden, true);
  assert.equal(broken.frames.size, 0);
});

test('dispose removes handlers and prevents animation restart', () => {
  const f = fixture();
  f.tick(0);
  f.controller.dispose();
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.toggle.hidden, true);
  f.toggle.emit('click');
  f.media.emit('change', { matches: false });
  f.doc.emit('visibilitychange');
  assert.equal(f.frames.size, 0);
});


test('renderer failure falls back to the original and hides control', () => {
  const f = fixture({ rendererFailure: true });
  f.tick(0);
  assert.equal(f.canvas.hidden, true);
  assert.equal(f.toggle.hidden, true);
  assert.equal(f.frames.size, 0);
});

test('homepage artwork is a locally served WebP within its 500 KiB budget', async () => {
  const asset = await readFile(new URL('../public/images/backgrounds/forgepool-hero-v4.webp', import.meta.url));
  assert.equal(asset.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(asset.subarray(8, 12).toString('ascii'), 'WEBP');
  assert.ok(asset.length > 10000 && asset.length <= 500 * 1024);
});
