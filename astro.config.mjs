import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://forgepool.de',
  server: { host: '127.0.0.1' },
  // Emit local files for the strict Static Web Apps policy, including small scripts.
  build: { inlineStylesheets: 'never' },
  vite: { build: { assetsInlineLimit: 0 } },
  // Use article.css for code blocks instead of inline highlighter styles.
  markdown: { syntaxHighlight: false },
});
