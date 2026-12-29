import * as THREE from 'three';
import { boxes, clamp01, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// "unbelievable" hangs from a rail as twelve soft letters. GPT-2's merge rules fuse neighbours
// one pair at a time, and each fused piece sinks a level, so depth is the order of merging.
const WORD = [' ', ...'unbelievable']; // index 0 is the space that arrives in the last step
/** Real merge order: first letter, first letter of the right half, last letter. */
const MERGES = [[11, 12, 12], [9, 10, 10], [1, 2, 2], [4, 5, 5], [6, 7, 7], [9, 11, 12], [3, 4, 5], [6, 8, 8]] as const;
const TIMES = [0.19, 0.235, 0.265, 0.295, 0.325, 0.42, 0.47, 0.515];
const TAKES = 0.075;
const FINAL = [[1, 2, 403], [3, 5, 6667], [6, 8, 11203], [9, 12, 540]] as const;
const WHOLE_ID = 24479;

const HEIGHT = 1.05;
const DEPTH = 0.7;
const ROUND = 0.24;
const PAD = 0.17;
const TIGHT = 0.004;
const GAP = 0.16;
const TOP = 2.75;
const LEVEL = 0.62;
const FLOOR = -4.1;
const WHOLE_Y = -0.4;

const CAP = 8; // rings in each rounded end
const RINGS = (CAP + 2) * 2;
const AROUND = 36;

export const posterProgress = 0.68;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 8 });

  const prints = WORD.map((letter, i) => {
    const print = textPlane(i ? letter : '\u2423', { size: 1, color: colors.ground, weight: 640 });
    scene.add(print);
    return print;
  });
  const widths = prints.map((print) => print.geometry.parameters.width);

  // Where each letter starts, and where it sits inside every piece it joins.
  const pegs: number[] = [];
  let edge = 0;
  for (let i = 1; i < WORD.length; i++) {
    pegs[i] = edge + PAD + widths[i]! / 2;
    edge += widths[i]! + PAD * 2 + GAP;
  }
  const half = (edge - GAP) / 2;
  for (let i = 1; i < WORD.length; i++) pegs[i]! -= half;
  pegs[0] = -half - 0.4;

  const packed = (first: number, last: number, centre: number) => {
    const out: number[] = [];
    let x = centre - widths.slice(first, last + 1).reduce((a, w) => a + w + TIGHT * 2, 0) / 2;
    for (let i = first; i <= last; i++) {
      out[i] = x + TIGHT + widths[i]! / 2;
      x += widths[i]! + TIGHT * 2;
    }
    return out;
  };
  const middle = (first: number, last: number) => (pegs[first]! + pegs[last]!) / 2;
  const joins = MERGES.map(([first, split, last], m) => {
    const child = (a: number, b: number) => {
      const made = MERGES.findIndex(([f, , l]) => f === a && l === b);
      return { x: middle(a, b), y: a === b ? TOP : TOP - (made + 1) * LEVEL };
    };
    const x = middle(first, last);
    return { first, split, last, x, y: TOP - (m + 1) * LEVEL, at: packed(first, last, x), halves: [child(first, split - 1), child(split, last)] };
  });
  const whole = packed(0, WORD.length - 1, 0);

  // --- one skin for every letter: a rounded bar whose touching ends fill in as they fuse ---
  const count = WORD.length * RINGS * AROUND;
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const colour = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const index: number[] = [];
  for (let i = 0; i < WORD.length; i++) for (let r = 0; r < RINGS - 1; r++) for (let a = 0; a < AROUND; a++) {
    const base = (i * RINGS + r) * AROUND;
    const b = (a + 1) % AROUND;
    index.push(base + a, base + b, base + AROUND + a, base + b, base + AROUND + b, base + AROUND + a);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', position).setAttribute('normal', normal).setAttribute('color', colour).setIndex(index);
  const body = new THREE.Mesh(skin, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  body.castShadow = body.receiveShadow = true;
  body.frustumCulled = false;
  scene.add(body);

  // Cross-section: directions around the bar, and the flat inner rectangle they grow from.
  const section = Array.from({ length: AROUND }, (_, a) => {
    const turn = ((a + 0.5) / AROUND) * Math.PI * 2;
    const y = Math.cos(turn), z = Math.sin(turn);
    return { y, z, cy: Math.sign(y) * (HEIGHT / 2 - ROUND), cz: Math.sign(z) * (DEPTH / 2 - ROUND) };
  });
  const ceramic = new THREE.Color('#DCE6E1');
  const mix = new THREE.Color();

  // --- rail, ghosts of the letters, and the strings that record each merge ---
  const steel = new THREE.MeshStandardMaterial({ color: '#7FA3A6', roughness: 0.45 });
  const strings = boxes(12 + MERGES.length * 4, steel, [1, 1, 1], 0.01);
  scene.add(strings);
  const rail = boxes(1, new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.6, clearcoat: 0.2 }), [half * 2 + 0.6, 0.22, 0.5], 0.08);
  place(rail, 0, 0, TOP + 1.05, -0.25);
  scene.add(rail);
  const ghosts = WORD.slice(1).map((letter, i) => {
    const ghost = textPlane(letter, { size: 0.5, color: colors.muted, weight: 600 });
    ghost.position.set(pegs[i + 1]!, TOP + 1.42, -0.1);
    scene.add(ghost);
    return ghost;
  });
  const ids = [...FINAL.map(([a, b, id]) => {
    const tag = label(String(id), { size: 0.62, color: accent, weight: 700 });
    tag.position.set(middle(a, b), TOP - (MERGES.findIndex(([f, , l]) => f === a && l === b) + 1) * LEVEL - 0.92, 0.2);
    return tag;
  }), label(String(WHOLE_ID), { size: 0.72, color: accent, weight: 700 })];
  ids[4]!.position.set(0, WHOLE_Y - 1.05, 0.2);
  scene.add(...ids);

  const look = new THREE.Vector3();
  const x: number[] = [], y: number[] = [], heat: number[] = [];

  return {
    update({ progress: p, time, pointer }) {
      const lift = range(p, 0.7, 0.8);
      const thin = 0.035 * (1 - lift);
      const one = range(p, 0.79, 0.88);
      const arrive = range(p, 0.72, 0.8);

      for (let i = 0; i < WORD.length; i++) { x[i] = pegs[i]!; y[i] = i ? TOP : WHOLE_Y; heat[i] = 0; }
      joins.forEach((join, m) => {
        const t = clamp01((p - TIMES[m]!) / TAKES);
        const down = range(t, 0, 0.55), across = range(t, 0.4, 1);
        for (let i = join.first; i <= join.last; i++) {
          x[i] = lerp(x[i]!, join.at[i]!, across);
          y[i] = lerp(y[i]!, join.y, down);
        }
        // Warmth marks the newest seam, then fades.
        heat[join.split] = range(t, 0.7, 0.95) * (1 - range(p, TIMES[m]! + TAKES + 0.02, TIMES[m]! + TAKES + 0.09));
        join.halves.forEach((side, s) => {
          const slot = 12 + m * 4 + s * 2;
          const depth = (side.y - lerp(side.y, join.y, down)) * (1 - lift);
          place(strings, slot, side.x, side.y - depth / 2, -0.42, depth && [thin, depth, thin]);
          const reach = lerp(side.x, join.x, across);
          const run = Math.abs(reach - side.x) * (1 - lift);
          place(strings, slot + 1, (side.x + reach) / 2, join.y, -0.42, run && [run, thin, thin]);
        });
      });
      for (let i = 1; i < WORD.length; i++) {
        place(strings, i - 1, pegs[i]!, lerp(TOP + 0.5, TOP + 1, lift), -0.42, lift < 1 ? [thin, 1 - lift, thin] : 0);
      }
      for (let i = 0; i < WORD.length; i++) {
        x[i] = lerp(x[i]!, whole[i]!, one) - (i ? 0 : (1 - arrive) * 1.2);
        y[i] = lerp(y[i]!, WHOLE_Y, lift);
        y[i]! += Math.sin(time * 0.8 + y[i]! * 2) * 0.02; // pieces at one height bob together
      }
      for (const j of [1, 3, 6, 9]) heat[j] = range(p, 0.84, 0.87) * (1 - range(p, 0.9, 0.97) * 0.75);

      // Space between the glyphs decides how far two ends have been squeezed together.
      const pad = (j: number) => {
        if (j < 1 || j >= WORD.length) return PAD;
        const level = Math.abs(y[j]! - y[j - 1]!) < 0.12;
        const space = (x[j]! - widths[j]! / 2 - (x[j - 1]! + widths[j - 1]! / 2)) / 2;
        return level ? Math.min(PAD, Math.max(TIGHT, space)) : PAD;
      };
      let v = 0;
      for (let i = 0; i < WORD.length; i++) {
        const size = i ? 1 : Math.max(0.0001, arrive);
        const pads = [pad(i), pad(i + 1)] as const;
        const width = widths[i]! + pads[0] + pads[1];
        const reach = Math.min(ROUND, width / 2);
        prints[i]!.position.set(x[i]!, y[i]!, DEPTH / 2 + 0.004);
        prints[i]!.visible = size > 0.5;
        for (let r = 0; r < RINGS; r++) {
          const right = r >= RINGS / 2;
          const k = right ? RINGS - 1 - r : r; // 0 is the centre of the end face
          const turn = (Math.max(0, k - 1) / CAP) * (Math.PI / 2);
          const side = right ? 1 : -1;
          const open = clamp01((pads[right ? 1 : 0] - TIGHT) / (PAD - TIGHT));
          const inset = ROUND * (1 - Math.sin(turn)) * open;
          const px = side * ((right ? widths[i]! / 2 + pads[1] : widths[i]! / 2 + pads[0]) - reach * (1 - Math.cos(turn)));
          const nx = side * Math.cos(turn) * open;
          const out = Math.sqrt(1 - nx * nx);
          mix.copy(i ? ceramic : accent).lerp(accent, (heat[right ? i + 1 : i] ?? 0) * (1 - turn / (Math.PI / 2) * 0.75));
          for (const { y: dy, z: dz, cy, cz } of section) {
            const s = k ? size : 0;
            position.setXYZ(v, x[i]! + px * size, y[i]! + (cy + dy * (ROUND - inset)) * s, (cz + dz * (ROUND - inset)) * s);
            normal.setXYZ(v, nx, dy * out, dz * out);
            colour.setXYZ(v, mix.r, mix.g, mix.b);
            v++;
          }
        }
      }
      position.needsUpdate = normal.needsUpdate = colour.needsUpdate = true;

      rail.position.y = lift * 5;
      rail.visible = lift < 1;
      ghosts.forEach((ghost, i) => { ghost.material.opacity = range(TOP - y[i + 1]!, 0.05, 0.5) * (1 - lift); });
      ids.forEach((tag, i) => {
        tag.material.opacity = i < 4 ? range(p, 0.565 + i * 0.008, 0.59 + i * 0.008) * (1 - range(p, 0.69, 0.72)) : range(p, 0.87, 0.9);
      });

      // Camera: along the row of letters, then back to see the whole mobile, then in on the single piece.
      const back = range(p, 0.08, 0.27);
      const near = range(p, 0.72, 0.88);
      const angle = lerp(lerp(-0.72, 0.2, back), -0.3, near) + range(p, 0.3, 0.62) * (1 - near) * -0.34 + pointer.x * 0.05;
      const rise = lerp(lerp(0.2, 0.03, back), 0.16, near) - pointer.y * 0.03;
      const distance = lerp(lerp(21, 25.5, back), 18, near);
      look.set(0, lerp(lerp(1.9, 0.35, back), -0.6, near), 0);
      camera.position.set(Math.sin(angle) * Math.cos(rise) * distance, look.y + Math.sin(rise) * distance, Math.cos(angle) * Math.cos(rise) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
