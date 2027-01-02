// Build the real application in a separate directory. Keep the root as the
// control and give both variants the same initial markup, even without JS.
import { build } from 'astro';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../', import.meta.url);
const outDir = './.astro/mobile-preview/';
await build({ root: fileURLToPath(root), outDir });

const output = new URL(outDir, root);
const html = await readFile(new URL('index.html', output), 'utf8');
if (!html.includes('<html ') || !html.includes('</head>') || !html.includes('id="home-heading"')) {
  throw new Error('Expected the complete ForgePool homepage');
}

await copyFile(new URL('mobile.css', import.meta.url), new URL('mobile.css', output));
for (const variant of ['a', 'b']) {
  const page = html
    .replace('<html ', `<html data-mobile="${variant}" `)
    .replace('</head>', '<link rel="stylesheet" href="/mobile.css"></head>');
  const folder = new URL(variant + '/', output);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('index.html', folder), page);
}
