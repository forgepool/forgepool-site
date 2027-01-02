import { startScene } from './controller.mjs';
import { mountGlass } from './glass-light.mjs';
import { origin, scale, scene } from './camera.mjs';

const percent = (value, size) => `${value / size * 100}%`;
const placement = {
  left: percent(origin[0], scene.width),
  top: percent(origin[1], scene.height),
  width: percent(scene.size * scale, scene.width),
};

export function mountHero(options) {
  const page = document.querySelector('.home-page');
  const stage = page.querySelector('.scene');
  // Set individual CSS properties so the page needs no inline style permission.
  Object.assign(stage.querySelector('canvas').style, placement);
  const pause = page.querySelector('[data-hero-motion-toggle]');
  if (page.classList.contains('master') && typeof ResizeObserver !== 'undefined') {
    mountGlass(page);
  }
  startScene(stage, pause, options);
}
