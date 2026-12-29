import { expect, test } from '@playwright/test';
import { chapterPages, startAt, watch } from './helpers';

for (const path of ['/', ...chapterPages.map((c) => c.path)]) {
  test(`every stage draws: ${path}`, async ({ page }) => {
    const problems = watch(page);
    await startAt(page, 'deep');
    await page.goto(path);
    const names = await page.locator('[data-stage]').evaluateAll((all) => all.map((s) => (s as HTMLElement).dataset.scene!));
    expect(names.length).toBeGreaterThan(0);

    for (const name of names) {
      const steps = page.locator(`[data-scene="${name}"] [data-step]`);
      const count = await steps.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        // Scroll like a reader, a little each frame, until the step is centred.
        await steps.nth(i).evaluate((el) => new Promise<void>((done) => {
          const go = () => {
            const box = el.getBoundingClientRect();
            const left = box.top + box.height / 2 - innerHeight / 2;
            const before = scrollY;
            scrollBy({ top: Math.max(-50, Math.min(50, left)), behavior: 'instant' });
            if (Math.abs(left) < 2 || scrollY === before) done(); else requestAnimationFrame(go);
          };
          go();
        }));
        await expect.poll(() => page.evaluate(() => (window as any).__engine?.active), { message: `${name} step ${i + 1} is on screen` }).toBe(name);
        // Queued after the engine's own frame, so the drawing is still in the buffer. Counts pixels something was drawn on.
        await expect.poll(() => page.evaluate(() => new Promise<number>((done) => requestAnimationFrame(() => {
          const small = new OffscreenCanvas(160, 160).getContext('2d')!;
          small.drawImage(document.querySelector('canvas')!, 0, 0, 160, 160);
          const colours = new Set<number>();
          const pixels = new Uint32Array(small.getImageData(0, 0, 160, 160).data.buffer);
          for (const p of pixels) if (p >>> 24) colours.add(p);
          done(colours.size);
        }))), { message: `${name} step ${i + 1} has a picture` }).toBeGreaterThan(50);
      }
    }
    expect(problems).toEqual([]);
  });
}
