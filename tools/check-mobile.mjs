// Run against the local production preview with Playwright available.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'msedge' });
try {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await browser.newPage({ reducedMotion });
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('http://127.0.0.1:4321/');
      const toggle = page.locator('[data-menu-toggle]');
      const menu = page.locator('[data-primary-nav]');
      await toggle.focus();
      await page.keyboard.press('Enter');
      await menu.waitFor({ state: 'visible' });
      await menu.locator('.glass-light').waitFor({ state: 'attached' });
      const widths = await menu.evaluate(nav => [nav.scrollWidth, nav.clientWidth]);
      assert.equal(widths[0], widths[1], `Open menu at ${width}px: ${widths}`);
      await page.keyboard.press('Tab');
      assert.ok(await menu.evaluate(nav => nav.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.ok(await toggle.evaluate(el => el === document.activeElement));
      const rows = await page.locator('footer nav a').evaluateAll(links =>
        links.map(link => link.getBoundingClientRect().top));
      assert.equal(rows.length, 3);
      assert.equal(new Set(rows).size, 1);
      console.log(width, reducedMotion, widths);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
