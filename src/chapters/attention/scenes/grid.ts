import * as THREE from 'three';
import { boxes, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// The formula, carried out on three tokens. Inputs are invented; everything after them is computed here.
const TOKENS = ['animal', 'street', 'it'];
const Q = [[1, 0], [0, 1], [2, 1]];
const K = [[2, 1], [0, 2], [1, 0]];
const V = [[4, 0], [0, 4], [1, 1]];
const SCORES = Q.map((q) => K.map((k) => q[0]! * k[0]! + q[1]! * k[1]!));
const WEIGHTS = SCORES.map((row, r) => {
  const e = row.map((s, c) => (c > r ? 0 : Math.exp(s / Math.SQRT2)));
  const sum = e.reduce((a, b) => a + b);
  return e.map((x) => x / sum);
});
const OUTPUT = [0, 1].map((d) => WEIGHTS[2]!.reduce((s, w, c) => s + w * V[c]![d]!, 0));

const STEP = 2.15;
const at = (i: number) => (i - 1) * STEP;
const SIDE = 1.15;
const TILE_Z = at(2) + 2;
const TILE_X = at(0) - 2.35;

export const posterProgress = 0.7;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: 0, radius: 9 });

  const pale = new THREE.Color('#DCE6E1');
  const bars = boxes(9, new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3 }), [SIDE, 1, SIDE], 0.05);
  scene.add(bars);

  // Sockets the bars stand in; an empty one is a masked pair.
  const socket = new THREE.InstancedMesh(new THREE.PlaneGeometry(SIDE + 0.16, SIDE + 0.16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#03141A' }), 9);
  for (let i = 0; i < 9; i++) place(socket, i, at(i % 3), 0.006, at(Math.floor(i / 3)));
  scene.add(socket);

  const pair = (v: number[]) => `[${v.map((x) => (Number.isInteger(x) ? x : x.toFixed(2))).join(', ')}]`;
  const plate = new THREE.MeshPhysicalMaterial({ color: '#1C5563', roughness: 0.5, clearcoat: 0.3 });
  const gold = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.15, roughness: 0.4, clearcoat: 0.4 });
  /** A leaning tile with its word and vector; a second face, if given, is on the back. */
  const tile = (word: string, front: number[], back?: number[], material: THREE.Material = plate) => {
    const group = new THREE.Group();
    let width = 1.8;
    [front, back].forEach((v, side) => {
      if (!v) return;
      const face = new THREE.Group();
      const ink = material === gold ? colors.ground : colors.text;
      const name = textPlane(word, { size: 0.44, color: ink, weight: 560 });
      const numbers = textPlane(pair(v), { size: 0.54, color: ink, weight: 700 });
      width = Math.max(width, numbers.geometry.parameters.width + 0.35);
      name.position.set(0, 0.25, 0.066);
      numbers.position.set(0, -0.23, 0.066);
      face.add(name, numbers);
      if (side) face.rotation.x = Math.PI;
      group.add(face);
    });
    const slab = boxes(1, material, [width, 1.15, 0.12], 0.05);
    place(slab, 0, 0, 0, 0);
    group.add(slab);
    scene.add(group);
    return group;
  };
  const queries = TOKENS.map((t, i) => tile(t, Q[i]!, undefined, i === 2 ? gold : plate));
  const keys = TOKENS.map((t, i) => tile(t, K[i]!, V[i]));
  const result = tile('it, updated', OUTPUT, undefined, gold);

  const caption = (t: string, x: number, z: number, y = 0.4) => {
    const s = label(t, { size: 0.52, color: colors.text });
    s.position.set(x, y, z);
    scene.add(s);
    return s;
  };
  const queryName = caption('queries', TILE_X, at(0) - 1.5, 0.75);
  const keyName = caption('keys', 0, TILE_Z + 1.25);
  const valueName = caption('values', 0, TILE_Z + 1.25);

  const numbers = SCORES.flatMap((row, r) => row.map((score, c) => {
    // Printed on top of its bar, or in the empty socket.
    const make = (t: string, color = colors.ground) => {
      const s = textPlane(t, { size: 0.62, color, weight: 700 });
      s.rotation.x = -Math.PI / 2;
      scene.add(s);
      return s;
    };
    const masked = c > r;
    return { r, c, masked, score, weight: WEIGHTS[r]![c]!, raw: make(String(score)), blocked: masked ? make('−∞', colors.text) : undefined, soft: masked ? make('0', colors.text) : make(WEIGHTS[r]![c]!.toFixed(2)) };
  }));

  const look = new THREE.Vector3();
  const color = new THREE.Color();

  return {
    update({ progress: p, pointer }) {
      // Five steps, a fifth each: vectors, dot products, mask, softmax, blend.
      const mask = range(p, 0.41, 0.47);
      const soft = range(p, 0.61, 0.68);
      const flip = range(p, 0.8, 0.87);
      const blend = range(p, 0.86, 0.93);

      queries.forEach((q, i) => {
        q.position.set(TILE_X - (1 - range(p, 0, 0.05)) * 0.4, 0.55, at(i));
        q.rotation.set(-0.5, 0, 0);
      });
      keys.forEach((k, i) => {
        // In the last step each token shows its value instead, sized by how much of it is used.
        const s = lerp(1, 0.75 + 0.3 * WEIGHTS[2]![i]!, blend);
        k.position.set(at(i), 0.55 + Math.sin(flip * Math.PI) * 0.5, TILE_Z);
        k.rotation.set(-0.5 - flip * Math.PI, 0, 0);
        k.scale.setScalar(s);
      });
      queryName.material.opacity = 1;
      keyName.material.opacity = 1 - range(p, 0.8, 0.83);
      valueName.material.opacity = range(p, 0.84, 0.88);
      result.visible = blend > 0;
      result.position.set(at(2) + 2.3, 0.62, at(2));
      result.rotation.x = -0.5;
      result.scale.setScalar(Math.max(0.001, blend * 1.05));

      numbers.forEach(({ r, c, masked, score, weight, raw, blocked, soft: share }, i) => {
        const rise = range(p, 0.21 + (r + c) * 0.012, 0.28 + (r + c) * 0.012);
        const scoreHeight = 0.12 + score * 0.42;
        const h = Math.max(0.001, rise * lerp(scoreHeight, masked ? 0 : weight * 2.6, masked ? mask : soft));
        color.copy(pale);
        if (r === 2) color.copy(accent);
        else color.lerp(colors.muted, range(p, 0.8, 0.86) * 0.7);
        place(bars, i, at(c), h / 2, at(r), [1, h, 1], color);
        const y = Math.max(h, 0.01) + 0.004;
        for (const s of [raw, blocked, share]) s?.position.set(at(c), y, at(r));
        raw.material.opacity = range(p, 0.25, 0.29) * (1 - (masked ? range(p, 0.42, 0.45) : range(p, 0.62, 0.66)));
        if (blocked) blocked.material.opacity = range(p, 0.45, 0.48) * (1 - range(p, 0.62, 0.66));
        share.material.opacity = range(p, 0.65, 0.69) * (r === 2 ? 1 : 1 - range(p, 0.8, 0.86) * 0.4);
      });

      // Camera: down among the tiles, up over the grid to read it, then low along the "it" row.
      const up = range(p, 0.08, 0.3);
      const down = range(p, 0.78, 0.92);
      const angle = lerp(lerp(-0.32, 0.1, up), 0.06, down) + pointer.x * 0.05;
      const rising = lerp(lerp(0.6, 0.98, up), 0.86, down) - pointer.y * 0.03;
      const distance = lerp(lerp(21, 20.5, up), 23.5, down);
      look.set(lerp(-0.75, 0.2, down), 0.2, lerp(0.7, 1.4, down));
      camera.position.set(
        look.x + Math.sin(angle) * Math.cos(rising) * distance,
        look.y + Math.sin(rising) * distance,
        look.z + Math.cos(angle) * Math.cos(rising) * distance,
      );
      camera.lookAt(look);
    },
  };
};

export default create;
