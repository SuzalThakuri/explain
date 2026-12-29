// Entry point. Loads three.js only when the page has a stage and motion is allowed.
const root = document.documentElement;
const stages = [...document.querySelectorAll<HTMLElement>('[data-stage]')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let engine: Promise<import('./engine').Engine> | undefined;

async function sync() {
  if (reduced.matches) {
    root.toggleAttribute('data-still', true);
    (await engine)?.stop();
    return;
  }
  try {
    engine ??= import('./engine').then((m) => m.createEngine(stages));
    const e = await engine;
    if (!reduced.matches) e.start();
  } catch (error) {
    console.warn('3D scenes are off, showing still images instead.', error);
    root.toggleAttribute('data-still', true);
  }
}

if (stages.length) {
  reduced.addEventListener('change', sync);
  sync();
}

export {};
