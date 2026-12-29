import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { label, lerp, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// Five jobs, stacked three times on a deck. A job the tool already does moves below the
// deck, so the height left on top is what you make yourself. Our own count, for the
// three builds in this chapter only.
const JOBS = ['Step order', 'Web search', 'Approval', 'Saved pause', 'Sending'];
const TOOLS = [
  { name: 'n8n', gives: [2, 3, 4], missing: -1 },
  { name: 'Agent SDK', gives: [0, 1], missing: 3 },
  { name: 'LangGraph', gives: [3], missing: -1 },
];

const STEPS = 4;
const PITCH = 0.74;
const SIZE = [2.55, 0.68, 1.15] as const;
const GAP = 3.05;
const DECK = -0.55; // top of the deck
const LIP = 0.56;
const FLOOR = DECK - LIP - PITCH * 3 - 0.12;

export const posterProgress = 0.97;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 8 });

  const yours = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.12, roughness: 0.4, clearcoat: 0.4 });
  const casing = new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const block = new RoundedBoxGeometry(...SIZE, 3, 0.07);
  const ceramic = new THREE.Color('#C9D8D4');

  const deck = new THREE.Mesh(new RoundedBoxGeometry(GAP * 3 + 0.2, LIP, 1.7, 3, 0.05), casing);
  deck.position.y = DECK - LIP / 2;
  deck.castShadow = deck.receiveShadow = true;
  const sign = textPlane('On top: you make it.  Below: comes with the tool.', { size: 0.4, color: colors.text, weight: 620 });
  sign.position.set(0, DECK - LIP / 2, 0.853);
  scene.add(deck, sign);
  for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.16, PITCH * 3 + 0.12, 1.5, 2, 0.04), casing);
    leg.position.set(x * GAP, FLOOR + (PITCH * 3 + 0.12) / 2, 0);
    leg.castShadow = leg.receiveShadow = true;
    scene.add(leg);
  }

  const stacks = TOOLS.map(({ name, gives, missing }, t) => {
    const x = (t - 1) * GAP;
    const title = label(name, { size: 0.56, color: colors.text, font: 'display', weight: 700 });
    scene.add(title);
    const kept = JOBS.map((_, j) => j).filter((j) => !gives.includes(j) && j !== missing);
    const jobs = JOBS.map((job, j) => {
      const material = yours.clone();
      material.transparent = j === missing;
      const mesh = new THREE.Mesh(block, material);
      mesh.castShadow = mesh.receiveShadow = true;
      const print = textPlane(job, { size: 0.41, color: colors.ground, weight: 650 });
      print.position.z = SIZE[2] / 2 + 0.003;
      mesh.add(print);
      scene.add(mesh);
      // Rows count from the deck up, or from the floor up; the first job is the top one.
      const above = JOBS.length - 1 - j;
      const below = gives.includes(j) ? gives.length - 1 - gives.indexOf(j) : gives.length;
      return { mesh, material, print, above, left: kept.length - 1 - kept.indexOf(j), below, moves: gives.includes(j), missing: j === missing };
    });
    let empty: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial> | undefined;
    if (missing >= 0) {
      empty = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(SIZE[0], SIZE[1])), new THREE.LineBasicMaterial({ color: colors.muted, transparent: true }));
      const text = textPlane('No saved pause', { size: 0.34, color: colors.text });
      text.position.y = 0.06;
      empty.add(text);
      empty.position.set(x, FLOOR + PITCH * (gives.length + 0.5), SIZE[2] / 2);
      scene.add(empty);
    }
    return { x, title, jobs, kept: kept.length, empty };
  });

  const look = new THREE.Vector3();

  return {
    update({ progress: p, pointer }) {
      const at = (k: number, a: number, b: number) => range(p, (k + a) / STEPS, (k + b) / STEPS);

      stacks.forEach(({ x, title, jobs, kept, empty }, t) => {
        const step = t + 1;
        const close = at(step, 0.32, 0.46);
        title.position.set(x, DECK + PITCH * lerp(JOBS.length, kept, close) + 0.42, 0);
        let order = 0;
        for (const { mesh, material, print, above, left, below, moves, missing } of jobs) {
          const y = DECK + PITCH * (above + 0.5);
          if (!moves && !missing) {
            mesh.position.set(x, lerp(y, DECK + PITCH * (left + 0.5), close), 0);
            continue;
          }
          // Out in front of the stack, down past the deck, and in underneath.
          const start = order++ * 0.05;
          const out = at(step, start - 0.05, start + 0.09);
          const down = at(step, start + 0.05, start + 0.28);
          const back = at(step, start + 0.24, start + 0.36);
          mesh.position.set(x, lerp(y, FLOOR + PITCH * (below + 0.5), down), 1.75 * (out - back));
          material.color.copy(accent).lerp(ceramic, down);
          material.emissive.copy(accent).multiplyScalar(1 - down);
          if (missing) {
            material.opacity = print.material.opacity = 1 - down;
            mesh.visible = down < 1;
            mesh.castShadow = down < 0.5;
          }
        }
        if (empty) {
          const seen = at(step, 0.26, 0.42);
          empty.visible = seen > 0;
          empty.material.opacity = seen;
          (empty.children[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>).material.opacity = seen;
        }
      });

      // Camera: walk along the deck past each stack, then square on to compare the heights.
      const walk = at(1, -0.3, 0.2) * -1 + at(2, -0.3, 0.2) + at(3, -0.3, 0.2);
      const end = at(3, 0.3, 0.55);
      const side = walk * (1 - end);
      const near = at(1, -0.3, 0.2) * (1 - end);
      const angle = lerp(0.42, 0, at(1, -0.3, 0.2)) + side * 0.26 + end * 0.1 + pointer.x * 0.05;
      const rise = lerp(0.2, 0.12, near) - pointer.y * 0.03;
      const distance = lerp(20.5, 19.6, near);
      look.set(side * 0.5, lerp(0.15, -0.25, Math.max(near, end)), 0);
      camera.position.set(look.x + Math.sin(angle) * Math.cos(rise) * distance, look.y + Math.sin(rise) * distance, Math.cos(angle) * Math.cos(rise) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
