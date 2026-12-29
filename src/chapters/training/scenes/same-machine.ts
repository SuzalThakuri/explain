import * as THREE from 'three';
import { boxes, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { film, finishes, onTop, solid, type Shot } from '../kit';

// Two identical drums answer two questions. Lift the lids: one holds a clear favourite, the other
// 365 dates with nothing between them. The same stylus lands in both. Pin heights are illustrative.
const PINS = 365;
const FLOOR = -3;
const DECK = FLOOR + 0.8;
const X = 2.15;
const RADIUS = 1.72;
const LID = 1.5;

/** Sunflower packing: evenly spaced pins on a disc. */
const pin = (i: number): [number, number] => {
  const r = Math.sqrt((i + 0.5) / PINS) * (RADIUS - 0.24), a = i * 2.39996;
  return [Math.cos(a) * r, Math.sin(a) * r];
};
const DRUMS = [
  { x: -X, question: 'Capital of France?', answer: 'Paris', verdict: 'true', pick: 23, search: [210, 96, 301, 23] },
  { x: X, question: 'Mara’s birthday?', answer: '14 March', verdict: 'false', pick: 147, search: [210, 96, 301, 147] },
];
const REAL = 132; // the pin for Mara's real date

export const posterProgress = 0.62;

const SHOTS: Shot[] = [
  [0, -0.34, 0.16, 17, 0, -1.2, 0],
  [0.125, 0, 0.2, 17, 0, -1.1, 0],
  [0.25, 0, 0.2, 17, 0, -1.1, 0],
  [0.37, 0.06, 0.52, 18.4, 0, -0.6, 0],
  [0.5, 0.06, 0.52, 18.4, 0, -0.6, 0],
  [0.58, 0.1, 0.52, 18.4, 0, -0.6, 0],
  [0.72, 0.1, 0.52, 18.4, 0, -0.6, 0],
  [0.86, 0, 0.17, 17, 0, -1.1, 0],
  [1, 0.05, 0.17, 17, 0, -1.1, 0],
];

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 6.5 });
  const { ceramic, lit, glaze, casing } = finishes(ctx);
  const dark = new THREE.MeshStandardMaterial({ color: '#0A2B35', roughness: 0.7 });

  const white = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const pins = boxes(PINS * 2, white, [0.092, 1, 0.092], 0.02);
  scene.add(pins);
  const quiet = new THREE.Color('#4E95A0');
  const real = new THREE.Color('#F4FAF6');
  const tint = new THREE.Color();
  const height = (drum: number, i: number) => drum === 0
    ? (i === DRUMS[0]!.pick ? 1.45 : 0.07 + 0.05 * Math.abs(Math.sin(i * 7.3)))
    : 0.36 + 0.04 * Math.sin(i * 5.1);

  const drums = DRUMS.map(({ x, question, answer, verdict }) => {
    const base = solid(new THREE.CylinderGeometry(RADIUS, RADIUS + 0.06, 0.8, 80), casing);
    base.position.set(x, FLOOR + 0.4, 0);
    const deck = solid(new THREE.CylinderGeometry(RADIUS - 0.1, RADIUS - 0.1, 0.02, 80), dark);
    deck.position.set(x, DECK + 0.005, 0);

    const lid = new THREE.Group();
    const wall = solid(new THREE.CylinderGeometry(RADIUS, RADIUS, LID, 80, 1, true), glaze);
    const roof = solid(new THREE.CylinderGeometry(RADIUS - 0.05, RADIUS, 0.1, 80), glaze);
    roof.position.y = LID / 2 + 0.05;
    const boss = solid(new THREE.CylinderGeometry(0.34, 0.4, 0.2, 40), ceramic);
    boss.position.y = LID / 2 + 0.2;
    const ask = label(question, { size: 0.5, color: colors.text, weight: 650 });
    ask.position.y = LID / 2 + 0.75;
    lid.add(wall, roof, boss, ask);

    // The stylus hangs from the lid and comes down on one pin.
    const rod = solid(new THREE.CylinderGeometry(0.035, 0.035, 1, 12).translate(0, 0.5, 0), ceramic);
    const nib = solid(new THREE.ConeGeometry(0.1, 0.26, 20).rotateX(Math.PI).translate(0, 0.13, 0), lit);

    const plate = new THREE.Group();
    const text = textPlane(answer, { size: 0.66, color: colors.ground, weight: 680 });
    const slab = boxes(1, ceramic, [2.75, 0.86, 0.2], 0.07);
    place(slab, 0, 0, 0, 0);
    text.position.z = 0.102;
    plate.add(slab, text);

    const tag = new THREE.Group();
    const stamp = onTop(label(`looked up: ${verdict}`, { size: 0.44, color: verdict === 'true' ? colors.text : accent, weight: 700 }), colors.ground);
    tag.add(stamp);
    scene.add(base, deck, lid, rod, nib, plate, tag);
    return { lid, ask, rod, nib, plate, stamp, tag };
  });

  const guess = onTop(label('guess', { size: 0.42, color: accent, weight: 700 }), colors.ground);
  const truth = onTop(label('real date', { size: 0.42, color: colors.text, weight: 700 }), colors.ground);
  const favourite = label('one clear favourite', { size: 0.38, color: colors.text });
  const flat = label('365 dates, no favourite', { size: 0.38, color: colors.text });
  scene.add(guess, truth, favourite, flat);
  favourite.position.set(-X, FLOOR + 0.35, RADIUS + 0.35);
  flat.position.set(X, FLOOR + 0.35, RADIUS + 0.35);

  return {
    update(frame) {
      const p = frame.progress;
      // Four steps: two answers, lids off, the stylus lands, lids on and someone checks.
      const out = range(p, 0.03, 0.11);
      const open = range(p, 0.26, 0.36) * (1 - range(p, 0.75, 0.84));
      const away = range(p, 0.26, 0.31) * (1 - range(p, 0.82, 0.87));
      const land = range(p, 0.555, 0.575);
      const chosen = land * (1 - range(p, 0.74, 0.76));

      drums.forEach(({ lid, ask, rod, nib, plate, stamp, tag }, d) => {
        const { x, pick, search } = DRUMS[d]!;
        lid.position.set(x, DECK + LID / 2 + open * 2.6, -open * 0.5);

        ask.position.y = LID / 2 + 0.75 + open * 0.3;

        // Slides over a few pins, then drops on one.
        const walk = range(p, 0.5, 0.555) * (search.length - 1);
        const k = Math.min(search.length - 2, Math.floor(walk));
        const [ax, az] = pin(search[k]!), [bx, bz] = pin(search[k + 1]!);
        const under = lid.position.y - LID / 2;
        const tipY = lerp(under + 0.45, DECK + height(d, pick) + 0.01, chosen);
        nib.position.set(x + lerp(ax, bx, walk - k), tipY, lerp(az, bz, walk - k));
        rod.position.copy(nib.position).setY(tipY + 0.22);
        rod.scale.y = Math.max(0.05, under + LID - tipY - 0.25);
        rod.visible = nib.visible = open > 0.3;

        // The answer comes out of the front of the drum, and steps aside while the lid is off.
        plate.position.set(x * 0.92, lerp(FLOOR + 0.46, FLOOR - 0.6, away), lerp(RADIUS - 0.4, RADIUS + 0.45, out));
        plate.visible = away < 0.99;
        const checked = range(p, 0.875, 0.92);
        tag.position.set(x * 0.92, lerp(FLOOR + 1.7, FLOOR + 1.22, checked), RADIUS + 0.5);
        stamp.material.opacity = checked;
        tag.visible = checked > 0;

        for (let i = 0; i < PINS; i++) {
          const [px, pz] = pin(i);
          const h = height(d, i);
          tint.copy(quiet);
          if (i === pick) tint.lerp(accent, d ? land : 1);
          if (d && i === REAL) tint.lerp(real, range(p, 0.59, 0.615));
          const tall = d && i === REAL ? h + 0.5 * range(p, 0.59, 0.615) : h;
          // Under a closed lid the tall pin has to fit.
          const fits = Math.min(tall, LID - 0.1 + open * 3);
          place(pins, d * PINS + i, x + px, DECK + fits / 2, pz, [1, fits, 1], tint);
        }
      });
      pins.visible = open > 0;

      const named = range(p, 0.33, 0.365) * (1 - range(p, 0.73, 0.76));
      favourite.material.opacity = flat.material.opacity = named;
      favourite.visible = flat.visible = named > 0;
      const [gx, gz] = pin(DRUMS[1]!.pick), [rx, rz] = pin(REAL);
      guess.position.set(X + gx + 0.72, DECK + 0.8, gz + 0.1);
      truth.position.set(X + rx, DECK + 1.3, rz + 0.1);
      guess.material.opacity = range(p, 0.565, 0.58) * (1 - range(p, 0.72, 0.75));
      truth.material.opacity = range(p, 0.6, 0.62) * (1 - range(p, 0.72, 0.75));
      guess.visible = truth.visible = guess.material.opacity > 0;

      film(camera, SHOTS, frame);
    },
  };
};

export default create;
