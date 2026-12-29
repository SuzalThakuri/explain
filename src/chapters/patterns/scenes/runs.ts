import * as THREE from 'three';
import { boxes, clamp01, label, lerp, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// Twenty runs of the same job, each a thread with one bead per model call. First you see the
// route each run took, then every thread is pulled straight, so its length is its cost.
// Illustrative: the call counts are chosen to show the shape of the difference, not measured.

const RUNS = 20;
const HOP = 0.92; // one model call
const LIMIT = 8;
const LEFT = -3.95;
const LANE = [2.55, 0.1, -2.6];
const ROW = 0.082;
const PER_HOP = 7;

export const posterProgress = 0.65;

/** Small seeded generator: the same picture every time. */
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

interface Run { lane: number; row: number; calls: number; route: THREE.Vector3[]; stopped: boolean }

function makeRuns() {
  const rand = random(11);
  const runs: Run[] = [];
  const add = (lane: number, routes: THREE.Vector3[][]) => routes
    .sort((a, b) => a.length - b.length)
    .forEach((route, row) => runs.push({ lane, row, calls: route.length - 1, route, stopped: lane === 2 && route.length - 1 === LIMIT }));
  // Threads on one route lie side by side in a cable.
  const cable = (i: number, spread: number) => {
    const angle = i * 2.4, r = Math.sqrt((i + 0.5) / RUNS) * spread;
    return new THREE.Vector3(0, Math.cos(angle) * r, Math.sin(angle) * r);
  };
  const at = (lane: number, x: number, y: number, z: number, offset: THREE.Vector3) => new THREE.Vector3(LEFT + x, LANE[lane]! + y, z).add(offset);

  add(0, Array.from({ length: RUNS }, (_, i) => [0, HOP].map((x) => at(0, x, 0, 0, cable(i, 0.13)))));

  // Fixed paths: sort, then one of three known branches. One of them has a second step.
  const DOORS = [[[0.62, 0.35]], [[0, -0.45]], [[-0.62, 0.35], [-0.62, 0.35]]];
  add(1, Array.from({ length: RUNS }, (_, i) => {
    const o = cable(i, 0.13);
    const door = DOORS[i % 10 < 4 ? 0 : i % 10 < 7 ? 1 : 2]!;
    return [at(1, 0, 0, 0, o), at(1, HOP, 0, 0, o), ...door.map(([y, z], k) => at(1, HOP * (1.85 + k), y!, z!, o))];
  }));

  // The model picks each move, so every run wanders its own way and stops when it thinks it is done.
  const COUNTS = [2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 7, 7, 8, 8, 8];
  add(2, COUNTS.map((calls, i) => {
    const p = at(2, 0, 0, 0, cable(i, 0.13));
    const route = [p.clone()];
    let heading = (rand() - 0.5) * 1.6;
    for (let k = 0; k < calls; k++) {
      const depth = (rand() - 0.5) * 1.5;
      const step = new THREE.Vector3(Math.cos(heading), Math.sin(heading) * 0.8, depth).setLength(HOP);
      const y = p.y + step.y - LANE[2]!;
      if (Math.abs(y) > 0.85) step.y *= -1;
      if (Math.abs(p.z + step.z) > 1.4) step.z *= -1;
      p.add(step);
      route.push(p.clone());
      heading = (rand() - 0.5) * 3.6;
    }
    return route;
  }));
  return runs;
}

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: -4.1, radius: 9 });

  const runs = makeRuns();
  const curves = runs.map((r) => new THREE.CatmullRomCurve3(r.route, false, 'centripetal'));
  const segments = runs.reduce((n, r) => n + r.calls * PER_HOP, 0);
  const beadCount = runs.reduce((n, r) => n + r.calls, 0);

  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const threads = many(new THREE.CylinderGeometry(0.017, 0.017, 1, 6), new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.4, clearcoat: 0.5 }), segments);
  const beads = many(new THREE.SphereGeometry(0.048, 14, 10), new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.35, clearcoat: 0.5 }), beadCount);
  runs.reduce((n, r) => {
    for (let k = 1; k <= r.calls; k++) beads.setColorAt(n++, r.stopped && k === r.calls ? colors.text : accent);
    return n;
  }, 0);

  // --- where every run starts ---
  const blocks = boxes(3, new THREE.MeshPhysicalMaterial({ color: '#2F6B78', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }), [0.3, 1, 0.5], 0.05);
  const m = new THREE.Matrix4();
  LANE.forEach((y, i) => blocks.setMatrixAt(i, m.makeTranslation(LEFT - 0.15, y, 0)));
  scene.add(blocks);

  const limit = boxes(1, new THREE.MeshPhysicalMaterial({ color: colors.text, roughness: 0.4, transparent: true }), [0.05, 1.85, 0.5], 0.02);
  scene.add(limit);
  const text = (words: string, x: number, y: number, color = colors.text, size = 0.44) => {
    const sprite = label(words, { size, color });
    sprite.center.set(0, 0.5);
    sprite.position.set(x, y, 0.4);
    scene.add(sprite);
    return sprite;
  };
  const names = ['One call', 'Workflow: fixed routes', 'Agent: the model picks each move'].map((n, i) => text(n, LEFT - 0.3, LANE[i]! + 1.16));
  const nameSizes = names.map((n) => n.scale.clone());
  const costs = [text('1 every time', LEFT + HOP + 0.35, LANE[0]!, accent), text('2 or 3', LEFT + HOP * 3 + 0.35, LANE[1]!, accent)];
  const stop = text('Limit', LEFT + HOP * LIMIT + 0.02, LANE[2]! + 1.16, colors.text, 0.4);
  stop.center.set(0.5, 0.5);

  const points = runs.map((r) => Array.from({ length: r.calls * PER_HOP + 1 }, () => new THREE.Vector3()));
  const straight = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const look = new THREE.Vector3();

  return {
    update({ progress: p, time, pointer }) {
      // Four steps: one call, fixed routes, an agent, then all of them pulled straight.
      const drawn = [range(p, -0.02, 0.09), range(p, 0.25, 0.37), range(p, 0.5, 0.65)];
      let segment = 0;
      let bead = 0;
      runs.forEach((run, i) => {
        const pull = range(p, 0.76 + run.row * 0.0015, 0.88 + run.row * 0.0015);
        const y = LANE[run.lane]! + ((RUNS - 1) / 2 - run.row) * ROW;
        // Every run goes at the same pace, so longer ones are still going when short ones have finished.
        const most = [1, 3, LIMIT][run.lane]!;
        const reach = drawn[run.lane]! * most;
        const line = points[i]!;
        line.forEach((v, k) => {
          const calls = Math.min(k / PER_HOP, reach, run.calls);
          curves[i]!.getPoint(calls / run.calls, v);
          if (run.lane === 2) v.y += Math.sin(time * 0.8 + i + calls) * 0.02 * calls * (1 - pull);
          v.lerp(straight.set(LEFT + calls * HOP, y, 0), pull);
        });
        for (let k = 0; k < run.calls * PER_HOP; k++) {
          along.subVectors(line[k + 1]!, line[k]!);
          const length = along.length();
          mid.addVectors(line[k]!, line[k + 1]!).multiplyScalar(0.5);
          if (length > 1e-5) turn.setFromUnitVectors(up, along.divideScalar(length));
          threads.setMatrixAt(segment++, m.compose(mid, turn, length > 1e-5 ? size.set(1, length, 1) : size.setScalar(0)));
        }
        for (let k = 1; k <= run.calls; k++) {
          const shown = clamp01((reach - k + 0.12) / 0.12) * (run.stopped && k === run.calls ? 1.3 : 1) * lerp(1.45, 1, pull);
          beads.setMatrixAt(bead++, m.compose(line[k * PER_HOP]!, turn.identity(), size.setScalar(shown)));
        }
      });
      threads.instanceMatrix.needsUpdate = beads.instanceMatrix.needsUpdate = true;

      const pulled = range(p, 0.76, 0.9);
      // Sockets are small while the runs share a cable, and tall once every run has its own row.
      const tall = lerp(0.62, 1.75, pulled);
      names.forEach((n, i) => { n.position.y = LANE[i]! + lerp([0.62, 1, 1.42][i]!, 1.16, pulled); n.material.opacity = range(p, [-0.05, 0.24, 0.49][i]!, [0, 0.29, 0.54][i]!); });
      LANE.forEach((y, i) => {
        const t = Math.max(0.0001, range(p, [-0.05, 0.23, 0.48][i]!, [0, 0.28, 0.53][i]!));
        blocks.setMatrixAt(i, m.makeScale(t, t * tall, t).setPosition(LEFT - 0.15, y, 0));
      });
      blocks.instanceMatrix.needsUpdate = true;
      const measured = range(p, 0.88, 0.93);
      costs.forEach((c) => { c.material.opacity = measured; });
      stop.material.opacity = measured;
      limit.visible = measured > 0;
      limit.setMatrixAt(0, m.makeScale(1, Math.max(0.0001, measured), 1).setPosition(LEFT + HOP * LIMIT + 0.12, LANE[2]!, 0));
      limit.instanceMatrix.needsUpdate = true;

      // Camera: close on one cable, back for the branches, round the side of the tangle, then square on to compare.
      const back = range(p, 0.2, 0.34);
      const down = range(p, 0.45, 0.59);
      const front = range(p, 0.74, 0.88);
      const move = (a: number, b: number, c: number, d: number) => lerp(lerp(lerp(a, b, back), c, down), d, front);
      const angle = move(0.5, 0.38, -0.3, 0) + pointer.x * 0.06;
      const rising = move(0.2, 0.2, 0.22, 0.03) - pointer.y * 0.03;
      const distance = move(6.6, 10.8, 12.6, 17.4);
      const small = move(0.62, 0.78, 0.8, 1); // the camera is closer in the early steps
      names.forEach((n, i) => n.scale.copy(nameSizes[i]!).multiplyScalar(small));
      look.set(move(LEFT + 0.6, -2.2, -1.15, -0.1), move(LANE[0]! + 0.12, 1.35, -1.5, 0.1), 0);
      camera.position.set(
        look.x + Math.sin(angle) * Math.cos(rising) * distance,
        look.y + Math.sin(rising) * distance,
        Math.cos(angle) * Math.cos(rising) * distance,
      );
      camera.lookAt(look);
    },
  };
};

export default create;
