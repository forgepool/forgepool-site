import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { defaultLight, lightAt, lightPosition, project, scenePoint } from '../src/scripts/scene/camera.mjs';
import { paths } from '../src/scripts/scene/paths.mjs';
import { heads, length, period, route, segments } from '../src/scripts/scene/emission.mjs';
import { bevelReflection, createMotion, reflection } from '../src/scripts/scene/lighting.mjs';
import { startScene } from '../src/scripts/scene/controller.mjs';
import { decodeMesh } from '../src/scripts/scene/assets.mjs';

function near(actual, expected, tolerance = .001) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≠ ${expected}`);
}

test('the scene light and reflected position share a reversible mapping', () => {
  for (const point of [[0, 0], [.5, .5], [1, 1], lightPosition(defaultLight)]) {
    const light = lightAt(...point);
    lightPosition(light).forEach((value, i) => near(value, point[i]));
  }
  const front = lightAt(.5, .46);
  assert.ok(front[0] > 1 && front[1] < -1);
  assert.ok(lightAt(.5, .87)[2] < -1);
});

test('motion stays on the outer sphere and limits speed and acceleration', () => {
  const radius = Math.hypot(...defaultLight);
  for (const hz of [20, 30, 60, 120]) {
    const motion = createMotion(defaultLight);
    let point = lightPosition(defaultLight);
    let velocity = [0, 0];
    for (let frame = 0; frame < hz * 10; frame++) {
      const t = frame / hz;
      if (t < 2) motion.aim(0, 1);
      else if (t < 6) motion.aim(Math.floor(t * 10) % 2, Math.floor(t * 7) % 2);
      else motion.aim(.5, .87);
      const light = motion.advance(1 / hz);
      near(Math.hypot(...light), radius);
      const next = lightPosition(light);
      const speed = next.map((value, i) => (value - point[i]) * hz);
      assert.ok(Math.hypot(...speed) <= .341);
      assert.ok(Math.hypot(...speed.map((v, i) => v - velocity[i])) * hz < 2.7);
      velocity = speed;
      point = next;
    }
    near(point[1], .87, .01);
  }
});

test('glass highlights depend on surface bounds and track page offsets', () => {
  const stage = { width: 1586, height: 992 };
  const nav = { left: 1020, top: 30, width: 82, height: 44 };
  const panel = { left: 1117, top: 670, width: 405, height: 216 };
  for (const x of [126, 793, 1459]) {
    const a = reflection(x, 278, stage, nav, 8);
    const b = reflection(x, 278, stage, panel, 18);
    assert.ok(a.y > 0 && b.y < panel.height / 2 && a.strength > b.strength);
    assert.deepEqual(b, reflection(x, 78, stage, { ...panel, top: 470 }, 18));
  }
});

test('a glass highlight follows the perimeter and fades at the centre', () => {
  const box = { width: 200, height: 100, left: 0, top: 0 };
  const at = (x, y) => reflection(x, y, box, box, 12);
  near(at(100, 180).y, 100);
  near(at(100, -60).y, 0);
  near(at(240, 50).x, 200);
  near(at(-50, 50).x, 0);
  const corner = at(300, 150);
  near(Math.hypot(corner.x - 188, corner.y - 88), 12);
  assert.equal(at(100, 50).strength, 0);
});

test('V7 projection and channel endpoints register on all four joints', () => {
  // Recessing the source moves its projection by less than one native pixel.
  const reference = [
    [228.519, 168.604], [224.233, 392.019], [398.811, 334.352],
    [572.919, 410.498], [567.688, 189.805],
  ];
  assert.equal(segments.length, 14);
  route.forEach((point, i) => {
    project(point).forEach((value, axis) => near(value, reference[i][axis], .8));
    if (i > 0) assert.deepEqual(segments[i - 1].b.slice(0, 3), point);
    if (i < 4) assert.deepEqual(segments[i].a.slice(0, 3), point);
    if (i > 0 && i < 4) near(segments[i - 1].b[3], segments[i].a[3]);
  });
  near(length, 818.097);
});

test('B has two closed recessed paths and only four moving segments', () => {
  assert.deepEqual(paths.map(p => p.length), [7, 9]);
  const faces = new Set();
  for (const path of paths) {
    assert.deepEqual(path[0], path.at(-1));
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      assert.equal(a.filter((x, j) => x !== b[j]).length, 1);
      const mid = a.map((x, j) => (x + b[j]) / 2);
      near(Math.max(...mid.map(Math.abs)), 1.001);
      mid.forEach((v, j) => {
        if (Math.abs(v) === 1.001) faces.add(j * 2 + Number(v > 0));
      });
    }
  }
  assert.equal(faces.size, 6);
  for (const { a, b } of segments.slice(4)) assert.equal(Math.abs(a[3]) + Math.abs(b[3]), 0);
});

test('packed stone remains closed and consistently wound across UV seams', () => {
  const file = new URL('../src/assets/scene/slate.bin', import.meta.url);
  const { vertices, indices } = decodeMesh(Uint8Array.from(gunzipSync(readFileSync(file))).buffer);
  const view = new DataView(vertices.buffer, vertices.byteOffset, vertices.byteLength);
  const points = Array.from({ length: vertices.length / 16 }, (_, i) =>
    [0, 2, 4].map(j => view.getInt16(i * 16 + j, true)).join(','));
  const edges = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = points[indices[i + j]], b = points[indices[i + (j + 1) % 3]];
      assert.notEqual(a, b);
      const id = a < b ? a + '/' + b : b + '/' + a;
      const direction = a < b ? 1 : -1;
      if (edges.has(id)) {
        assert.equal(edges.get(id), -direction);
        edges.set(id, 0);
      } else edges.set(id, direction);
    }
  }
  assert.ok([...edges.values()].every(value => value === 0));
  assert.equal(new Set(points).size - edges.size + indices.length / 3, 2);
});

test('the evaluated mesh fits the frozen camera and rejects corrupt data', () => {
  const file = new URL('../src/assets/scene/slate.bin', import.meta.url);
  const data = Uint8Array.from(gunzipSync(readFileSync(file))).buffer;
  const mesh = decodeMesh(data);
  assert.equal(mesh.indices.length / 3, 42612);
  assert.equal(mesh.indices.reduce((max, index) => Math.max(max, index)), 28939);
  const sides = new Set();
  const positions = new DataView(mesh.vertices.buffer, mesh.vertices.byteOffset, mesh.vertices.byteLength);
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.byteLength; i += 16) {
    const world = [0, 2, 4].map(offset => positions.getInt16(i + offset, true) / 30000);
    // Every triangle lies in the convex bounding ball of its vertices.
    assert.ok(Math.hypot(...defaultLight) - Math.hypot(...world) > 2.5);
    if (!positions.getUint8(i + 9)) {
      world.forEach((value, axis) => {
        if (Math.abs(value) > 1 && world.every((v, j) => j === axis || Math.abs(v) < .8)) {
          sides.add(axis * 2 + Number(value > 0));
        }
      });
    }
    const [x, y] = scenePoint(world);
    bounds[0] = Math.min(bounds[0], x);
    bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x);
    bounds[3] = Math.max(bounds[3], y);
  }
  assert.equal(sides.size, 6);
  near((bounds[0] + bounds[2]) / 2, 796, 2);
  near((bounds[1] + bounds[3]) / 2, 458, 2);
  near(bounds[3] - bounds[1], 460, 2);
  assert.throws(() => decodeMesh(data.slice(0, -1)));
  mesh.indices[0] = 65535;
  assert.throws(() => decodeMesh(data));
});

test('opposite packets cross the full path and reset off the visible seam', () => {
  const [a, b] = heads(2);
  const [c, d] = heads(3);
  assert.ok(a < c && b > d);
  near(heads(0)[0], length - heads(period - 6.6)[1]);
  for (const t of [0, 4.2, 10.7, 12.4]) {
    heads(t).forEach((value, i) => near(value, heads(t + period)[i]));
  }
  assert.ok(heads(0)[0] < 0 && heads(10.7)[0] > length);
  assert.ok(heads(12.4)[0] > length && heads(5.8)[1] < 0);
});

test('reduced motion prevents loading, and pagehide cancels an in-flight load', async t => {
  const reduced = Object.assign(new EventTarget(), { matches: true });
  const canvas = new EventTarget();
  const page = Object.assign(new EventTarget(), { style: { removeProperty() {} }, querySelectorAll: () => [] });
  const stage = { querySelector: () => canvas, closest: () => page, dataset: {} };
  const button = new EventTarget();
  const window = new EventTarget();
  const requests = [];
  const mocks = {
    window, document: new EventTarget(), matchMedia: () => reduced,
    cancelAnimationFrame() {},
    fetch(url, { signal }) {
      requests.push(signal);
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  };
  for (const [name, value] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  startScene(stage, button, { low: false });
  assert.equal(requests.length, 0);
  reduced.matches = false;
  reduced.dispatchEvent(new Event('change'));
  assert.equal(requests.length, 3);
  window.dispatchEvent(new Event('pagehide'));
  assert.ok(requests.every(signal => signal.aborted));
  assert.equal(stage.dataset.state, 'fallback');
  assert.equal(button.hidden, true);
});

test('shader segments follow both Blender loops without a bridge between them', () => {
  let index = 0;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const { a, b } = segments[index++];
      assert.deepEqual(a.slice(0, 3), path[i - 1]);
      assert.deepEqual(b.slice(0, 3), path[i]);
      assert.equal(b[3] > a[3], index <= 4);
    }
  }
  assert.equal(index, segments.length);
  near(segments[3].b[3], length);
  near(period, 13.7);
  near(heads(10.7)[0], length + 100 * 760 / 1254);
});

test('reflections stay on all four rounded corners during a complete orbit', () => {
  const stage = { width: 1586, height: 992 };
  for (const [width, height, radius] of [[405, 216, 18], [74, 36, 12], [50, 32, 99]]) {
    const box = { width, height, left: 80, top: 62 };
    const w = width / 2, h = height / 2, r = Math.min(w, h, radius);
    let previous;
    for (let i = 0; i <= 4096; i++) {
      const angle = 2 * Math.PI * i / 4096;
      const x = box.left + w + width * Math.cos(angle);
      const y = box.top + h + height * Math.sin(angle);
      const p = reflection(x, y, stage, box, radius);
      const dx = Math.max(0, Math.abs(p.x - w) - w + r);
      const dy = Math.max(0, Math.abs(p.y - h) - h + r);
      near(Math.hypot(dx, dy), r);
      if (previous) assert.ok(Math.hypot(p.x - previous.x, p.y - previous.y) < 1);
      previous = p;
    }
  }
});

test('integrated hero uses real links and reserves the glint for glass', () => {
  const page = readFileSync(new URL('../src/components/HeroScene.astro', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles/home.css', import.meta.url), 'utf8');
  assert.match(page, /<ButtonLink href="\/roadmap\/" variant="primary" icon="cube"/);
  assert.match(page, /<ButtonLink href="\/blog\/" variant="secondary" icon="logo"/);
  assert.match(css, /\.btn-secondary::after \{ content: none;/);
  assert.match(css, /mask-composite: exclude/);
  assert.doesNotMatch(css, /text-stroke/);
});

test('fallback image is visible before hydration and the pause control starts hidden', () => {
  const page = readFileSync(new URL('../src/components/HeroScene.astro', import.meta.url), 'utf8');
  assert.match(page, /data-state="fallback"/);
  assert.match(page, /<img class="fallback" src=\{fallback\}/);
  const home = readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8');
  assert.match(home, /background="home"/);
  const entry = readFileSync(new URL('../src/scripts/scene/hero.mjs', import.meta.url), 'utf8');
  assert.match(entry, /querySelector\('\[data-hero-motion-toggle\]'\)/);
  const footer = readFileSync(new URL('../src/components/Footer.astro', import.meta.url), 'utf8');
  assert.match(footer, /data-hero-motion-toggle hidden/);
});

test('master bevels reflect the same default light at the measured upper rims', () => {
  const stage = { width: 1586, height: 992 };
  const [x, y] = lightPosition(defaultLight);
  const panel = { left: 1117, top: 599, width: 405, height: 286 };
  const nav = { left: 1056, top: 40, width: 79, height: 44 };
  const project = (...args) => bevelReflection(x * stage.width, y * stage.height, stage, ...args);
  const large = project(panel, 22, 24, 0, 0);
  const small = project(nav, 12, -54, 2, 4);
  near(large.x, 356, 4);
  near(large.y, 0);
  near(small.x, 69, 3);
  near(small.y, 2, 2);
  assert.ok(small.tangent > 0 && small.tangent < Math.PI / 2);
});

test('master glass uses the lit rim for both the core and its bloom', () => {
  const css = readFileSync(new URL('../src/styles/hero-master.css', import.meta.url), 'utf8');
  // A rotated straight streak can escape the corner even when its centre is correct.
  assert.doesNotMatch(css, /--glint-tangent/);
  assert.match(css, /::before\s*\{[^}]*background:\s*var\(--edge-light\)/);
  assert.match(css, /::after\s*\{[^}]*mask:\s*var\(--edge-light\)[^}]*filter:\s*blur\(/);
  assert.match(css, /::after\s*\{[^}]*background:\s*var\(--edge-light\)[^}]*background-clip:\s*border-area/);
});
