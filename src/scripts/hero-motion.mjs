import { createLightRenderer, HERO_WIDTH, HERO_HEIGHT } from './hero-light-effects.mjs';

const FRAME_INTERVAL = 1000 / 30;

/**
 * Keep the original image visible when motion is paused, unsupported or undesired.
 * Dependencies are injectable so scheduling and accessibility can be tested without a browser.
 */
export function mountHeroMotion(doc, win, makeRenderer = createLightRenderer) {
  const scene = doc.querySelector('[data-hero-scene]');
  const toggle = doc.querySelector('[data-hero-motion-toggle]');
  const label = toggle?.querySelector('[data-hero-motion-label]');
  const image = scene?.querySelector('img');
  const canvas = scene?.querySelector('canvas');
  if (!image || !canvas || !toggle || !label || !win.matchMedia || !win.requestAnimationFrame) return;

  const media = win.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = media.matches;
  let ready = false;
  let failed = false;
  let disposed = false;
  let render;
  let frame = null;
  let lastTick = null;
  let lastPaint = -Infinity;
  let elapsed = 0;

  function stop() {
    if (frame !== null) win.cancelAnimationFrame(frame);
    frame = null;
    lastTick = null;
    lastPaint = -Infinity;
    canvas.hidden = true;
  }

  function fail() {
    failed = true;
    stop();
    render = undefined;
    toggle.hidden = true;
  }

  const canPlay = () => ready && !failed && !disposed && !paused && !doc.hidden;

  function paint() {
    try {
      render ??= makeRenderer(image, canvas, () => doc.createElement('canvas'));
      render(elapsed);
      canvas.hidden = false;
      return true;
    } catch {
      fail();
      return false;
    }
  }

  function tick(timestamp) {
    frame = null;
    if (!canPlay()) {
      stop();
      return;
    }
    if (lastTick !== null) elapsed += Math.min((timestamp - lastTick) / 1000, .1);
    lastTick = timestamp;
    if (timestamp - lastPaint >= FRAME_INTERVAL - 1) {
      if (!paint()) return;
      lastPaint = timestamp;
    }
    frame = win.requestAnimationFrame(tick);
  }

  function update() {
    stop();
    if (!ready || failed || disposed) return;
    toggle.hidden = false;
    toggle.dataset.paused = String(paused);
    label.textContent = paused ? 'Animation starten' : 'Animation pausieren';
    if (canPlay()) frame = win.requestAnimationFrame(tick);
  }

  function onToggle() {
    paused = !paused;
    update();
  }

  function onPreference(event) {
    // When the user requests less movement, stop immediately. Resumption is explicit.
    if (event.matches) paused = true;
    update();
  }

  function onImageLoad() {
    if (disposed || failed || ready) return;
    if (image.naturalWidth !== HERO_WIDTH || image.naturalHeight !== HERO_HEIGHT) {
      fail();
      return;
    }
    try {
      if (!canvas.getContext('2d')) {
        fail();
        return;
      }
    } catch {
      fail();
      return;
    }
    ready = true;
    update();
  }

  function dispose() {
    disposed = true;
    stop();
    render = undefined;
    toggle.hidden = true;
    toggle.removeEventListener('click', onToggle);
    doc.removeEventListener('visibilitychange', update);
    media.removeEventListener('change', onPreference);
    image.removeEventListener('load', onImageLoad);
    image.removeEventListener('error', fail);
  }

  toggle.addEventListener('click', onToggle);
  doc.addEventListener('visibilitychange', update);
  media.addEventListener('change', onPreference);
  image.addEventListener('load', onImageLoad);
  image.addEventListener('error', fail);
  // A load event may already have fired before the module was evaluated.
  if (image.complete) onImageLoad();

  return { dispose };
}
