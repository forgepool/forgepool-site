import { defaultLight, lightPosition, scene } from './camera.mjs';
import { loadAssets } from './assets.mjs';
import { createRenderer } from './renderer.mjs';
import { bevelReflection, createMotion, reflection } from './lighting.mjs';

const pauseKey = 'forgepool.scene.paused';
function savedPause() {
  try {
    return localStorage.getItem(pauseKey) === 'true';
  } catch {
    return false;
  }
}

export function startScene(stage, button, options = {}) {
  const canvas = stage.querySelector('canvas');
  const environment = stage.querySelector('.environment');
  const page = stage.closest('.site-page');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  const low = options.low ?? (!pointer.matches || navigator.hardwareConcurrency <= 4);
  const preset = options.light ?? defaultLight;
  let motion = createMotion(preset);
  const trackStaticGlass = page.classList?.contains('master');
  const surfaces = [...page.querySelectorAll('.panel, .nav-link[aria-current]')];
  let light = preset;
  let time = options.time ?? 0;
  let renderer, request, pending, last;
  let paused = options.time !== undefined || savedPause();

  function updateReflection() {
    const [x, y] = lightPosition(light);
    const rect = stage.getBoundingClientRect();
    const left = rect.left + rect.width * x;
    const top = rect.top + rect.height * y;
    const reflections = surfaces.map(surface => {
      const style = getComputedStyle(surface);
      const box = surface.getBoundingClientRect();
      const radius = parseFloat(style.borderTopLeftRadius);
      const turn = parseFloat(style.getPropertyValue('--bevel-turn'));
      if (!Number.isFinite(turn)) return reflection(left, top, rect, box, radius);
      return bevelReflection(left, top, rect, box, radius, turn,
        parseFloat(style.borderLeftWidth) - 1, parseFloat(style.borderTopWidth) - 1);
    });
    page.style.setProperty('--light-position', `${left}px ${top}px`);
    surfaces.forEach((surface, i) => {
      const glint = reflections[i];
      if (glint.tangent !== undefined) surface.style.setProperty('--glint-tangent', glint.tangent + 'rad');
      surface.style.setProperty('--glint-x', `${glint.x}px`);
      surface.style.setProperty('--glint-y', `${glint.y}px`);
      surface.style.setProperty('--glint-strength', String(glint.strength));
    });
  }

  function tick(now) {
    request = requestAnimationFrame(tick);
    const delta = now - last;
    if (delta < (low ? 1000 / 20 : 1000 / 30) - 1) return;
    last = now;
    const elapsed = Math.min(delta / 1000, .1);
    time += elapsed;
    const next = motion.advance(elapsed);
    if (next) {
      light = next;
      updateReflection();
    }
    renderer.draw(light, time);
  }

  function play() {
    cancelAnimationFrame(request);
    if (!renderer) return;
    button.textContent = paused ? 'Animation starten' : 'Animation pausieren';
    updateReflection();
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
    if (reduced.matches || !paused) {
      light = preset;
      motion = createMotion(preset);
    }
    if (trackStaticGlass) {
      updateReflection();
      return;
    }
    page.style.removeProperty('--light-position');
    for (const surface of surfaces) {
      for (const name of ['x', 'y', 'strength', 'tangent']) {
        surface.style.removeProperty('--glint-' + name);
      }
    }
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
    motion.aim(...lightPosition(preset));
  }

  page.addEventListener('pointermove', event => {
    if (!renderer || !pointer.matches || event.pointerType !== 'mouse' || paused) return;
    const rect = stage.getBoundingClientRect();
    motion.aim((event.clientX - rect.left) / rect.width,
      (event.clientY - rect.top) / rect.height);
  });
  page.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  pointer.addEventListener('change', reset);
  button.addEventListener('click', () => {
    paused = !paused;
    try {
      localStorage.setItem(pauseKey, String(paused));
    } catch {
      // Private browsing may restrict storage. Keep the in-memory pause.
    }
    play();
  });
  canvas.addEventListener('webglcontextlost', stop);
  document.addEventListener('visibilitychange', visibility);
  reduced.addEventListener('change', visibility);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', visibility);
  function layoutChanged() {
    if (renderer || trackStaticGlass) updateReflection();
  }
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(layoutChanged);
    surfaces.forEach(surface => observer.observe(surface));
  }
  window.addEventListener('resize', layoutChanged);
  window.addEventListener('scroll', layoutChanged, { passive: true });
  layoutChanged();
  start();
}
