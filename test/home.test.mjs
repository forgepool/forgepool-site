import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const home = read('../src/pages/index.astro');
const preview = read('../tools/scene-preview/pages/index.astro');

test('home selects the approved HTML and shared scene before scripts run', () => {
  assert.match(home, /pageClass="home-page master hero-type hero-shade" publicTheme/);
  for (const entry of [home, preview]) {
    assert.match(entry, /<HeroScene \/>/);
    assert.match(entry, /scripts\/scene\/hero\.mjs/);
  }
  assert.match(home, /mountHero\(\);/);
});

test('URL-driven controls are restricted to the preview', () => {
  for (const source of [home, read('../src/components/HeroScene.astro'), read('../src/scripts/scene/hero.mjs')]) {
    assert.doesNotMatch(source, /URLSearchParams|location\.search|scene-preview/);
  }
  for (const name of ['type', 'glass', 'time', 'light', 'quality']) {
    assert.ok(preview.includes(`params.get('${name}')`));
  }
});

test('other page entries and the common layout do not initialize the scene', () => {
  const pages = readdirSync(new URL('../src/pages/', import.meta.url), { recursive: true });
  const others = pages.filter(name => name.endsWith('.astro') && name !== 'index.astro');
  assert.ok(others.length >= 5);
  for (const file of ['../src/layouts/BaseLayout.astro', ...others.map(name => '../src/pages/' + name)]) {
    assert.doesNotMatch(read(file), /HeroScene|scripts\/scene|assets\/scene|mountHero/, file);
  }
});

test('the deployed scene stays within the frozen asset sizes', () => {
  const assets = {
    'fallback.webp': 566232,
    'environment.webp': 70516,
    'slate.bin': 526553,
    'slate.webp': 377546,
    'surface.png': 1419904,
  };
  for (const [file, limit] of Object.entries(assets)) {
    const bytes = statSync(new URL('../src/assets/scene/' + file, import.meta.url)).size;
    assert.ok(bytes > 0 && bytes <= limit, file);
  }
});
