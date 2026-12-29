import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxes, clamp01, curve, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { HEAD_A, IT } from '../head';

// GPT-2 small as a building: 12 layers, each an attention plate (pale) under a feed-forward plate (teal).
// Plate thickness follows parameter count, 28.4M against 56.7M. Nine rods are the nine tokens up to "it".
const LAYERS = 12;
const OPEN = 4; // the layer whose head 3 we measured, counting from 0
const ATTN = 0.15;
const FEED = 0.3;
const WIDE = 5.7;
const DEEP = 2.3;
const FLOOR = -5.6;
const COUNT = IT + 1;
const rodX = (i: number) => (i - IT / 2) * 0.6;

export const posterProgress = 0.6;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 8 });

  const pale = new THREE.Color('#DCE6E1');
  const teal = new THREE.Color('#2F6B78');
    const gloss = () => new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const attention = boxes(LAYERS, gloss(), [WIDE, 1, DEEP], 0.05);
  const feed = boxes(LAYERS, gloss(), [WIDE, 1, DEEP], 0.05);
  scene.add(attention, feed);

  const amber = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.25, roughness: 0.38, clearcoat: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: '#7FA3A8', roughness: 0.5 });

  // --- one rod per token ---
  const rods = boxes(IT, steel, [0.07, 1, 0.07], 0.02);
  const rod = boxes(1, amber, [0.12, 1, 0.12], 0.03);
  scene.add(rods, rod);

  // --- inside the open layer ---
  // Attention: every token is linked to every earlier one. Feed-forward: nine separate blocks.
  const inside = new THREE.Group();
  const arc = (from: number, to: number, y: number) => {
    const span = to - from;
    return [
      new THREE.Vector3(rodX(from), 0, 0), new THREE.Vector3(rodX(to), 0, 0), new THREE.Vector3(0, y, -0.4 - span * 0.2),
    ] as const;
  };
  const rest: THREE.BufferGeometry[] = [];
  for (let to = 1; to < IT; to++) {
    for (let from = 0; from < to; from++) {
      const [a, b, bow] = arc(from, to, 0.2);
      const path = new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).add(bow), b);
      rest.push(new THREE.TubeGeometry(path, 20, 0.012, 4));
    }
  }
  const others = new THREE.Mesh(mergeGeometries(rest), steel);
  rest.forEach((g) => g.dispose());
  inside.add(others);
  const toIt = HEAD_A.slice(0, IT).map((w, i) => {
    const [a, b, bow] = arc(i, IT, 0.5);
    const link = curve(a, b, amber, bow, Math.max(0.016, w * 0.13));
    link.castShadow = true;
    inside.add(link);
    return link;
  });
  scene.add(inside);
  const cells = boxes(IT, new THREE.MeshPhysicalMaterial({ color: '#4C8E9A', roughness: 0.4, clearcoat: 0.5 }), [0.42, 1, 1.1], 0.05);
  const cell = boxes(1, amber, [0.42, 1, 1.1], 0.05);
  scene.add(cells, cell);

  // --- the token's signal, on its way up ---
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 20), new THREE.MeshPhysicalMaterial({ color: '#FFE3A6', emissive: accent, emissiveIntensity: 0.45, roughness: 0.3, clearcoat: 0.6 }));
  scene.add(bead);

  const text = (t: string, size: number, color: THREE.Color, align: number) => {
    const sprite = label(t, { size, color });
    sprite.center.set(align, 0.5);
    scene.add(sprite);
    return sprite;
  };
  const first = text('layer 1', 0.5, colors.text, 0);
  const last = text('layer 12', 0.5, colors.text, 0);
  const it = text('it', 0.62, accent, 0.5);
  const output = text('scores for the next token', 0.46, accent, 0.5);
  /** Printed on the open plates, in front of the rods. */
  const print = (t: string, size: number, color: THREE.Color, x: number, z: number) => {
    const mesh = textPlane(t, { size, color, weight: 640 });
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0, z);
    scene.add(mesh);
    return mesh;
  };
  const onAttention = [
    print('attention: tokens share', 0.52, colors.ground, 0, 0.84),
    print('animal', 0.4, colors.ground, rodX(1), 0.32),
    print('it', 0.4, colors.ground, rodX(IT), 0.32),
  ];
  const onFeed = print('feed-forward: each token alone', 0.5, colors.text, 0, 0.86);

  const look = new THREE.Vector3();
  const tint = new THREE.Color();

  return {
    update({ progress: p, pointer }) {
      // Four steps, a quarter each: whole, layers, inside one, one token's climb.
      const apart = range(p, 0.2, 0.36);
      const open = range(p, 0.45, 0.6) * (1 - range(p, 0.74, 0.82));
      const climb = clamp01((p - 0.8) / 0.14);
      const near = range(p, 0.44, 0.59) * (1 - range(p, 0.74, 0.83));

      const pitch = lerp(ATTN + FEED + 0.02, 0.74, apart);
      const bottom = -((LAYERS - 1) * pitch) / 2 - 0.1;
      const push = open * 3;
      const base = (k: number) => bottom + k * pitch + (k < OPEN ? -push : k > OPEN ? push : 0);
      const foot = base(0) - 0.75;
      const head = base(LAYERS - 1) + 0.95;
      const beadY = lerp(foot, head, climb);
      const passed = (y: number) => clamp01((beadY - y) * 3 + 0.3) * (climb > 0 ? 1 : 0);

      const traySize = lerp(ATTN, 0.06, open);
      const attnY = base(OPEN) - open * 1.45;
      const feedY = base(OPEN) + (ATTN + FEED) / 2 + lerp(0.01, 0.85, open);
      for (let k = 0; k < LAYERS; k++) {
        const isOpen = k === OPEN;
        const y = isOpen ? attnY : base(k);
        const f = isOpen ? feedY : y + (ATTN + FEED) / 2 + 0.01;
        place(attention, k, 0, y, 0, [1, isOpen ? traySize : ATTN, 1], tint.copy(pale).lerp(accent, passed(y)));
        place(feed, k, 0, f, 0, [1, isOpen ? lerp(FEED, 0.06, open) : FEED, 1], teal);
      }

      const height = head - foot;
      for (let i = 0; i < IT; i++) place(rods, i, rodX(i), (head + foot) / 2 - 0.15, 0, [1, height - 0.3, 1]);
      place(rod, 0, rodX(IT), (head + foot) / 2, 0, [1, height, 1]);

      inside.visible = cells.visible = cell.visible = open > 0.02;
      inside.position.y = attnY + 0.3 * open;
      inside.scale.set(1, Math.max(0.01, open), Math.max(0.01, open));
      const joined = range(p, 0.53, 0.62);
      toIt.forEach((link) => link.draw(joined));
      const tall = Math.max(0.01, open * 0.6);
      for (let i = 0; i < COUNT; i++) {
        place(i < IT ? cells : cell, i < IT ? i : 0, rodX(i), feedY + tall / 2 + 0.03, 0, [1, tall, 1]);
      }

      bead.visible = climb > 0;
      bead.position.set(rodX(IT), beadY, 0);

      const side = WIDE / 2 + 0.9;
      const far = apart * (1 - near);
      first.position.set(side, base(0) + 0.1, 0);
      last.position.set(side, base(LAYERS - 1) + 0.1, 0);
      first.material.opacity = last.material.opacity = far;
      it.position.set(rodX(IT), foot - 0.35, 0.1);
      it.material.opacity = 1 - near;
      output.position.set(rodX(IT) - 1.4, head + 0.62, 0);
      output.material.opacity = range(p, 0.92, 0.95);
      const shown = range(p, 0.55, 0.6) * (1 - range(p, 0.73, 0.77));
      for (const s of onAttention) s.position.y = attnY + traySize / 2 + 0.004;
      onFeed.position.y = feedY + traySize / 2 + 0.004;
      for (const s of [...onAttention, onFeed]) {
        s.visible = shown > 0;
        s.material.opacity = shown;
      }

      // Camera: low at the foot of a closed block, up and round as it parts, into one layer, back out for the climb.
      const angle = lerp(lerp(lerp(-0.75, 0.5, range(p, 0.02, 0.34)), -0.12, near), 0.35, range(p, 0.78, 0.95)) + pointer.x * 0.06;
      const rising = lerp(lerp(lerp(0.02, 0.22, apart), 0.56, near), 0.14, range(p, 0.78, 0.92)) - pointer.y * 0.03;
      const distance = lerp(lerp(17, 23, apart), 14.6, near);
      look.set(0, lerp(lerp(-0.3, -0.1, apart), base(OPEN) - 0.05, near), 0);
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
