import { expect, test } from '@playwright/test';
import { chapterPages, pages, startAt, watch } from './helpers';

const missing = '/no-such-page';

for (const { path, h1, title } of [...pages, { path: missing, h1: 'This part is missing', title: 'Page not found | Explain' }]) {
  test(`page is sound: ${path}`, async ({ page, request, viewport }) => {
    const problems = watch(page, path === missing ? missing : undefined);
    await startAt(page, 'deep'); // the most content, so the most that can overflow or break
    const response = await page.goto(path, { waitUntil: 'networkidle' });
    expect(response!.status()).toBe(path === missing ? 404 : 200);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(h1);

    for (const level of ['deep', 'builder', 'beginner']) {
      await page.evaluate((l) => { document.documentElement.dataset.level = l; }, level);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `page width at ${level}`).toBeLessThanOrEqual(viewport!.width);
    }

    const links = await page.locator('a[href]').evaluateAll((all) =>
      [...new Set((all as HTMLAnchorElement[]).filter((a) => a.origin === location.origin).map((a) => a.pathname + a.hash))]);
    expect(links.length).toBeGreaterThan(8);
    const broken: string[] = [];
    const bodies = new Map<string, Promise<string>>();
    const body = (url: string) => {
      if (!bodies.has(url)) bodies.set(url, request.get(url).then(async (r) => (r.ok() || url === missing ? r.text() : '')));
      return bodies.get(url)!;
    };
    for (const link of links) {
      const [to = '', id] = link.split('#');
      const html = await body(to);
      // The playground opens a workflow by its name rather than an id.
      if (!html || (id && !html.includes(`id="${id}"`) && !html.includes(`data-workflow="${id}"`))) broken.push(link);
    }
    expect(broken, 'broken links').toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('next and previous links run from chapter 1 to 8 and back', async ({ page }) => {
  await page.goto(chapterPages[0]!.path);
  await expect(page.locator('.onward [rel=prev]')).toHaveCount(0);
  const heading = page.getByRole('heading', { level: 1 });
  for (const { h1 } of chapterPages.slice(1)) {
    await page.locator('.onward [rel=next]').click();
    await expect(heading).toHaveText(h1);
  }
  await expect(page.locator('.onward [rel=next]')).toHaveCount(0);
  for (const { h1 } of chapterPages.slice(0, -1).reverse()) {
    await page.locator('.onward [rel=prev]').click();
    await expect(heading).toHaveText(h1);
  }
});

test('chapter menu opens, lists every chapter and goes there', async ({ page, isMobile }) => {
  await page.goto('/learn/attention');
  const menu = page.locator('#chapters');
  const button = page.getByRole('button', { name: 'Chapters' });
  await expect(menu).toBeHidden();
  await (isMobile ? button.tap() : button.click());
  for (const { h1 } of chapterPages) await expect(menu.getByRole('link', { name: h1, exact: true })).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Attention and transformers' })).toHaveAttribute('aria-current', 'page');
  if (isMobile) await expect(menu.getByRole('link', { name: 'Workflow playground' })).toBeVisible();
  const last = menu.getByRole('link', { name: chapterPages[7]!.h1 });
  await (isMobile ? last.tap() : last.click());
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(chapterPages[7]!.h1);
});

test('chapter menu works by keyboard', async ({ page }) => {
  await page.goto('/learn/attention');
  const menu = page.locator('#chapters');
  const button = page.getByRole('button', { name: 'Chapters' });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(menu.getByRole('link').first()).toBeFocused();
  const visible = await menu.getByRole('link').filter({ visible: true }).count();
  for (let i = 0; i < visible; i++) await page.keyboard.press('Tab');
  await expect(menu).toBeHidden(); // tabbing past the end closes it

  await button.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(chapterPages[0]!.h1);
});

test("chapter 1's token picker works by keyboard", async ({ page }) => {
  await page.goto(chapterPages[0]!.path);
  const turn = page.locator('[data-turn]');
  const options = turn.locator('[data-options] button');
  const text = turn.locator('.text');
  const start = 'She poured the coffee into the';
  await expect(text).toHaveText(start);
  await options.first().focus();
  const first = await options.nth(1).locator('b').innerText();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(text).toHaveText(`${start} ${first}`);
  for (let left = 3; left > 0; left--) {
    await expect(turn.locator('[data-left]')).toContainText(`${left} more`);
    await expect(options.first()).toBeFocused();
    await page.keyboard.press('Space');
  }
  await expect(options).toHaveCount(0);
  await expect(turn.locator('[data-rest]')).not.toBeEmpty();
  await expect(turn.getByRole('button', { name: 'Start again' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(turn.getByRole('button', { name: 'Undo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(turn.locator('[data-left]')).toContainText('1 more');
  await expect(options.first()).toBeFocused();
  await turn.getByRole('button', { name: 'Start again' }).press('Enter');
  await expect(text).toHaveText(start);
});
