// Entry point. Loads three.js only when the page has a stage and motion is allowed.
// Base.astro starts every page in still mode. The engine leaves it once it runs, so any failure here just keeps the posters.
const stages = [...document.querySelectorAll<HTMLElement>('[data-stage]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let engine: Promise<import('./engine').Engine> | undefined;

async function sync() {
  if (reduced.matches && !engine) return;
  try {
    engine ??= import('./engine').then((m) => m.createEngine(stages));
    const e = await engine;
    if (reduced.matches) e.stop(); else e.start();
  } catch (error) {
    console.warn('3D scenes are off, showing still images instead.', error);
  }
}

if (stages.length) {
  reduced.addEventListener('change', sync);
  sync();
}

export {};
