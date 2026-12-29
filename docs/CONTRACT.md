# Build contract (read all of this before writing code)

An explanatory site on generative and agentic AI, beginner to advanced. Scroll takes a 3D scene apart while text steps past it. Runs locally, static Astro. No live LLM calls, accounts, CMS or deployment.

## Rules for every agent
- Edit ONLY the paths you own. Need a change elsewhere? Say so in your final report.
- Do not install dependencies, run git, or change package.json / astro.config.mjs / src/data/chapters.ts. The lead does.
- Keep code minimal: no speculative abstractions, no config nobody uses, no wrappers around one thing. Native platform first.
- A dev server is already running at http://localhost:4321. Use it; don't start or stop servers. To test a build use `npx astro build --outDir <your scratch dir>`.
- Look at your work: Playwright is installed (chromium). Take screenshots into your scratch dir and view them, at 1440x900 and 390x844. Fix what looks wrong.
- Don't spawn further agents.

## Design direction: "exploded view"
The site is a machine being taken apart. Spend boldness on the 3D scenes and display type; keep all else quiet.
- Tokens (CSS vars in src/styles/global.css): --ground #06222B (petrol), --surface #0D3440, --line #2A5560, --text #E9F1EC, --muted #9DB8B8, --genai #FFC247 (sodium yellow), --agentic #FF8FB1 (pink). --accent = the current track's colour, set by [data-track] on <html>.
- Type: "Anybody Variable" for display, using its width axis (font-stretch 50%-150%) as an active element: headings widen as they arrive. "Atkinson Hyperlegible Next Variable" for body, "Atkinson Hyperlegible Mono Variable" for real code only.
- Left aligned. Body measure under 70ch, 18px+ body.
- Avoid: all-caps eyebrow labels, middle-dot metadata, arrows after links, one coloured word in a heading, identical rounded cards, gradient washes, neon glow, glassmorphism, fade-slide-up on everything.
- Copy: plain verbs, sentence case, active voice, concrete. Explain a term the first time. No hype, no filler, no em-dash habit.

## Ownership and interfaces

### Shell builder: src/layouts, src/styles, src/pages/learn/[slug].astro, src/components (not flow)
- `[slug].astro` maps over `chapters`, lazily loads `/src/chapters/<slug>/index.mdx` with a NON-eager import.meta.glob (missing chapter = "being written" page, so one broken chapter never breaks others). Passes MDX components so chapters need no imports:
  - `<Stage scene="name">` with `<Step>` children: pinned-scene section. Markup only: `<section data-stage data-scene="slug/name">`, steps `<div data-step>`; includes a poster `<img>` from `/posters/<slug>--<name>.webp` shown only in still mode. Steps scroll over the scene, in a readable column at one side (bottom on phones).
  - `<Level is="beginner|builder|deep">`: additive layers. Beginner shows beginner only; Builder adds builder; Deep dive adds all. Content outside any Level always shows.
  - `<Cite id="..."/>` numbered link to a source; `<Sources ids={[...]}/>` list. Data: src/data/sources-genai.json and sources-agentic.json, `[{id,title,author,year,url}]`.
  - `<Aside title="...">` for notes and misconceptions. Also passes through `<Flow>`.
- Level switch in the header: accessible radio group; persists in localStorage `level`; sets `<html data-level>` before paint; dispatches `document` event `levelchange` after the change.
- Header, chapter nav, previous/next, reading progress, skip link, focus styles. index.astro belongs to the home builder later; leave a plain chapter list there.

### Engine builder: src/engine, scripts/posters.mjs, src/pages/lab.astro, src/chapters/_lab
- One fixed full-viewport `<canvas>` per page behind content, one WebGLRenderer. `src/engine/index.ts` auto-inits from `[data-stage]`, imports scenes via non-eager glob `/src/chapters/*/scenes/*.ts`, creates near the viewport, disposes when far, renders only the active stage, stops when none is visible or the tab is hidden. Canvas fades out between stages.
- Scroll: GSAP ScrollTrigger on native scroll. Refresh on `levelchange`. Caps DPR; lower quality on phones / coarse pointers.
- Still mode: prefers-reduced-motion or no WebGL sets `<html data-still>`; no canvas, posters show. Any scene that throws falls back to its poster without breaking the page.
- Types in src/engine/types.ts:
```ts
export interface SceneContext { scene: THREE.Scene; camera: THREE.PerspectiveCamera; quality: 'high' | 'low'; accent: THREE.Color; colors: Record<'ground'|'surface'|'line'|'text'|'muted'|'genai'|'agentic', THREE.Color>; aspect: () => number }
export interface Frame { progress: number; step: number; stepProgress: number; time: number; dt: number; pointer: { x: number; y: number } }
export interface SceneInstance { update(frame: Frame): void; dispose?(): void }
export type CreateScene = (ctx: SceneContext) => SceneInstance; // default export; optional named export posterProgress: number
```
- progress 0-1 across the stage; step = active step index; stepProgress 0-1 inside it. Scenes must be a pure function of the frame (scrolling back rewinds). Engine disposes geometries/materials/textures under ctx.scene.
- src/engine/helpers.ts: only what several scenes need: text label sprite, ease/range/lerp, instanced boxes/points, connecting curve. The engine must keep the subject clear of the text column (camera view offset; up on phones).
- posters.mjs: screenshots every scene at posterProgress to public/posters (webp or, if simpler, change the extension and say so).
- /lab: a finished sample scene (a sentence splitting into tokens that fly apart into a probability stack), 4 steps. This sets the quality bar for all chapters.

### Flow builder: src/flow, src/pages/playground.astro
- `src/flow/Flow.astro` takes `graph` (type in src/flow/types.ts: nodes with position/kind, edges, and `run`: ordered steps each lighting nodes/edges with a payload and a note). Play, pause, step, back, reset; keyboard operable; payload visibly travels along edges; current payload readable as text; aria-live note. Usable on phones and in still mode.
- Supports branches, parallel steps, loops and a human approval step where the visitor picks approve or reject.
- `src/flow/graphs.ts`: six graphs: chaining, routing, parallel, orchestrator, evaluator, and `research` (research assistant with approval before sending). Playground page lets visitors pick one and run it. Says plainly that runs are simulated.
- DOM/SVG, no 3D, no graph library.

### Chapter builders (later): src/chapters/<slug>/ only
index.mdx, scenes/*.ts, optional local components. Only claims supported by docs/research notes, with Cite.
