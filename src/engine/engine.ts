import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp01 } from './helpers';
import { createEnvironment } from './environment';
import type { ColorName, Frame, SceneContext, SceneInstance, SceneModule } from './types';

gsap.registerPlugin(ScrollTrigger);

const modules = import.meta.glob<SceneModule>('/src/chapters/*/scenes/*.ts');
const COLORS: Record<ColorName, string> = {
  ground: '#06222B', surface: '#0D3440', line: '#2A5560', text: '#E9F1EC',
  muted: '#9DB8B8', genai: '#FFC247', agentic: '#FF8FB1',
};
const POSTER = { width: 1200, height: 900 };

interface Rect { x: number; y: number; w: number; h: number }
interface Loaded { ctx: SceneContext; instance: SceneInstance; poster: number }
interface Stage {
  el: HTMLElement;
  name: string;
  steps: HTMLElement[];
  /** Document y of each step's start, plus the stage's end. */
  marks: number[];
  top: number;
  bottom: number;
  frame: Rect;
  /** Active from one screen before the stage to one screen after it. */
  near?: ScrollTrigger;
  wanted: boolean;
  loading: boolean;
  loaded?: Loaded;
  /** Eased progress; undefined until the stage is first shown. */
  progress?: number;
  time: number;
}

export type Engine = ReturnType<typeof createEngine>;

export function createEngine(elements: HTMLElement[]) {
  const root = document.documentElement;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const quality: SceneContext['quality'] = coarse || innerWidth < 700 ? 'low' : 'high';

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100lvh;z-index:-1;pointer-events:none;visibility:hidden';

  // Throws when WebGL is unavailable; index.ts turns that into still mode.
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = quality === 'high';
  renderer.shadowMap.type = THREE.VSMShadowMap;
  document.body.prepend(canvas);

  let environment = createEnvironment(renderer);
  // Ordinary desktop screens get 1.5 too: bright edges on a dark ground step visibly at 1.
  let dpr = quality === 'high' ? Math.min(2, Math.max(1.5, devicePixelRatio)) : Math.min(1.5, devicePixelRatio);
  let width = 0;
  let height = 0;
  let running = false;
  let lost = false;
  let raf = 0;
  let last = 0;
  let active: Stage | undefined;
  let frozen: number | null = null;
  let slowFrames = 0;
  const target = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0 };

  const stages: Stage[] = elements.map((el) => ({
    el, name: el.dataset.scene ?? '', steps: [...el.querySelectorAll<HTMLElement>('[data-step]')],
    marks: [], top: 0, bottom: 0, frame: { x: 0, y: 0, w: 1, h: 1 }, wanted: false, loading: false, time: 0,
  }));

  // --- layout -------------------------------------------------------------

  function measure() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    for (const s of stages) {
      const box = s.el.getBoundingClientRect();
      s.top = box.top + scrollY;
      s.bottom = box.height ? box.bottom + scrollY : s.top;
      // Steps hidden by the reading level keep their index but take no scroll distance.
      const rects = s.steps.map((step) => step.getBoundingClientRect());
      const text = s.steps.find((step) => step.offsetHeight);
      // The last step ends just before the stage starts to leave, so its final state gets seen.
      const last = rects.findLast((r) => r.height)?.height ?? 0;
      s.marks = [s.bottom - Math.min(last, innerHeight) * 0.42];
      for (let i = rects.length - 1; i > 0; i--) s.marks.unshift(rects[i]!.height ? rects[i]!.top + scrollY : s.marks[0]!);
      s.marks.unshift(s.top);
      s.frame = freeArea((text?.firstElementChild ?? text)?.getBoundingClientRect());
      if (s.loaded) fit(s.loaded.ctx.camera, s.frame, width, height);
    }
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
    wake();
  }

  /** The part of the viewport the text column leaves free. */
  function freeArea(text?: DOMRect): Rect {
    const top = 64;
    if (!text) return { x: 0, y: 0, w: width, h: height };
    if (text.width > width * 0.6) return { x: 0, y: top, w: width, h: height * 0.52 - top };
    const gap = width * 0.02;
    const right = width - text.right;
    return right > text.left
      ? { x: text.right + gap, y: top, w: right - gap * 2, h: height - top }
      : { x: gap, y: top, w: text.left - gap * 2, h: height - top };
  }

  /** Aim the camera's own view at `area`; the rest of the canvas shows what lies beyond it. */
  function fit(camera: THREE.PerspectiveCamera, area: Rect, w: number, h: number) {
    const viewH = Math.min(area.h, area.w); // aspect never below 1
    const y = area.y + (area.h - viewH) / 2;
    camera.aspect = area.w / viewH;
    camera.setViewOffset(area.w, viewH, -area.x, -y, w, h);
  }

  // --- scenes -------------------------------------------------------------

  async function load(s: Stage) {
    if (s.loaded || s.loading || s.el.hasAttribute('data-still')) return;
    s.loading = true;
    const scene = new THREE.Scene();
    try {
      const [slug, name] = s.name.split('/');
      const load = modules[`/src/chapters/${slug}/scenes/${name}.ts`];
      if (!load) throw new Error('No scene file with this name');
      // Labels are drawn to textures, so the fonts have to be there first.
      const [module] = await Promise.all([
        load(),
        document.fonts.load('600 40px "Atkinson Hyperlegible Next Variable"'),
        document.fonts.load('700 40px "Anybody Variable"'),
      ]);
      scene.environment = environment.texture;
      const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
      const colors = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new THREE.Color(v)])) as SceneContext['colors'];
      const track = root.dataset.track === 'agentic' ? 'agentic' : 'genai';
      const ctx: SceneContext = { scene, camera, quality, colors, accent: colors[track].clone(), aspect: () => camera.aspect };
      const instance = module.default(ctx);
      fit(camera, s.frame, width, height);
      s.loaded = { ctx, instance, poster: module.posterProgress ?? 0.6 };
      await renderer.compileAsync(scene, camera);
    } catch (error) {
      if (!s.loaded) disposeTree(scene);
      fail(s, error);
    }
    s.loading = false;
    if (!s.wanted) unload(s);
    wake();
  }

  function unload(s: Stage) {
    // While shaders compile the scene has to stay alive; load() calls back here when it is done.
    if (s.loading || !s.loaded) return;
    const { ctx, instance } = s.loaded;
    s.loaded = undefined;
    s.progress = undefined;
    s.time = 0;
    try { instance.dispose?.(); } catch (error) { console.error(`Scene "${s.name}" failed to dispose`, error); }
    disposeTree(ctx.scene);
  }

  /** Show this stage's poster and leave the rest of the page alone. */
  function fail(s: Stage, error: unknown) {
    console.error(`Scene "${s.name}" stopped, showing its poster`, error);
    s.el.toggleAttribute('data-still', true);
    s.loading = false;
    unload(s);
    ScrollTrigger.refresh();
  }

  // --- frames -------------------------------------------------------------

  function render(s: Stage, progress: number, time: number, dt: number) {
    const { ctx, instance } = s.loaded!;
    const count = Math.max(1, s.steps.length);
    const step = Math.min(count - 1, Math.floor(progress * count + 1e-6));
    const frame: Frame = { progress, step, stepProgress: clamp01(progress * count - step), time, dt, pointer };
    instance.update(frame);
    ctx.camera.updateProjectionMatrix();
    renderer.render(ctx.scene, ctx.camera);
  }

  function scrollProgress(s: Stage) {
    const line = scrollY + innerHeight / 2;
    let i = s.marks.length - 2;
    while (i > 0 && line < s.marks[i]!) i--;
    const length = s.marks[i + 1]! - s.marks[i]!;
    return (i + (length ? clamp01((line - s.marks[i]!) / length) : 0)) / (s.marks.length - 1);
  }

  /** Decide what should exist and what should show at this scroll position. */
  function locate() {
    const top = scrollY;
    const bottom = top + innerHeight;
    const middle = top + innerHeight / 2;
    let next: Stage | undefined;
    for (const s of stages) {
      const visible = s.bottom > s.top;
      s.wanted = running && !lost && visible && !!s.near?.isActive;
      if (s.wanted) load(s); else unload(s);
      if (visible && s.top < bottom && s.bottom > top) {
        const distance = (x: Stage) => Math.max(x.top - middle, middle - x.bottom);
        if (!next || distance(s) < distance(next)) next = s;
      }
    }
    if (next !== active && active) active.progress = undefined; // snap, don't replay, on return
    active = next;
  }

  function tick(now: number) {
    raf = 0;
    locate();
    if (!active?.loaded || active.loading || !running || lost || document.hidden) {
      canvas.style.visibility = 'hidden';
      last = 0;
      return; // wake() starts the loop again
    }
    const s = active;
    const elapsed = last ? (now - last) / 1000 : 0;
    const dt = Math.min(elapsed, 0.05);
    last = now;
    if (elapsed) {
      api.frames++;
      api.frameMs += (elapsed * 1000 - api.frameMs) * (api.frames === 1 ? 1 : 0.05);
      adapt(elapsed);
    }

    const goal = scrollProgress(s);
    s.progress = s.progress === undefined || Math.abs(goal - s.progress) < 1e-4
      ? goal : s.progress + (goal - s.progress) * (1 - Math.exp(-dt * 9));
    s.time += dt;
    const follow = 1 - Math.exp(-dt * 5);
    pointer.x += (target.x - pointer.x) * follow;
    pointer.y += (target.y - pointer.y) * follow;

    try {
      render(s, s.progress, frozen ?? s.time, dt);
    } catch (error) {
      fail(s, error);
      wake();
      return;
    }

    // Fade in as the stage arrives, out as it leaves, and never paint over the prose around it.
    const from = s.top - scrollY;
    const to = s.bottom - scrollY;
    const h = innerHeight;
    canvas.style.visibility = 'visible';
    canvas.style.opacity = String(Math.min(clamp01((h * 0.75 - from) / (h * 0.5)), clamp01((to - h * 0.25) / (h * 0.5))));
    canvas.style.clipPath = `inset(${Math.max(0, from)}px 0 ${Math.max(0, height - to)}px 0)`;
    raf = requestAnimationFrame(tick);
  }

  /** Trade resolution for speed once, for good, if a machine can't keep up. */
  function adapt(elapsed: number) {
    if (frozen !== null || dpr <= 1) return;
    slowFrames = elapsed > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames < 45) return;
    slowFrames = 0;
    dpr = Math.max(1, dpr - 0.5);
    measure();
  }

  function wake() {
    if (running && !raf) raf = requestAnimationFrame(tick);
  }

  // --- lifecycle ----------------------------------------------------------

  const refresh = () => ScrollTrigger.refresh();
  const observer = new ResizeObserver(refresh); // fonts, images and opened notes move stages too

  document.addEventListener('levelchange', refresh);
  document.addEventListener('visibilitychange', wake);
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    target.x = (e.clientX / innerWidth) * 2 - 1;
    target.y = 1 - (e.clientY / innerHeight) * 2;
  }, { passive: true });
  for (const s of stages) {
    s.near = ScrollTrigger.create({
      trigger: s.el, start: 'top bottom+=100%', end: 'bottom top-=100%', onUpdate: wake, onToggle: wake,
    });
  }
  ScrollTrigger.addEventListener('refresh', measure);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allows a restore
    lost = true;
    root.toggleAttribute('data-still', true);
    refresh();
    locate();
    canvas.style.visibility = 'hidden';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    environment = createEnvironment(renderer);
    if (!running) return;
    root.toggleAttribute('data-still', false);
    refresh();
  });

  function start() {
    if (running) return;
    running = true;
    root.toggleAttribute('data-still', lost);
    observer.observe(document.body);
    observer.observe(canvas);
    refresh();
  }

  function stop() {
    running = false;
    observer.disconnect();
    locate();
    canvas.style.visibility = 'hidden';
    refresh();
  }

  /** Render one stage alone, at its poster moment, as a WebP data URL with soft edges. */
  async function poster(name: string) {
    const s = stages.find((x) => x.name === name);
    if (!s) throw new Error(`No stage "${name}" on this page`);
    const wasRunning = running;
    running = false; // keeps the loop from resizing or unloading underneath us
    s.wanted = true;
    await load(s);
    while (s.loading) await new Promise(requestAnimationFrame);
    if (!s.loaded) throw new Error(`Scene "${name}" did not load`);
    const { width: w, height: h } = POSTER;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    fit(s.loaded.ctx.camera, { x: 0, y: 0, w, h }, w, h);
    pointer.x = pointer.y = 0;
    renderer.setClearColor(COLORS.ground, 1);
    render(s, s.loaded.poster, 2, 0);
    renderer.setClearColor(0, 0);
    const image = document.createElement('canvas');
    image.width = w;
    image.height = h;
    const g = image.getContext('2d')!;
    g.drawImage(canvas, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    for (const [x, y] of [[w, 0], [0, h]] as const) {
      const edge = g.createLinearGradient(0, 0, x, y);
      for (const [at, alpha] of [[0, 0], [0.12, 1], [0.88, 1], [1, 0]] as const) edge.addColorStop(at, `rgba(0,0,0,${alpha})`);
      g.fillStyle = edge;
      g.fillRect(0, 0, w, h);
    }
    running = wasRunning;
    measure();
    return image.toDataURL('image/webp', 0.86);
  }

  const api = {
    get active() { return active?.loaded ? active.name : null; },
    get progress() { return active?.progress ?? null; },
    frames: 0,
    frameMs: 0,
    /** Fix `time` so two pictures of the same scroll position match; null lets it run. */
    freeze(time: number | null) { frozen = time; },
    memory: () => ({ ...renderer.info.memory }),
    gl: () => renderer.getContext(),
    poster,
  };
  (window as unknown as { __engine: typeof api }).__engine = api;

  return { start, stop };
}

function disposeTree(scene: THREE.Scene) {
  scene.traverse((object) => {
    const o = object as THREE.Mesh & THREE.InstancedMesh & THREE.SkinnedMesh & THREE.DirectionalLight;
    // Sprites share one geometry inside three.js, which must survive.
    if (!(object as THREE.Sprite).isSprite) o.geometry?.dispose();
    for (const material of [o.material, o.customDepthMaterial].flat()) {
      if (!material) continue;
      for (const value of Object.values(material)) if ((value as THREE.Texture | null)?.isTexture) (value as THREE.Texture).dispose();
      material.dispose();
    }
    if (o.isInstancedMesh || o.isLight) o.dispose();
    o.skeleton?.dispose();
  });
  if (scene.background instanceof THREE.Texture) scene.background.dispose();
  scene.clear();
}
