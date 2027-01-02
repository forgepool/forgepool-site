import test from 'node:test';
import assert from 'node:assert/strict';
import { glassProfile } from '../tools/scene-preview/glass-profile.mjs';

// Owner's AP2.3c.3 sRGB fixtures, sampled across each selected glint.
const checks = {
  nav: {
    rest: [1128, 45], base: [52, 66, 64],
    colours: [[84,85,72],[103,95,76],[215,195,160],[255,246,214],[165,143,111],[102,94,75],[84,84,72]]
  },
  panel: {
    rest: [1473, 600], base: [163, 153, 132],
    colours: [[173,159,134],[209,179,140],[255,251,208],[255,250,235],[255,227,169],[202,176,139],[172,158,133]]
  }
};
const boxes = {
  nav: { x:1058.45, y:42.57, w:74.06, h:36.16, r:11.3 },
  panel: { x:1115.99, y:599.81, w:404.8, h:283.97, r:21.5 },
};

for (const [id, check] of Object.entries(checks)) {
  test(id + ' reproduces the selected core, shoulders and bloom', () => {
    const [x,y] = check.rest;
    // The study samples integer pixels around a subpixel arc centre.
    const centre = id === 'nav' ? [1128.1358497062786, 44.9412483601547] : [1473, 599.81];
    const shade = glassProfile(id, boxes[id], ...centre, 1);
    const samples = [-8,-4,-1,0,1,4,8].map(dy => {
      const rgb = new Uint8ClampedArray(3);
      shade(rgb, check.base, x, y + dy);
      return [...rgb];
    });
    assert.deepEqual(samples, check.colours);
  });
}
