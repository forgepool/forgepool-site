import { defineConfig } from 'astro/config';

export default defineConfig({
  srcDir: './tools/scene-preview',
  outDir: './.astro/scene-preview',
  server: { host: '127.0.0.1', port: 4322 },
});
