// Still pictures for the home page, one per step. Needs the dev server. Usage: node src/chapters/_home/posters.mjs
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
try {
  for (const [file, progress] of [['machine', 0.115], ['machine-2', 0.42], ['machine-3', 0.71], ['machine-4', 0.97]]) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: 'no-preference' });
    await page.routeWebSocket('**', () => {}); // no hot reload halfway through a picture
    await page.goto(`http://localhost:4321/?poster=${progress}`);
    await page.waitForFunction(() => window.__engine);
    const url = await page.evaluate(() => window.__engine.poster('_home/machine'));
    await writeFile(new URL(`../../../public/posters/_home--${file}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
    await page.close();
  }
} finally {
  await browser.close();
}
