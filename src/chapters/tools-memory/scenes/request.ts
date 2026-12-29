import * as THREE from 'three';
import { boxes, clamp01, curve, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { block, card, film, materials } from '../parts';

// Two rooms with a wall between them. The model is on one side and can only pass paper
// through a slit. Everything that touches the world happens on the other side.
// The order and its number are invented.
const WALL_X = -0.75;
const LANE = 0.95; // height of the slip's centre above the floor
const CRADLE_X = 2.15;
const PARKED_X = -2.55;

export const posterProgress = 0.64;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: 0, radius: 8.5 });
  const { paper, casing, glaze, signal } = materials(ctx);
  const ink = colors.ground;

  // --- the model: a stack of layers, sealed in its own room ---
  const LAYERS = 9;
  const layers = boxes(LAYERS, casing, [1.7, 0.27, 1.7], 0.05);
  for (let i = 0; i < LAYERS; i++) place(layers, i, -5.05, 0.2 + i * 0.36, 0);
  const coreMaterial = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.4 });
  const core = block([1.42, LAYERS * 0.36 - 0.1, 1.42], coreMaterial, 0.05);
  core.position.set(-5.05, LAYERS * 0.18, 0);
  scene.add(layers, core);

  // --- the wall, with one narrow slit ---
  const SLIT = { height: 1.3, depth: 0.34 };
  const wallTop = 4.1;
  const wall = (h: number, d: number, y: number, z: number) => {
    const part = block([0.3, h, d], glaze, 0.03);
    part.position.set(WALL_X, y, z);
    scene.add(part);
  };
  const side = 1.75;
  wall(wallTop, side, wallTop / 2, SLIT.depth / 2 + side / 2);
  wall(wallTop, side, wallTop / 2, -SLIT.depth / 2 - side / 2);
  const over = LANE + SLIT.height / 2;
  wall(wallTop - over, SLIT.depth, (wallTop + over) / 2, 0);
  wall(LANE - SLIT.height / 2, SLIT.depth, (LANE - SLIT.height / 2) / 2, 0);

  // --- what the model has been told: two tool descriptions ---
  const descriptions = [
    card(2.75, 0.98, [{ text: 'get_order', y: 0.2, size: 0.46, weight: 750, color: ink }, { text: 'Look up an order', y: -0.22, size: 0.34, color: ink }], paper),
    card(2.75, 0.98, [{ text: 'issue_refund', y: 0.2, size: 0.46, weight: 750, color: ink }, { text: 'Send money back', y: -0.22, size: 0.34, color: ink }], paper),
  ];
  descriptions.forEach((d, i) => { d.position.set(-2.6, 3.4 - i * 1.12, 0); scene.add(d); });

  // --- the slip that asks, and the one that answers ---
  const slip = card(2.75, 0.86, [{ text: 'get_order("A-117")', size: 0.38, weight: 750, color: ink }], signal, 0.09);
  const result = card(2.75, 0.86, [{ text: 'A-117: boots', y: 0.17, size: 0.38, weight: 750, color: ink }, { text: 'Arrived 40 days ago', y: -0.18, size: 0.34, color: ink }], paper, 0.09);
  scene.add(slip, result);

  // --- your code: a cradle with rollers that takes the slip ---
  const bench = block([3.5, 0.42, 1.7], casing);
  bench.position.set(CRADLE_X, 0.21, 0);
  const rollers = [-1.55, 1.55].map((x) => {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.15, 10), glaze);
    roller.castShadow = true;
    roller.position.set(CRADLE_X + x, 1, -0.32);
    return roller;
  });
  scene.add(bench, ...rollers);

  // --- the order system: a cabinet, one drawer of which opens ---
  const COLS = 3, ROWS = 6, OPEN = 7;
  const CAB = { x: 5.55, w: 2.1, h: 3.9 };
  const cabinet = block([CAB.w, CAB.h, 1.5], casing);
  cabinet.position.set(CAB.x, CAB.h / 2, -0.3);
  const drawers = boxes(COLS * ROWS, new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.3 }), [0.6, 0.54, 1.1], 0.04);
  const handles = boxes(COLS * ROWS, paper, [0.24, 0.06, 0.06], 0.02);
  scene.add(cabinet, drawers, handles);
  const drawerAt = (i: number) => [CAB.x + ((i % COLS) - 1) * 0.66, 0.4 + Math.floor(i / COLS) * 0.62] as const;
  const [openX, openY] = drawerAt(OPEN);

  const wire = curve(new THREE.Vector3(CRADLE_X + 1.3, 1.2, 0.5), new THREE.Vector3(openX, openY, 0.5),
    new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, transparent: true }), new THREE.Vector3(0, 0.9, 0.7), 0.028);
  scene.add(wire);

  const names = ([['Model', -5.05, 3.75], ['Your code', CRADLE_X, 2.75], ['Order system', CAB.x, 4.35]] as const).map(([text, x, y]) => {
    const name = label(text, { size: 0.58, font: 'display', weight: 700 });
    name.position.set(x, y, 0.4);
    scene.add(name);
    return name;
  });

  const tint = new THREE.Color();

  return {
    update(frame) {
      const { progress: p, time } = frame;
      // Four steps: described, asked, run, returned.
      const out = range(p, 0.24, 0.31);
      const through = range(p, 0.41, 0.49);
      const wireOn = range(p, 0.5, 0.55);
      const open = range(p, 0.53, 0.57) * (1 - range(p, 0.72, 0.78));
      const lift = range(p, 0.555, 0.61);

      // Tool cards arrive on the model's side; the one it picks leans forward.
      descriptions.forEach((d, i) => {
        const t = range(p, 0.02 + i * 0.03, 0.1 + i * 0.03);
        d.position.z = (i === 0 ? range(p, 0.2, 0.26) * (1 - through) * 0.35 : 0);
        d.scale.setScalar(Math.max(0.001, t));
      });

      const slipX = lerp(lerp(-4.9, PARKED_X, out), CRADLE_X, through);
      slip.visible = out > 0;
      slip.position.set(slipX, LANE + lerp(0.1, 0.05, through), 0);
      slip.scale.x = Math.max(0.001, clamp01(out * 1.6));

      const turn = through * 7 + wireOn * 5;
      rollers.forEach((r) => { r.rotation.y = turn; });

      wire.draw(wireOn);
      wire.material.opacity = 1 - range(p, 0.72, 0.78);

      for (let i = 0; i < COLS * ROWS; i++) {
        const [x, y] = drawerAt(i);
        const z = i === OPEN ? open * 0.85 : 0;
        place(drawers, i, x, y, -0.05 + z, 1, i === OPEN ? tint.copy(glaze.color).lerp(accent, open) : glaze.color);
        place(handles, i, x, y, 0.53 + z);
      }

      // The record rises out of the drawer, crosses in front, and goes back through the same slit.
      result.visible = lift > 0;
      const shown = lerp(0.2, 1, lift);
      result.scale.setScalar(shown);
      const parkedY = LANE + 0.05;
      const fromX = lerp(openX, CAB.x - 0.35, lift);
      const fromY = lerp(openY, 2.75, lift);
      const line = range(p, 0.72, 0.79); // first drop into the lane, clear of the slip
      const laneX = 1.05;
      result.position.set(
        lerp(lerp(fromX, laneX, line), PARKED_X, range(p, 0.78, 0.9)),
        lerp(fromY, parkedY, line),
        lerp(1.35 * lift, 0, line),
      );
      // The request has been served: it steps aside, above the bench.
      const aside = range(p, 0.7, 0.76);
      slip.position.y += aside * 0.98;
      slip.position.z = -0.1 * aside;

      const thinking = Math.max(1 - range(p, 0, 0.1), range(p, 0.18, 0.24) * (1 - out), range(p, 0.88, 0.94));
      coreMaterial.emissiveIntensity = 0.25 + thinking * (0.6 + Math.sin(time * 2.4) * 0.15);
      names[1]!.material.opacity = range(p, 0.41, 0.46);
      names[2]!.material.opacity = range(p, 0.48, 0.53);

      film(camera, [
        { from: 0, at: 0, look: [-3.35, 1.95, 0], turn: -0.3, rise: 0.12, far: 13.2 },
        { from: 0.39, at: 0.47, look: [-0.8, 1.8, 0], turn: 0.42, rise: 0.17, far: 17 },
        { from: 0.48, at: 0.57, look: [3.6, 1.85, 0], turn: -0.2, rise: 0.15, far: 14.2 },
        { from: 0.73, at: 0.79, look: [0.5, 1.8, 0], turn: 0.14, rise: 0.2, far: 23 },
        { from: 0.8, at: 0.92, look: [-2.5, 1.9, 0], turn: 0.24, rise: 0.17, far: 15.5 },
      ], frame);
    },
  };
};

export default create;
