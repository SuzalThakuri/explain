// Renders every scene's still images to public/posters/<slug>--<name>.webp.
// Needs the dev or preview server. Usage: node scripts/posters.mjs [slug or slug/name] [--url http://localhost:4321]
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const at = args.indexOf('--url');
const base = at >= 0 ? args.splice(at, 2)[1] : 'http://localhost:4321';
const only = args[0];
const paths = { _lab: '/lab', _home: '/' };
// Extra moments, by progress, for a scene with a picture at every step.
const extra = { '_home/machine': { 2: 0.42, 3: 0.71, 4: 0.97 } };
const out = new URL('../public/posters/', import.meta.url);
const chapters = new URL('../src/chapters/', import.meta.url);

await mkdir(out, { recursive: true });
// CHROMIUM_PATH: use another Chromium than the one this Playwright version downloads.
const browser = await chromium.launch({ channel: 'chromium', executablePath: process.env.CHROMIUM_PATH, args: ['--use-angle=metal', '--enable-gpu'] });
let failed = false;
try {
  for (const slug of await readdir(chapters)) {
    const files = await readdir(new URL(`${slug}/scenes/`, chapters)).catch(() => []);
    const names = files.filter((f) => f.endsWith('.ts')).map((f) => `${slug}/${f.slice(0, -3)}`)
      .filter((n) => !only || n === only || slug === only);
    if (!names.length) continue;
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, reducedMotion: 'no-preference' });
    page.on('console', (m) => m.type() === 'error' && console.error(`  ${m.text()}`));
    await page.routeWebSocket('**', () => {}); // no hot reload halfway through a picture
    // Every stage has to be in the layout, whatever reading level it belongs to.
    await page.addInitScript(() => localStorage.setItem('level', 'deep'));
    await page.goto(base + (paths[slug] ?? `/learn/${slug}`));
    for (const name of names) {
      try {
        await page.waitForFunction(() => window.__engine);
        // Resolves once the scene is drawn. Rejects if it fails, is missing or draws nothing.
        for (const [suffix, progress] of [['', undefined], ...Object.entries(extra[name] ?? {}).map(([n, p]) => [`-${n}`, p])]) {
          const url = await page.evaluate(([n, p]) => window.__engine.poster(n, p), [name, progress]);
          const file = `${name.replace('/', '--')}${suffix}.webp`;
          const data = Buffer.from(url.split(',')[1], 'base64');
          await writeFile(new URL(file, out), data);
          console.log(`${file}  ${Math.round(data.length / 1024)} KB`);
        }
      } catch (error) {
        failed = true;
        console.error(`${name}: ${error.message.split('\n')[0]}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;
