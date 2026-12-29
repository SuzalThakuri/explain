import * as THREE from 'three';
import { boxes, clamp01, curve, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// A sentence is one ceramic bar. It is cut into tokens, the shells lift off to show
// the numbers inside, and those numbers drive a stack of guesses about what comes next.
// Token split, ids and probabilities are simplified for illustration.
const TOKENS = [['The', 976], [' robot', 21092], [' un', 555], ['packed', 47587], [' its', 1617]] as const;
const GUESSES = [['bag', 0.41], ['box', 0.23], ['lunch', 0.14], ['tools', 0.09], ['suitcase', 0.06]] as const;

const HEIGHT = 1.15;
const DEPTH = 0.95;
const FLOOR = -3.1;
const PLINTH = 0.9; // tall enough to swallow a core

export const posterProgress = 0.62;

/** A bar with rounded long edges and flat cut ends, so neighbours meet without a seam. */
function bar(width: number, height: number, depth: number, radius: number) {
  const w = depth / 2, h = height / 2, r = radius;
  const profile = new THREE.Shape();
  profile.moveTo(-w + r, -h);
  profile.lineTo(w - r, -h).absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  profile.lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  profile.lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  profile.lineTo(-w, -h + r).absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  const geometry = new THREE.ExtrudeGeometry(profile, { depth: width, bevelEnabled: false, curveSegments: 10 });
  return geometry.rotateY(Math.PI / 2).translate(-width / 2, 0, 0);
}

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7 });

  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const core = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.22, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#2F6B78', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const casing = new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.45 });
  const solid = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  // --- the sentence. The last piece is the word the model adds. ---
  const words = [...TOKENS.map(([text, id]) => ({ text, id })), { text: 'bag', id: 9086 }];
  let edge = 0;
  const pieces = words.map(({ text, id }, i) => {
    const print = textPlane(text, { size: 0.86, color: colors.ground, weight: 620 });
    const left = i === 0 ? 0.24 : 0.01;
    const right = i === words.length - 1 ? 0.24 : i === words.length - 2 ? 0.14 : 0.01;
    const width = print.geometry.parameters.width + left + right;
    const shell = new THREE.Group();
    shell.add(solid(bar(width, HEIGHT, DEPTH, 0.13), ceramic), print);
    print.position.set((left - right) / 2, 0, DEPTH / 2 + 0.002);

    const number = textPlane(String(id), { size: 0.4, color: colors.ground, weight: 700 });
    const inner = new THREE.Group();
    const innerMesh = solid(bar(width + 0.024, HEIGHT - 0.3, DEPTH - 0.3, 0.07), core);
    inner.add(innerMesh, number);
    number.position.z = (DEPTH - 0.3) / 2 + 0.002;

    scene.add(shell, inner);
    const x = edge + width / 2;
    edge += width;
    return { shell, inner, x, width };
  });
  const bag = pieces.pop()!;
  const length = edge - bag.width;

  // --- the machine: a slotted plinth the numbers drop into ---
  const plinthTop = FLOOR + PLINTH;
  const plinth = solid(bar(length + 0.9, PLINTH, 1.9, 0.09), casing);
  plinth.position.y = FLOOR + PLINTH / 2;
  scene.add(plinth);
  const dark = new THREE.MeshBasicMaterial({ color: '#03141A' });
  const opening = (width: number, depth: number, x: number, z: number) => {
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), dark);
    slot.rotation.x = -Math.PI / 2;
    slot.position.set(x, plinthTop + 0.003, z);
    scene.add(slot);
  };
  const SLOT_Z = 0.38;
  const STACK_Z = -0.52;
  const slotX = pieces.map(({ x }, i) => (x - length / 2) * 0.98 + (i - (pieces.length - 1) / 2) * 0.09);
  pieces.forEach(({ width }, i) => opening(width + 0.05, DEPTH - 0.25, slotX[i]!, SLOT_Z));
  opening(length + 0.3, 0.56, 0, STACK_Z);

  // --- the guesses: bars whose length is the probability ---
  const rows = GUESSES.map(([text, p], i) => {
    const width = p * 9.4;
    const row = new THREE.Group();
    const block = solid(bar(1, 0.4, 0.5, 0.06), i === 0 ? core : glaze);
    const name = label(text, { size: 0.44, color: i === 0 ? accent : colors.text });
    name.center.set(1, 0.5);
    name.position.set(-0.18, 0, 0.3);
    const percent = label(`${Math.round(p * 100)}%`, { size: 0.38, color: i === 0 ? accent : colors.muted });
    percent.center.set(0, 0.5);
    row.add(block, name, percent);
    scene.add(row);
    return { row, block, name, percent, width };
  });

  // --- a measuring rail behind everything, for scale and depth ---
  const TICKS = 61;
  const rail = boxes(TICKS, new THREE.MeshStandardMaterial({ color: colors.line, roughness: 0.6 }), [0.025, 0.025, 1], 0.008);
  rail.castShadow = false;
  for (let i = 0; i < TICKS; i++) place(rail, i, (i - (TICKS - 1) / 2) * 0.25, FLOOR + 0.012, -2.6, [1, 1, i % 5 ? 0.22 : 0.55]);
  scene.add(rail);

  // --- the winning guess travels back up to the sentence ---
  const ROW_TOP = 0.12;
  const STACK_X = -1.55;
  const SENTENCE_Y = 1.95;
  const from = new THREE.Vector3(STACK_X + rows[0]!.width + 0.88, ROW_TOP, STACK_Z);
  const to = new THREE.Vector3(edge / 2 - bag.width / 2, SENTENCE_Y - HEIGHT / 2, 0);
  const guide = curve(from, to, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }), new THREE.Vector3(1.1, -0.35, 0), 0.018);
  scene.add(guide);

  const look = new THREE.Vector3();

  return {
    update({ progress: p, time, pointer }) {
      // Four steps, a quarter each: whole, cut, opened, predicted.
      const cut = range(p, 0.22, 0.4);
      const open = range(p, 0.44, 0.62);
      const drop = range(p, 0.65, 0.77);
      const close = range(p, 0.7, 0.84);
      const join = range(p, 0.89, 0.95);

      const gap = lerp(cut * 0.3, 0, close);
      const total = length + gap * (pieces.length - 1) + bag.width * join;
      const sentenceY = lerp(lerp(0, 0.75, open), SENTENCE_Y, close);

      pieces.forEach(({ shell, inner, x, width }, i) => {
        const px = x - total / 2 + gap * i;
        const middle = i - (pieces.length - 1) / 2;
        // Cut pieces fan open a little so the core shows in the cut faces.
        const fan = cut * (1 - open);
        const hover = Math.sin(time * 0.9 + i * 1.3) * 0.035 * cut * (1 - close);
        shell.position.set(px, sentenceY + hover + Math.abs(middle) * -0.05 * fan, middle * -0.16 * fan);
        shell.rotation.set(0, middle * -0.13 * fan, 0);

        // The core stays put while its shell lifts, then sinks into its slot and stays there, flush.
        const fall = clamp01(drop * 1.6 - i * 0.12);
        const seated = plinthTop + 0.04 - (HEIGHT - 0.3) / 2;
        const line = range(p, 0.6, 0.69);
        inner.position.set(
          lerp(px, slotX[i]!, line),
          lerp(lerp(0, -0.75, open) + hover * 0.4, seated, fall * fall),
          lerp(shell.position.z, SLOT_Z, line),
        );
        inner.rotation.copy(shell.rotation);
      });

      rows.forEach(({ row, block, name, percent, width }, i) => {
        // Least likely comes out first and is lifted by the ones after it.
        const order = rows.length - 1 - i;
        const t = range(p, 0.75 + i * 0.012, 0.83 + i * 0.012);
        row.visible = t > 0;
        row.position.set(STACK_X, lerp(plinthTop - 0.3, ROW_TOP - i * 0.5, t), STACK_Z);
        const grown = Math.max(0.001, width * range(p, 0.8 + order * 0.006, 0.88));
        block.scale.x = grown;
        block.position.x = grown / 2;
        percent.position.set(grown + 0.16, 0, 0.3);
        name.material.opacity = t * t;
        percent.material.opacity = range(p, 0.84, 0.87);
      });

      guide.draw(range(p, 0.88, 0.93));
      bag.shell.visible = join > 0;
      bag.inner.visible = false;
      const slide = lerp(0.9, 0, join);
      bag.shell.position.set(bag.x - total / 2 + slide, sentenceY, 0);
      bag.shell.scale.setScalar(Math.max(0.001, join));

      // Camera: low and close along the bar, round to the cut faces, then square on to read the stack.
      const orbit = range(p, 0.02, 0.32);
      const settle = range(p, 0.42, 0.62);
      const front = range(p, 0.68, 0.86);
      const angle = lerp(lerp(lerp(-0.62, 0.42, orbit), 0.2, settle), 0.1, front) + pointer.x * 0.05;
      const rising = lerp(lerp(lerp(0.12, 0.42, orbit), 0.26, settle), 0.13, front) + pointer.y * -0.03;
      const distance = lerp(lerp(15.4, 18.3, orbit), 18.4, front);
      look.set(0, lerp(lerp(-0.7, -0.75, settle), -0.4, front), 0);
      camera.position.set(
        Math.sin(angle) * Math.cos(rising) * distance,
        look.y + Math.sin(rising) * distance,
        Math.cos(angle) * Math.cos(rising) * distance,
      );
      camera.lookAt(look);
    },
  };
};

export default create;
