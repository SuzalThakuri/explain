import * as THREE from 'three';
import { boxes, curve, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// GPT-2 small token embeddings, squashed from 768 dimensions to 3 (first principal components,
// 38% of the variation kept). Positions are measured; nothing is nudged to look tidier.
// Last two values: which way the label hangs off its marker.
const WORDS = [
  ['cat', -0.203, 0.107, 0.425, 0, 1], ['dog', -0.321, 0.226, 0.373, 0, 1], ['kitten', -0.329, -0.013, 0.341, 0, -1], ['puppy', -0.370, 0.077, 0.307, -1, 0],
  ['car', 0.052, 0.395, -0.026, 0, 1], ['truck', 0.055, 0.346, -0.198, 0, -1], ['bus', 0.123, 0.381, -0.303, 1, 0], ['bicycle', 0.029, 0.356, -0.118, -1, 0],
  ['king', -0.219, -0.543, -0.229, 0, -1], ['queen', -0.201, -0.497, -0.166, -1, 0], ['prince', -0.171, -0.476, -0.086, 1, 0],
  ['Paris', 0.571, -0.186, 0.216, 1, 0], ['London', 0.562, -0.220, 0.305, 0, -1], ['Berlin', 0.562, -0.081, 0.098, 0, 1],
  ['apple', -0.117, -0.007, -0.239, 0, -1], ['banana', -0.072, 0.086, -0.355, 1, 0],
] as const;
/** Cosine similarity to cat in all 768 dimensions. */
const NEAR = [[1, '0.55'], [2, '0.50'], [5, '0.27']] as const;

const SCALE = 8.5;
const FLOOR = -5.6;
const WALL = -4.4;
const BALL = 0.18;
const CAT = 0, APPLE = 14;
/** Labels that would collide in the first and last wide views. Their markers stay. */
const CROWDED_FIRST = [7, 10], CROWDED_LAST = [3, 5, 6, 7, 9];

export const posterProgress = 0.5;

type Shot = [number, number, number, number, number, number];

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 9 });

  const at = WORDS.map(([, x, y, z]) => new THREE.Vector3(x, y, z).multiplyScalar(SCALE));
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL, 32, 20), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }), WORDS.length);
  balls.castShadow = true;
  balls.frustumCulled = false;
  // Pins run down to the floor, so height and depth can both be read.
  const pins = boxes(WORDS.length, new THREE.MeshStandardMaterial({ color: '#4C7F8A', roughness: 0.6 }), [0.03, 1, 0.03], 0.008);
  scene.add(balls, pins);
  const names = WORDS.map(([word, , , , dx]) => {
    const name = label(word, { size: 1, color: colors.text, weight: 620 });
    name.center.set(0.5 - dx * 0.5, 0.5);
    name.material.depthTest = false; // pins and lines never cross a word
    scene.add(name);
    return Object.assign(name, { wide: name.scale.x });
  });

  // --- the wall everything is pressed onto, and the depth each word loses on the way ---
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(13, 11.4), new THREE.MeshStandardMaterial({ color: '#114453', roughness: 0.8, transparent: true, side: THREE.DoubleSide }));
  wall.position.set(0.9, -0.55, WALL - 0.08);
  wall.receiveShadow = true;
  scene.add(wall);
  const threads = boxes(WORDS.length, new THREE.MeshStandardMaterial({ color: '#7FA3A6', roughness: 0.6 }), [0.03, 0.03, 1], 0.008);
  scene.add(threads);

  // --- measuring lines from cat ---
  const bright = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  const plain = new THREE.MeshBasicMaterial({ color: colors.muted, toneMapped: false });
  const lines = NEAR.map(([to, score], i) => {
    const line = curve(at[CAT]!, at[to]!, i < 2 ? bright : plain, new THREE.Vector3(0, 0, 0), 0.028);
    const value = label(score, { size: 0.56, color: i < 2 ? accent : colors.text, weight: 700 });
    value.position.copy(line.path.getPoint(0.5)).add(new THREE.Vector3(...([[-0.7, -0.1, 0.2], [0.55, -0.2, 0.2], [0, 0.45, 0]] as const)[i]!));
    scene.add(line, value);
    return { line, value };
  });

  const pale = new THREE.Color('#DCE6E1');
  const teal = new THREE.Color('#3E8795');
  const mix = new THREE.Color();
  const pose = new THREE.Object3D();
  const look = new THREE.Vector3();
  const shots: Shot[] = [
    // look x, y, z, distance, angle, rise
    [0.9, -0.9, 0, 25, 0.35, 0.18],
    [-2.6, 0.75, 3.05, 9.6, 0.42, 0.1],
    [-1.45, 1.35, 1, 14, 0.16, 0.08],
    [0.9, -0.55, WALL, 25, 0, 0],
    [0.4, -0.7, -0.6, 26, -0.95, 0.14],
  ];

  return {
    update({ progress: p, time, pointer }) {
      const pick = range(p, 0.18, 0.28) * (1 - range(p, 0.52, 0.6));
      const press = range(p, 0.58, 0.69);
      const pair = range(p, 0.66, 0.71);
      const undo = range(p, 0.79, 0.88);

      const shot = shots[0]!.map((v, k) => shots.slice(1).reduce((now, next, s) => lerp(now, next[k]!, range(p, 0.2 * (s + 1) - 0.05, 0.2 * (s + 1) + 0.085)), v)) as Shot;
      const size = lerp(0.2, 0.66, shot[3] / 25); // labels stay readable from far and modest up close

      at.forEach((home, i) => {
        const z = lerp(home.z, WALL, press * (1 - undo));
        const flat = press * (1 - undo);
        pose.position.set(home.x, home.y, z);
        pose.scale.set(1, 1, lerp(1, 0.25, flat));
        pose.updateMatrix();
        balls.setMatrixAt(i, pose.matrix);
        const lit = i < 4 ? pick : 0;
        balls.setColorAt(i, mix.copy(i < 4 ? pale : teal).lerp(accent, Math.max(lit, i === CAT || i === APPLE ? pair : 0)));
        const pin = (home.y - FLOOR) * (1 - press);
        place(pins, i, home.x, FLOOR + pin / 2, home.z, pin && [1, pin, 1]);
        // On the way back the threads show the distance the flat picture hid.
        const lost = (home.z - WALL) * undo;
        const thick = i === CAT || i === APPLE ? 1.8 : 0.8;
        place(threads, i, home.x, home.y, WALL + lost / 2, lost && [thick, thick, lost]);
        const [, , , , dx, dy] = WORDS[i]!;
        const name = names[i]!;
        name.scale.set(name.wide * size, size, 1);
        name.position.set(home.x + dx * 0.3, home.y + dy * (0.18 + size * 0.55), z + 0.05);
        const crowded = CROWDED_FIRST.includes(i) ? 1 - range(p, 0.15, 0.2) : 0;
        const crowdedLast = CROWDED_LAST.includes(i) ? range(p, 0.77, 0.81) : 0;
        const focus = i < 4 || (i === 5 && p > 0.36);
        const pairFocus = i === CAT || i === APPLE || i === 1;
        name.material.opacity = Math.min(focus ? 1 : 1 - pick * 0.75, pairFocus ? 1 : 1 - pair * 0.4) * (1 - crowded) * (1 - crowdedLast);
      });
      balls.instanceMatrix.needsUpdate = true;
      balls.instanceColor!.needsUpdate = true;

      wall.material.opacity = range(p, 0.55, 0.64) * 0.9;
      wall.visible = p > 0.55;
      lines.forEach(({ line, value }, i) => {
        const gone = 1 - range(p, 0.55, 0.58);
        line.draw(range(p, 0.39 + i * 0.025, 0.43 + i * 0.025) * gone);
        value.material.opacity = range(p, 0.42 + i * 0.025, 0.44 + i * 0.025) * gone;
      });

      const drift = 1 - press * (1 - undo); // hold still while the view must be exactly head-on
      const angle = shot[4] + (Math.sin(time * 0.25) * 0.05 + pointer.x * 0.12) * drift;
      const rise = shot[5] - pointer.y * 0.05 * drift;
      look.set(shot[0], shot[1], shot[2]);
      camera.position.set(look.x + Math.sin(angle) * Math.cos(rise) * shot[3], look.y + Math.sin(rise) * shot[3], look.z + Math.cos(angle) * Math.cos(rise) * shot[3]);
      camera.lookAt(look);
    },
  };
};

export default create;
