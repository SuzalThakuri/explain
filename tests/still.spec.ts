import { expect, test } from '@playwright/test';
import { chapterPages, startAt, watch } from './helpers';

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  for (const path of ['/', ...chapterPages.map((c) => c.path)]) {
    test(`pictures stand in for scenes: ${path}`, async ({ page }) => {
      const problems = watch(page);
      await startAt(page, 'deep');
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-still');
      const stages = page.locator('[data-stage]');
      expect(await stages.count()).toBeGreaterThan(0);
      for (const stage of await stages.all()) {
        const pictures = stage.locator('img').filter({ visible: true });
        await stage.scrollIntoViewIfNeeded();
        expect(await pictures.count()).toBeGreaterThan(0);
        for (const picture of await pictures.all()) {
          await picture.scrollIntoViewIfNeeded();
          await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth), { message: `${await picture.getAttribute('src')} loads` }).toBeGreaterThan(0);
        }
        for (const step of await stage.locator('[data-step] .plate').all()) await expect(step).toBeVisible();
      }
      const hidden = await page.locator('main :is(p, li, h2, h3, pre, table):not(flow-run *)').evaluateAll((all) =>
        all.filter((el) => !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((el) => el.textContent!.slice(0, 60)));
      expect(hidden, 'hidden text').toEqual([]);
      await expect(page.locator('canvas')).toHaveCount(0);

      for (const flow of await page.locator('flow-run').all()) {
        const next = flow.locator('[data-do=next]');
        const choice = flow.locator('.state[data-on] [data-choice]').first();
        await expect(async () => {
          if (await choice.isVisible()) await choice.click();
          else if (await next.getAttribute('aria-disabled') === 'false') await next.click();
          await expect(flow.locator('.moving')).toHaveCount(0);
          await expect(flow.locator('[data-do=play]')).toHaveText('Replay', { timeout: 1 });
        }).toPass({ intervals: [0], timeout: 15_000 });
      }
      expect(problems).toEqual([]);
    });
  }
});

test.describe('JavaScript off', () => {
  test.use({ javaScriptEnabled: false });

  test('all chapter text can be read', async ({ page }) => {
    for (const { path, h1 } of chapterPages) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1);
      const text = page.locator('main :is(p, li, h2, h3, pre, table):not(flow-run *)');
      expect(await text.count()).toBeGreaterThan(20);
      expect(await text.count(), `hidden text on ${path}`).toBe(await text.filter({ visible: true }).count());
      for (const stage of await page.locator('[data-stage] > .poster').all()) await expect(stage).toBeVisible();
    }
  });
});
