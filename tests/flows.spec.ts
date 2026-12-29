import { expect, test, type Page } from '@playwright/test';
import * as graphs from '../src/flow/graphs';

const open = async (page: Page, id: string) => {
  await page.goto('/playground');
  await page.locator('.picker label', { has: page.locator(`[value=${id}]`) }).click();
  const flow = page.locator(`[data-workflow=${id}] flow-run`);
  await expect(flow).toBeVisible();
  const state = flow.locator('.state[data-on]');
  const button = (name: string) => flow.locator('.controls').getByRole('button', { name, exact: true });
  /** Presses Next until the run asks something or ends. */
  const advance = async () => {
    while (await button('Next').getAttribute('aria-disabled') === 'false') await button('Next').click();
  };
  const choose = (label: string) => state.getByRole('button', { name: label, exact: true }).click();
  return { flow, state, button, advance, choose, count: flow.locator('.count') };
};

/** One list of choices per route through a graph: the options at each question, in order. */
function routes(run: (typeof graphs.research)['run'], at = 0): string[][] {
  const { ask, next } = run[at]!;
  const find = (id: string) => run.findIndex((s) => s.id === id);
  if (ask) return ask.options.flatMap((o) => routes(run, find(o.next)).map((rest) => [o.label, ...rest]));
  if (next === 'end') return [[]];
  return routes(run, next ? find(next) : at + 1);
}

for (const [id, graph] of Object.entries(graphs)) {
  test(`${id} runs to the end on every route`, async ({ page }) => {
    const { flow, state, button, advance, choose, count } = await open(page, id);
    for (const route of routes(graph.run)) {
      await advance();
      for (const label of route) {
        await choose(label);
        await advance();
      }
      await expect(button('Replay'), `end of ${route}`).toBeVisible();
      await expect(state.locator('.ask')).toHaveCount(0);
      const last = await flow.locator('.node[data-live]').evaluateAll((all) => all.map((n) => (n as HTMLElement).dataset.node));
      expect(last).toHaveLength(1);
      expect(Object.keys(graph.edges).filter((e) => e.startsWith(`${last[0]}>`)), 'ends where nothing leads on').toEqual([]);
      await expect(flow.locator('.live')).toContainText(await state.locator('.reason').innerText());
      await button('Reset').click();
      await expect(count).toHaveText('Step 1');
    }
  });
}

test('approving sends, rejecting twice does not', async ({ page }) => {
  const { state, button, advance, choose } = await open(page, 'research');
  await advance();
  await expect(state).toContainText('Send this email?');
  await choose('Approve and send');
  await expect(state.locator('.out')).toContainText('Sent to 8 people');
  await button('Reset').click();
  await advance();
  await choose('Reject: mention step-free access');
  await advance();
  await choose('Reject again');
  await expect(state.locator('.out')).toContainText('Nothing sent');
});

test('Back undoes a choice and the other one can be taken', async ({ page }) => {
  const { flow, state, button, advance, choose, count } = await open(page, 'research');
  await advance();
  const asked = await count.innerText();
  await choose('Reject: mention step-free access');
  await expect(flow.locator('[data-node=draft]')).toContainText('round 2');
  await button('Back').click();
  await expect(count).toHaveText(asked);
  await expect(state).toContainText('Send this email?');
  await expect(flow.locator('[data-node=draft]')).not.toContainText('round 2');
  await expect(flow.locator('[data-edge="approval>draft"]')).not.toHaveAttribute('data-used');
  await choose('Approve and send');
  await expect(state.locator('.out')).toContainText('Sent to 8 people');
});

test('Play runs by itself, pauses, and Reset stops it mid-run', async ({ page }) => {
  await page.clock.install();
  const { flow, button, count } = await open(page, 'parallel');
  const skipReading = () => page.clock.fastForward(30_000);
  await button('Play').click();
  await expect(flow.locator('.moving')).toHaveCount(3); // payloads on their way
  await button('Reset').click();
  await expect(flow.locator('.moving')).toHaveCount(0);
  await expect(button('Play')).toBeVisible();
  await skipReading();
  await expect(count).toHaveText('Step 1');

  await button('Play').click();
  await expect(count).toHaveText('Step 2');
  await button('Pause').click();
  await skipReading();
  await expect(count).toHaveText('Step 2');
  await button('Play').click();
  await expect.poll(async () => { await skipReading(); return button('Replay').isVisible(); }, { timeout: 20_000 }).toBe(true);
  await expect(count).toHaveText(`Step ${graphs.parallel.run.length}`);
});

test('flow controls work by keyboard', async ({ page }) => {
  const { state, button, count } = await open(page, 'chaining');
  await button('Next').focus();
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('Step 2');
  await state.getByRole('button', { name: 'One with a gap' }).press('Enter');
  await expect(count).toHaveText('Step 3');
  await expect(button('Next')).toBeFocused();
});
