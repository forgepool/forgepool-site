import assert from 'node:assert/strict';
import test from 'node:test';
import { optimize } from 'svgo';

// Exercise SVGO's selector adapter with the scoped security overrides.
// The public SVG files themselves are served without transformation.
test('SVGO still resolves nested selectors and preserves unrelated shapes', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
    <style>g > .ink { fill: red }</style>
    <g><path class="ink" d="M1 1L4 5"/></g>
    <circle cx="7" cy="7" r="2" fill="blue"/>
  </svg>`;
  const result = optimize(svg, { plugins: ['inlineStyles'] });
  assert.match(result.data, /<path[^>]+(?:fill="red"|fill:\s*red)/);
  assert.match(result.data, /<circle[^>]+fill="blue"/);
});
