import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxes, clamp01, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// One stack per model turn: everything the model is sent on that turn. Each turn copies the
// whole stack before it and adds a request and a result, so turn n holds 2n - 1 messages and
// n turns read n * n in total. Messages are drawn the same size, which real ones are not.
const TURNS = 12;
const LIMIT = 6;
const GAP = 0.66;
const SLAB = 0.215;
const FLOOR = -2.6;
const CEILING = FLOOR + SLAB * (TURNS * 2 - 1) + 0.12;
const count = (turn: number) => turn * 2 - 1;

export const posterProgress = 0.72;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7.5 });
  const gloss = (color: THREE.ColorRepresentation) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 });

  const slabs = boxes(TURNS * TURNS, gloss('#FFFFFF'), [0.54, SLAB - 0.035, 1.5], 0.04);
  scene.add(slabs);
  const stacks = Array.from({ length: TURNS }, (_, i) => {
    const total = label(String(count(i + 1)), { size: 0.4, weight: 700 });
    total.material.depthTest = false; // reads over the taller stack behind it
    scene.add(total);
    return { x: (i - (TURNS - 1) / 2) * GAP, total };
  });

  // --- the ceiling: how much the model can be sent at once ---
  const width = TURNS * GAP + 0.5;
  const glass = new THREE.Mesh(new RoundedBoxGeometry(width, 0.07, 2.1, 2, 0.03), new THREE.MeshPhysicalMaterial({ color: colors.text, transparent: true, opacity: 0.22, roughness: 0.15, depthWrite: false }));
  glass.position.y = CEILING;
  const full = label('Context window limit', { size: 0.44 });
  full.center.set(0, 0.5);
  full.position.set(-width / 2, CEILING + 0.36, 1);
  scene.add(glass, full);

  // --- the stop: a gate that ordinary code drops after a fixed number of turns ---
  const gate = new THREE.Mesh(new RoundedBoxGeometry(0.16, 4.3, 2.5, 3, 0.06), gloss(colors.text));
  gate.castShadow = gate.receiveShadow = true;
  const gateX = (stacks[LIMIT - 1]!.x + stacks[LIMIT]!.x) / 2;
  const gateName = label('Limit: 6 turns', { size: 0.5, weight: 700 });
  gateName.center.set(0, 0.5);
  scene.add(gate, gateName);
  const sums = ([['16 messages read in 4 turns', 0.27], ['144 messages read in 12 turns', 0.5], ['36 messages read in 6 turns', 0.5]] as const).map(([text, size]) => {
    const sum = label(text, { size, weight: 650 });
    sum.material.depthTest = false; // it hangs below the front edge of the floor
    sum.position.set(0, FLOOR - 0.45, 1.6);
    scene.add(sum);
    return sum;
  });
  const closeX = (stacks[0]!.x + stacks[3]!.x) / 2;
  sums[0]!.position.set(closeX, FLOOR - 0.12, 1.5);

  const cream = new THREE.Color('#DCE6E1');
  const old = new THREE.Color('#2F6B78');
  const tone = new THREE.Color();
  const look = new THREE.Vector3();

  return {
    update({ progress: p, pointer }) {
      // Four steps, a quarter each: laps add up, all of it is re-read, no stop, a limit.
      const gated = range(p, 0.79, 0.86);
      const start = (turn: number) => turn === 1 ? 0.01 : turn <= 4 ? 0.03 + (turn - 2) * 0.026 : 0.515 + (turn - 5) * 0.011;
      const reread = range(p, 0.27, 0.34);
      let i = 0;
      stacks.forEach(({ x, total }, s) => {
        const turn = s + 1;
        const t = clamp01((p - start(turn)) / (turn <= 4 ? 0.03 : 0.022));
        const copied = range(t, 0, 0.6);
        const sink = turn > LIMIT ? range(p, 0.79 + (TURNS - turn) * 0.006, 0.84 + (TURNS - turn) * 0.006) : 0;
        const height = count(turn);
        // In step two a bright band climbs every stack: the model reading it from the bottom again.
        const wave = range(p, 0.29 + s * 0.032, 0.32 + s * 0.032) * (height + 3) - 1.5;
        for (let j = 0; j < height; j++, i++) {
          const fresh = turn === 1 || j >= height - 2;
          const grown = fresh ? range(t, turn === 1 ? 0 : 0.5 + (j % 2 ? 0 : 0.2), turn === 1 ? 1 : 0.8 + (j % 2 ? 0 : 0.2)) : copied;
          const failed = j > 6; // from the fifth turn on, the same call and the same error
          tone.copy(j === 0 ? cream : j % 2 ? accent : failed ? colors.genai : cream);
          // What was already there is dimmed once we start counting it as read again.
          const band = p > 0.27 && p < 0.47 && turn <= 4 ? Math.max(0, 1 - Math.abs(j - wave) / 1.4) : 0;
          if (!fresh) tone.lerp(old, reread * 0.72 * (1 - band));
          const px = fresh ? x : lerp(x - GAP, x, copied);
          const visible = grown * (1 - range(sink, 0.75, 1));
          place(slabs, i, px, FLOOR + SLAB * (j + 0.5) + (fresh ? (1 - grown) * 0.6 : 0) - sink * 0.6, band * 0.16, visible > 0.001 ? visible : 0, tone);
        }
        total.position.set(x, FLOOR + SLAB * height + 0.2, -0.75);
        // Numbers would hit the glass near the top, so the last stack goes without.
        total.material.opacity = range(p, 0.27 + s * 0.02, 0.3 + s * 0.02) * range(t, 0.7, 1) * (1 - clamp01(sink * 3)) * (turn === TURNS ? 0 : 1);
        total.visible = total.material.opacity > 0;
      });

      const lid = range(p, 0.49, 0.55);
      glass.visible = lid > 0;
      glass.material.opacity = 0.22 * lid;
      full.material.opacity = lid * (1 - gated * 0.4);
      const drop = gated * gated;
      gate.visible = gated > 0;
      gate.position.set(gateX, lerp(4.6, FLOOR + 2.15, drop), 0);
      gate.scale.setScalar(Math.max(0.001, range(gated, 0, 0.3)));
      gateName.position.set(gateX + 0.3, FLOOR + 2.6, 1.2);
      gateName.material.opacity = range(p, 0.85, 0.88);
      sums[0]!.material.opacity = range(p, 0.32, 0.35) * (1 - range(p, 0.49, 0.52));
      sums[1]!.material.opacity = range(p, 0.595, 0.615) * (1 - range(p, 0.76, 0.79));
      sums[2]!.material.opacity = range(p, 0.86, 0.89);
      for (const sum of sums) sum.visible = sum.material.opacity > 0;

      // Camera: close on the first four stacks, then back until the whole staircase fits.
      const back = range(p, 0.48, 0.6);
      const angle = lerp(-0.42, -0.2, back) + pointer.x * 0.06;
      const elevation = lerp(0.24, 0.13, back) - pointer.y * 0.03;
      const distance = lerp(9.6, 18.6, back);
      look.set(lerp(closeX, 0, back), lerp(FLOOR + 0.75, -0.05, back), 0);
      camera.position.set(look.x + Math.sin(angle) * Math.cos(elevation) * distance, look.y + Math.sin(elevation) * distance, Math.cos(angle) * Math.cos(elevation) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
