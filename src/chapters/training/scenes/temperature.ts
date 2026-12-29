import * as THREE from 'three';
import { boxes, clamp01, ease, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { film, finishes, onTop, solid, type Shot } from '../kit';

// 200 beads share out 100% of the chance, half a percent each. Turning the dial moves beads; it never adds any.
// GPT-2 small (2019), measured for "She poured the coffee into the". See docs/research/genai.md, chapters 1 and 4.
const WORDS = ['cup', 'mug', 'glass', 'bowl', 'coffee', 'pot', 'kettle', 'pan'];
const LOGITS = [-90.35, -91.53, -91.54, -91.68, -92.09, -92.2, -93.09, -93.12];
/** Measured shares at each temperature. Where the notes stop at four, the rest follow from the logits: p = p(cup) * e^(gap / T). */
const MEASURED = {
  1: [0.164, 0.051, 0.05, 0.044, 0.029, 0.026, 0.011, 0.01],
  1.5: [0.027, 0.013, 0.012, 0.011],
  0.5: [0.724, 0.069, 0.068, 0.051],
};
const BEADS = 200;
const REST = WORDS.length; // the bin for the other 50,249 tokens
const KEPT = 4; // at 0.5 the first four tokens are enough to reach 90%

const shares = (t: keyof typeof MEASURED) => {
  const top = LOGITS.map((z, i) => MEASURED[t][i] ?? MEASURED[t][0]! * Math.exp((z - LOGITS[0]!) / t));
  return [...top, t === 1 ? 0.616 : 1 - top.reduce((a, b) => a + b)];
};
const cold = shares(0.5);
const keptTotal = cold.slice(0, KEPT).reduce((a, b) => a + b);
const STATES = [shares(1), shares(1.5), cold, cold.map((v, i) => (i < KEPT ? v / keptTotal : 0))];

/** Whole beads that add up to exactly BEADS, by largest remainder. */
function counts(share: number[]) {
  const exact = share.map((s) => s * BEADS);
  const whole = exact.map(Math.floor);
  const order = exact.map((v, i) => [v - whole[i]!, i] as const).sort((a, b) => b[0] - a[0]);
  for (let i = 0, left = BEADS - whole.reduce((a, b) => a + b); i < left; i++) whole[order[i]![1]]!++;
  return whole;
}

const FLOOR = -3;
const TALL = 1.05;
const STAND = FLOOR + TALL;
const R = 0.128;
const BIN_Z = 0.75;

/** Everything that depends on how far apart the words stand, which is wider on phones. */
function layout(gap: number) {
  const binX = (i: number) => (i - (WORDS.length - 1) / 2) * gap;

  /** Where bead number `n` of a bin sits: stacked three by three on a stand, or alone on the tray. */
  function spot(bin: number, n: number): [number, number, number] {
    if (bin < REST) {
      const layer = Math.floor(n / 9), k = [4, 1, 7, 3, 5, 0, 8, 2, 6][n % 9]!;
      return [binX(bin) + (k % 3 - 1) * 0.255, STAND + R + layer * 0.25, BIN_Z + (Math.floor(k / 3) - 1) * 0.255];
    }
    const cell = (n * 77 + 13) % BEADS; // 77 shares no factor with 200, so every cell is used once
    const jitter = (s: number) => ((Math.sin(n * s) * 43758.5) % 1) * 0.07;
    return [((cell % 20) - 9.5) * 0.405 * gap + jitter(12.9), FLOOR + 0.12 + R, -0.72 - Math.floor(cell / 20) * 0.34 + jitter(78.2)];
  }

  // Follow each bead through the states, moving as few as possible, always off the top of a pile.
  const keys: [number, number, number][][] = [];
  {
    const piles: number[][] = Array.from({ length: REST + 1 }, () => []);
    let next = 0;
    for (const state of STATES) {
      const want = counts(state);
      const spare: number[] = [];
      piles.forEach((pile, i) => { while (pile.length > want[i]!) spare.push(pile.pop()!); });
      while (next < BEADS) spare.push(next++);
      piles.forEach((pile, i) => { while (pile.length < want[i]!) pile.push(spare.pop()!); });
      const at: [number, number, number][] = [];
      piles.forEach((pile, i) => pile.forEach((bead, n) => { at[bead] = spot(i, n); }));
      keys.push(at);
    }
  }
  /** The bead that gets drawn: the top one on "mug" in the last state. */
  const topOfMug = spot(1, counts(STATES[3]!)[1]! - 1);
  const DRAWN = keys[3]!.findIndex((k) => k.every((v, i) => v === topOfMug[i]));

  return { binX, keys, DRAWN };
}

export const posterProgress = 0.54;

const SHOTS: Shot[] = [
  [0, 0.5, 0.5, 17, 0, -1.4, -0.6],
  [0.12, 0.2, 0.46, 17, 0, -0.9, -0.4],
  [0.2, 0.2, 0.46, 17, 0, -0.9, -0.4],
  [0.29, 0.1, 0.62, 17, 0, -0.9, -0.6],
  [0.39, 0.1, 0.62, 17, 0, -0.9, -0.6],
  [0.49, 0.34, 0.34, 17.6, 0, -0.65, -0.4],
  [0.6, 0.3, 0.34, 17.6, 0, -0.65, -0.4],
  [0.68, 0.14, 0.32, 17, 0, -0.4, -0.2],
  [0.82, 0.12, 0.3, 17, 0, -0.4, -0.2],
  [0.95, -0.06, 0.32, 16.4, 0, -0.5, 0.2],
  [1, -0.06, 0.32, 16.4, 0, -0.5, 0.2],
];

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent, quality } = ctx;
  studio(ctx, { floor: FLOOR, radius: 6.5 });
  const { ceramic, lit, glaze, casing } = finishes(ctx);
  // On a phone the whole set is about 380px wide: spread the words to the edges and print everything larger.
  const small = quality === 'low';
  const gap = small ? 1.08 : 0.9;
  const { binX, keys, DRAWN } = layout(gap);
  const shots = small ? SHOTS.map(([at, angle, rise, , , y, z]): Shot => [at, angle * 0.3, Math.min(rise, 0.42), 17.2, at > 0.6 ? -0.3 : 0, y, z]) : SHOTS;
  const percent = (v: number) => `${(v * 100).toFixed(1)}%`;

  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(R, quality === 'high' ? 20 : 12, quality === 'high' ? 14 : 8), lit, BEADS);
  beads.frustumCulled = false;
  beads.castShadow = beads.receiveShadow = true;
  scene.add(beads);

  const stands = WORDS.map((word, i) => {
    const group = new THREE.Group();
    const block = boxes(1, i < KEPT ? glaze : casing, [gap - 0.06, TALL, 0.9], 0.05);
    place(block, 0, 0, 0, 0);
    const name = textPlane(word, { size: small ? 0.42 : 0.33, color: colors.text, weight: 650 });
    name.position.set(0, small ? 0.27 : 0.25, 0.455);
    group.add(block, name);
    group.position.set(binX(i), STAND - TALL / 2, BIN_Z);
    scene.add(group);
    return group;
  });
  const tray = boxes(1, casing, [gap * 8 + 0.4, 0.12, 3.75], 0.05);
  scene.add(tray);

  const figures = STATES.map((state) => state.map((v, i) => {
    if (v === 0) return null;
    if (i === REST) {
      const rest = label(`${percent(v)} on 50,249 others`, { size: small ? 0.57 : 0.38, color: colors.text });
      rest.center.set(1, 0.5);
      rest.position.set(1.85, FLOOR + 1.15, -4.1);
      scene.add(rest);
      return rest;
    }
    const figure = textPlane(percent(v), { size: small ? 0.41 : 0.29, color: i === 0 ? accent : colors.text });
    figure.position.set(0, small ? -0.16 : -0.13, 0.456);
    stands[i]!.add(figure);
    return figure;
  }));

  // --- the dial, on a post behind the tray ---
  const dial = new THREE.Group();
  dial.position.set(2.15, 1.35, -2.9);
  const angleOf = (t: number) => -(t - 1) * 1.9;
  const face = solid(new THREE.CylinderGeometry(1.15, 1.15, 0.22, 64).rotateX(Math.PI / 2), casing);
  const knob = new THREE.Group();
  const cap = solid(new THREE.CylinderGeometry(0.62, 0.7, 0.34, 48).rotateX(Math.PI / 2), ceramic);
  cap.position.z = 0.26;
  const pointer = solid(new THREE.BoxGeometry(0.1, 0.52, 0.06), lit);
  pointer.position.set(0, 0.34, 0.46);
  knob.add(cap, pointer);
  dial.add(face, knob);
  for (let t = 0.25; t < 1.8; t += 0.25) {
    const a = angleOf(t);
    const major = t % 0.5 === 0;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.035, major ? 0.2 : 0.1), new THREE.MeshBasicMaterial({ color: major ? colors.text : colors.muted }));
    tick.position.set(-Math.sin(a) * 0.96, Math.cos(a) * 0.96, 0.12);
    tick.rotation.z = a;
    dial.add(tick);
    if (!major) continue;
    const text = label(t.toFixed(1), { size: small ? 0.5 : 0.36, color: colors.text });
    text.position.set(-Math.sin(a) * 1.5, Math.cos(a) * 1.42, 0);
    dial.add(text);
  }
  const title = label('temperature', { size: small ? 0.5 : 0.38, color: colors.text });
  title.position.set(0, -1.42, 0);
  const post = solid(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 16), casing);
  post.position.set(0, -2.95, -0.12);
  dial.add(title, post);
  scene.add(dial);

  // --- the bracket that gathers the first 90% ---
  const bracket = solid(new THREE.BoxGeometry(1, 0.07, 0.07), lit);
  const gathered = onTop(label(`${percent(keptTotal)} together: past the 90% line`, { size: small ? 0.45 : 0.36, color: accent }), colors.ground);
  gathered.center.set(0, 0.5);
  scene.add(bracket, gathered);

  // --- the prompt, with a gap at the end ---
  const prompt = textPlane('She poured the coffee into the', { size: 0.44, color: colors.ground, weight: 620 });
  const answer = textPlane('mug', { size: 0.44, color: colors.ground, weight: 700 });
  const long = prompt.geometry.parameters.width, short = answer.geometry.parameters.width;
  const width = long + short + 0.75;
  const plank = boxes(1, ceramic, [width, 0.6, 0.4], 0.07);
  place(plank, 0, 0, FLOOR + 0.3, 2.75);
  const hole = boxes(1, lit, [short + 0.24, 0.48, 0.4], 0.05);
  const holeX = width / 2 - short / 2 - 0.2;
  prompt.position.set(-width / 2 + long / 2 + 0.2, FLOOR + 0.3, 2.955);
  answer.position.set(holeX, FLOOR + 0.3, 2.985);
  const gapMark = new THREE.Mesh(new THREE.PlaneGeometry(short, 0.035), new THREE.MeshBasicMaterial({ color: colors.ground }));
  gapMark.position.set(holeX, FLOOR + 0.17, 2.956);
  scene.add(plank, hole, prompt, answer, gapMark);

  const white = new THREE.Color('#ffffff');

  return {
    update(frame) {
      const p = frame.progress;
      // Five steps: the forecast, dial up, dial down, cut the tail, draw one bead.
      const moves = [clamp01((p - 0.2) / 0.08), clamp01((p - 0.4) / 0.085), clamp01((p - 0.635) / 0.05)];
      const at = moves[2]! > 0 ? 2 : moves[1]! > 0 ? 1 : 0;
      const t = moves[at]!;
      const state = at + (t > 0.55 ? 1 : 0);
      const settled = Math.abs(t - 0.55) / 0.45;

      const lift = range(p, 0.86, 0.91), fall = range(p, 0.91, 0.95);
      for (let i = 0; i < BEADS; i++) {
        const a = keys[at]![i]!, b = keys[at + 1]![i]!;
        const own = ease(clamp01(t * 1.5 - ((i * 37) % BEADS) / BEADS * 0.5));
        const far = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const arc = far > 0.01 ? Math.sin(own * Math.PI) * (0.7 + far * 0.18) : 0;
        let x = lerp(a[0], b[0], own), y = lerp(a[1], b[1], own) + arc, z = lerp(a[2], b[2], own);
        let size = 1;
        if (i === DRAWN && lift > 0) {
          x = lerp(x, holeX, fall);
          y = lerp(lerp(y, 0.4, lift), FLOOR + 0.55, fall * fall);
          z = lerp(lerp(z, 1.3, lift), 2.75, fall);
          size = (1 + lift * 1.1) * (1 - range(p, 0.94, 0.955)) + 0.0001;
        }
        place(beads, i, x, y, z, size, white);
      }

      const sink = range(p, 0.675, 0.7);
      stands.forEach((stand, i) => { stand.position.y = STAND - TALL / 2 - (i < KEPT ? 0 : sink * (TALL + 0.1)); });
      place(tray, 0, 0, FLOOR + 0.06 - sink * 0.2, -2.25);

      const gather = range(p, 0.6, 0.63);
      figures.forEach((row, s) => row.forEach((sprite, i) => {
        if (!sprite) return;
        sprite.visible = s === state && settled > 0.02;
        sprite.material.opacity = i === REST ? settled * (1 - gather) : settled;
      }));

      const turn = lerp(lerp(1, 1.5, range(p, 0.2, 0.27)), 0.5, range(p, 0.4, 0.475));
      knob.rotation.z = angleOf(turn);

      const from = binX(0) - gap / 2 + 0.03, to = binX(KEPT - 1) + gap / 2 - 0.03;
      bracket.visible = gathered.visible = gather > 0 && p < 0.79;
      bracket.scale.x = Math.max(0.001, (to - from) * gather);
      bracket.position.set(from + (to - from) * gather / 2, FLOOR + 0.04, BIN_Z + 0.62);
      gathered.position.set(binX(1) - 0.3, STAND + 1.45, BIN_Z);
      gathered.material.opacity = range(p, 0.61, 0.635) * (1 - range(p, 0.76, 0.79));

      const landed = range(p, 0.94, 0.96);
      place(hole, 0, holeX, FLOOR + 0.3, 2.75 + lerp(-0.1, 0.02, landed));
      answer.visible = landed > 0.5;
      gapMark.visible = !answer.visible;

      film(camera, shots, frame);
    },
  };
};

export default create;
