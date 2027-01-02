import { startScene } from './controller.mjs';
import { mountGlass } from './glass-light.mjs';

export function mountHero(options) {
  const page = document.querySelector('.home-page');
  const pause = page.querySelector('[data-hero-motion-toggle]');
  if (page.classList.contains('master') && typeof ResizeObserver !== 'undefined') {
    mountGlass(page);
  }
  startScene(page.querySelector('.scene'), pause, options);
}
