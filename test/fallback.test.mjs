import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

test('the frozen scene is lossless and its tone curves are applied only once', () => {
  const image = readFileSync(new URL('../src/assets/scene/fallback.webp', import.meta.url));
  assert.equal(image.toString('ascii', 12, 16), 'VP8L');
  assert.equal(createHash('sha256').update(image).digest('hex'),
    'c5f761d80f7665e83e89102b6d84881efb32169af52d02a741650b662f481bc8');
  const css = readFileSync(new URL('../tools/scene-preview/master.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.fallback\b/);
  assert.match(css, /\.master \.environment\s*\{ filter: url\(#landscape-tone\)/);
});
