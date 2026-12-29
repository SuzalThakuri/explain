import type { Page } from '@playwright/test';
import { chapters } from '../src/data/chapters';

export const chapterPages = chapters.map((c) => ({ path: `/learn/${c.slug}`, h1: c.title, title: `${c.title} | Explain` }));
export const pages = [
  { path: '/', h1: 'Take AI apart', title: 'Explain' },
  ...chapterPages,
  { path: '/playground', h1: 'Workflow playground', title: 'Workflow playground | Explain' },
];

/** Collects everything that went wrong on a page. `expected404` is an address that should be missing. */
export function watch(page: Page, expected404?: string) {
  const problems: string[] = [];
  const expected = (url: string) => !!expected404 && new URL(url).pathname === expected404;
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !expected(m.location().url)) problems.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400 && !expected(r.url())) problems.push(`${r.status()}: ${r.url()}`); });
  return problems;
}

export const startAt = (page: Page, level: string) =>
  page.addInitScript((l) => { if (!localStorage.getItem('level')) localStorage.setItem('level', l); }, level);
