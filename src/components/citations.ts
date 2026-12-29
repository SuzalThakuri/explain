export interface Source { id: string; title: string; author: string; year: number | string; url: string }

// Raw text, not parsed imports: a missing or half-written file must not break the page.
const files = Object.values(import.meta.glob<string>('/src/data/sources-*.json', { query: '?raw', import: 'default', eager: true }));
const chapters = import.meta.glob<string>('/src/chapters/*/index.mdx', { query: '?raw', import: 'default', eager: true });

const sources = files.flatMap((text): Source[] => {
  try { return JSON.parse(text); } catch { console.warn('[sources] skipped a file that is not valid JSON yet'); return []; }
});

export function findSource(id: string) {
  const source = sources.find((s) => s.id === id);
  if (!source) console.warn(`[sources] no source with id "${id}"`);
  return source;
}

/** Source ids in the order the chapter first cites them; position + 1 is the number shown. */
export const citedIds = (slug = '') =>
  [...new Set([...(chapters[`/src/chapters/${slug}/index.mdx`] ?? '').matchAll(/<Cite\s+id=["']([^"']+)["']/g)].map((m) => m[1]))];
