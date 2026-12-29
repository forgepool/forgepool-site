import { defaultLight, lightAt, lightPosition, scene } from './camera.mjs';
import { loadAssets } from './assets.mjs';
import { createRenderer } from './renderer.mjs';

export function follow(light, target, seconds) {
  const weight = 1 - Math.exp(-seconds / .18);
  const next = light.map((value, i) => value + (target[i] - value) * weight);
  return next.every((value, i) => Math.abs(value - target[i]) < .001) ? target : next;
}

export function startScene(stage, button, options = {}) {
  const canvas = stage.querySelector('canvas');
  const environment = stage.querySelector('.environment');
  const page = stage.closest('.site-page');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const low = options.low ?? (!pointer.matches || navigator.hardwareConcurrency <= 4);
  const preset = options.light ?? defaultLight;
  let target = preset;
  let light = preset;
  let time = options.time ?? 0;
  let renderer, request, pending, last;
  let paused = options.time !== undefined;

  function updateReflection() {
    const [x, y] = lightPosition(light);
    const rect = stage.getBoundingClientRect();
    const left = rect.left + rect.width * x;
    const top = rect.top + rect.height * y;
    page.style.setProperty('--light-position', `${left}px ${top}px`);
    page.style.setProperty('--glint-side', `${x * 100}%`);
    page.style.setProperty('--glint-strength', String(.45 + .55 * (1 - y)));
  }

  function tick(now) {
    request = requestAnimationFrame(tick);
    const delta = now - last;
    if (delta < (low ? 1000 / 20 : 1000 / 30) - 1) return;
    last = now;
    const elapsed = Math.min(delta / 1000, .1);
    time += elapsed;
    if (light !== target) {
      light = follow(light, target, elapsed);
      updateReflection();
    }
    renderer.draw(light, time);
  }

  function play() {
    cancelAnimationFrame(request);
    if (!renderer) return;
    button.textContent = paused ? 'Animation starten' : 'Animation pausieren';
    if (!paused) {
      last = performance.now();
      request = requestAnimationFrame(tick);
    }
  }

  function stop() {
    cancelAnimationFrame(request);
    pending?.abort();
    pending = undefined;
    renderer?.dispose();
    renderer = undefined;
    stage.dataset.state = 'fallback';
    button.hidden = true;
    canvas.width = canvas.height = 1;
    target = light = preset;
    page.style.removeProperty('--light-position');
    page.style.removeProperty('--glint-side');
    page.style.removeProperty('--glint-strength');
  }

  async function start() {
    if (reduced.matches || document.hidden || pending || renderer) return;
    const signal = new AbortController();
    pending = signal;
    try {
      const assets = await loadAssets(signal.signal);
      try {
        await environment.decode();
        if (signal.signal.aborted) return;
        canvas.width = canvas.height = low ? 480 : scene.size;
        renderer = createRenderer(canvas, assets);
        updateReflection();
        renderer.draw(light, time);
        stage.dataset.state = 'ready';
        button.hidden = false;
        play();
      } finally {
        assets.close();
      }
    } catch (error) {
      if (!signal.signal.aborted) {
        stop();
        console.warn('Scene fallback', error);
      }
    } finally {
      if (pending === signal) pending = undefined;
    }
  }

  function visibility() {
    if (reduced.matches || document.hidden) stop();
    else start();
  }

  function reset() {
    target = preset;
  }

  page.addEventListener('pointermove', event => {
    if (!pointer.matches || event.pointerType !== 'mouse' || paused) return;
    const rect = stage.getBoundingClientRect();
    const clamp = value => Math.max(0, Math.min(1, value));
    target = lightAt(clamp((event.clientX - rect.left) / rect.width),
      clamp((event.clientY - rect.top) / rect.height));
  });
  page.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  pointer.addEventListener('change', reset);
  button.addEventListener('click', () => {
    paused = !paused;
    play();
  });
  canvas.addEventListener('webglcontextlost', stop);
  document.addEventListener('visibilitychange', visibility);
  reduced.addEventListener('change', visibility);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', visibility);
  window.addEventListener('resize', () => { if (renderer) updateReflection(); });
  start();
}
