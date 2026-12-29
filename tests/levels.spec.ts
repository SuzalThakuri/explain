import { expect, test, type Page } from '@playwright/test';
import { chapterPages, startAt } from './helpers';

const levels = ['beginner', 'builder', 'deep'];
const names = ['Beginner', 'Builder', 'Deep dive'];
const pick = (page: Page, name: string) => page.locator('.level-switch label', { hasText: name }).click();
const radio = (page: Page, name: string) => page.getByRole('radio', { name });

for (const { path } of chapterPages) {
  test(`levels add layers: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(radio(page, 'Beginner')).toBeChecked(); // a first visit
    for (const [i, name] of names.entries()) {
      await pick(page, name);
      await expect(radio(page, name)).toBeChecked();
      const wrong = await page.locator('main [data-for]').evaluateAll((all, [levels, at]) => all.filter((el) => {
        let should = true;
        for (let e: Element | null = el; e; e = e.parentElement?.closest('[data-for]') ?? null)
          if (levels.indexOf((e as HTMLElement).dataset.for!) > at) should = false;
        return el.getClientRects().length > 0 !== should;
      }).map((el) => el.textContent!.trim().slice(0, 60)), [levels, i] as const);
      expect(wrong, `wrongly shown or hidden at ${name}`).toEqual([]);
      expect(await page.locator(`main [data-for=${levels[i]}]`).count() > 0 || i === 0, `${name} adds something`).toBe(true);
    }
  });
}

test('level is kept across pages and reload', async ({ page }) => {
  await page.goto('/learn/training');
  await pick(page, 'Builder');
  await page.reload();
  await expect(radio(page, 'Builder')).toBeChecked();
  await page.locator('.onward [rel=next]').click();
  await expect(page).toHaveURL(/agent-loop/);
  await expect(radio(page, 'Builder')).toBeChecked();
  await expect(page.locator('main [data-for=builder]').first()).toBeVisible();
  await expect(page.locator('main [data-for=deep]').first()).toBeHidden();
  // The home page's own choice drives the same setting.
  await page.goto('/');
  await expect(page.locator('.levels [value=builder]')).toBeChecked();
  await page.locator('.levels [value=deep]').check();
  await page.goto('/learn/training');
  await expect(radio(page, 'Deep dive')).toBeChecked();
});

test('level switch works by keyboard', async ({ page }) => {
  await page.goto('/learn/training');
  await page.getByRole('button', { name: 'Chapters' }).focus();
  await expect(async () => { // the playground link sits between them on wide screens
    await page.keyboard.press('Tab');
    await expect(radio(page, 'Beginner')).toBeFocused({ timeout: 100 });
  }).toPass({ timeout: 3000 });
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 'Builder')).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-level', 'builder');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('data-level', 'deep');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('html')).toHaveAttribute('data-level', 'builder');
});

test("changing level keeps the reader's place", async ({ page }) => {
  await startAt(page, 'beginner');
  await page.goto('/learn/training');
  await page.waitForFunction(() => (window as any).__engine);
  // A paragraph everyone sees, far enough down that layers open above it.
  const text = page.locator('main article > p').last();
  await text.evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - innerHeight * 0.35, behavior: 'instant' }));
  const settled = () => text.evaluate((el) => new Promise<number>((done) => {
    let last = NaN, same = 0;
    const look = () => {
      const top = el.getBoundingClientRect().top;
      same = top === last ? same + 1 : 0;
      last = top;
      if (same > 5) done(top); else requestAnimationFrame(look);
    };
    look();
  }));
  const was = await settled();
  const scrolled = await page.evaluate(() => scrollY);
  for (const name of ['Deep dive', 'Builder', 'Beginner']) {
    await pick(page, name);
    expect(Math.abs(await settled() - was), `moved on ${name}`).toBeLessThanOrEqual(3);
    if (name === 'Deep dive') expect(await page.evaluate(() => scrollY)).toBeGreaterThan(scrolled + 200); // the layers really opened above
  }
});
