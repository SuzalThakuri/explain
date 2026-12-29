import * as THREE from 'three';
import { boxes, clamp01, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { HEAD_A, HEAD_B, IT, TOKENS } from '../head';

// The sentence is a staircase, first word at the top. "it" looks back up the stairs; the stairs below it are
// closed off. Pipe thickness is proportional to the attention weight, and each pipe carries its word's colour,
// so the colour "it" ends up with is the weighted blend of the words it drew from.
const TINTS = ['#DCE6E1', '#FFC247', '#8DB4B8', '#A9C6C7', '#79CFDD', '#C4D6D2', '#8FB3A4', '#9DB8B8', '#DCE6E1', '#DCE6E1', '#DCE6E1', '#DCE6E1'];
const RISE = 0.7;
const TREAD = 0.44;
const WIDTH = 4;
const DEPTH = 1.1;
const LEFT = -3.1;
const RIGHT = LEFT + WIDTH;
const MIDDLE = (TOKENS.length - 1) / 2;
const THREAD = 0.012;
const THICK = 0.42; // radius of a weight of 1

const stairY = (i: number) => (MIDDLE - i) * RISE;
const stairZ = (i: number) => (i - MIDDLE) * TREAD;

export const posterProgress = 0.75;

const SEGMENTS = 56;
const SIDES = 12;
/** A tube whose radius can change, and that can be shown from any point to any other. */
function pipe(path: THREE.Curve<THREE.Vector3>, material: THREE.Material) {
  const geometry = new THREE.TubeGeometry(path, SEGMENTS, 1, SIDES);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const out = geometry.attributes.normal!.array;
  const centre = Float32Array.from(position.array, (v, i) => v - out[i]!);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  let radius = 1;
  return {
    mesh,
    set(r: number, from: number, to: number) {
      const a = Math.round(clamp01(from) * SEGMENTS), b = Math.round(clamp01(to) * SEGMENTS);
      mesh.visible = b > a;
      geometry.setDrawRange(a * SIDES * 6, (b - a) * SIDES * 6);
      if (r === radius || !mesh.visible) return;
      radius = r;
      for (let i = 0; i < centre.length; i++) position.array[i] = centre[i]! + out[i]! * r;
      position.needsUpdate = true;
    },
  };
}

const create: CreateScene = (ctx) => {
  const { scene, camera, colors } = ctx;
  studio(ctx, { floor: stairY(TOKENS.length - 1) - RISE / 2 - 0.02, radius: 8 });

  const stairs = boxes(TOKENS.length, new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }), [WIDTH, RISE - 0.05, DEPTH], 0.07);
  scene.add(stairs);
  const tints = TINTS.map((c) => new THREE.Color(c));
  const plain = tints[0]!;
  const closed = new THREE.Color('#12404C');

  const print = (text: string, i: number, side: 'left' | 'right') => {
    const mesh = textPlane(text, { size: 0.56, color: colors.ground, weight: side === 'left' ? 640 : 560 });
    const half = mesh.geometry.parameters.width / 2 + 0.2;
    mesh.position.set(side === 'left' ? LEFT + half : RIGHT - half, stairY(i), stairZ(i) + DEPTH / 2 + 0.004);
    scene.add(mesh);
    return mesh;
  };
  const words = TOKENS.map((t, i) => print(t, i, 'left'));
  const percent = (w: number | null, i: number) => (w === null ? undefined : print(`${(w * 100).toFixed(1)}%`, i, 'right'));
  const percentA = HEAD_A.map(percent);
  const percentB = HEAD_B.map(percent);

  const queryMaterial = new THREE.MeshStandardMaterial({ color: '#6E9BA3', roughness: 0.5 });
  const links = TOKENS.slice(0, IT).map((_, i) => {
    const span = IT - i;
    const a = new THREE.Vector3(RIGHT - 0.05, stairY(IT), stairZ(IT));
    const b = new THREE.Vector3(RIGHT - 0.05, stairY(i), stairZ(i));
    const bow = new THREE.Vector3(1.1 + span * 0.4, 0, 0.5);
    const path = new THREE.CubicBezierCurve3(a, a.clone().add(bow), b.clone().add(bow), b);
    const query = pipe(path, queryMaterial);
    const value = pipe(path, new THREE.MeshPhysicalMaterial({ color: tints[i], emissive: tints[i], emissiveIntensity: 0.12, roughness: 0.35, clearcoat: 0.5 }));
    scene.add(query.mesh, value.mesh);
    return { query, value };
  });

  const hidden = label('hidden from “it”', { size: 0.5, color: colors.muted });
  hidden.center.set(0, 0.5);
  hidden.position.set(RIGHT + 0.35, stairY(10), stairZ(10));
  scene.add(hidden);

  // What "it" receives: the sources' colours, mixed by weight.
  const blend = (weights: (number | null)[]) => {
    const mix = new THREE.Color(0, 0, 0);
    const total = weights.reduce<number>((s, w) => s + (w ?? 0), 0);
    weights.forEach((w, i) => { if (w) mix.add(tints[i]!.clone().multiplyScalar(w / total)); });
    return mix;
  };
  const blendA = blend(HEAD_A);
  const blendB = blend(HEAD_B);

  const color = new THREE.Color();
  const look = new THREE.Vector3();

  return {
    update({ progress: p, time, pointer }) {
      // Five steps, a fifth each: read, compare, weigh, collect, another head.
      const close = range(p, 0.2, 0.28);
      const weigh = range(p, 0.4, 0.47);
      const collect = range(p, 0.6, 0.68);
      const swap = range(p, 0.82, 0.92);

      TOKENS.forEach((_, i) => {
        const after = i > IT;
        const pop = i === IT ? range(p, 0.05, 0.12) * 0.28 : 0;
        const back = after ? -close * 0.5 : pop;
        color.copy(plain);
        if (after) color.lerp(closed, close);
        else if (i === IT) color.lerp(blendA, range(p, 0.65, 0.69)).lerp(blendB, swap);
        else color.lerp(tints[i]!, range(p, 0.38, 0.45));
        place(stairs, i, LEFT + WIDTH / 2, stairY(i), stairZ(i) + back, 1, color);
        words[i]!.position.z = stairZ(i) + back + DEPTH / 2 + 0.004;
        words[i]!.material.opacity = after ? 1 - close * 0.75 : 1;
      });

      links.forEach(({ query, value }, i) => {
        const nearest = IT - 1 - i;
        const reach = range(p, 0.2 + nearest * 0.005, 0.26 + nearest * 0.005);
        const radius = (w: number | null) => Math.max(THREAD, (w ?? 0) * THICK);
        const r = lerp(lerp(0.022, radius(HEAD_A[i]!), weigh), radius(HEAD_B[i]!), swap);
        const breathe = 1 + Math.sin(time * 1.6 - i) * 0.025 * collect;
        query.set(r, 0, reach);
        value.set(r * 1.03 * breathe + 0.006, 1 - collect, 1);
      });

      percentA.forEach((m, i) => {
        if (!m) return;
        m.material.opacity = range(p, 0.43, 0.48) * (1 - range(p, 0.81, 0.85));
        if (i === IT) m.position.z = stairZ(i) + 0.28 + DEPTH / 2 + 0.004;
      });
      percentB.forEach((m) => { if (m) m.material.opacity = range(p, 0.87, 0.92); });
      hidden.material.opacity = close * (1 - range(p, 0.38, 0.44));

      // Camera: the whole flight from its left, then round to the pipes and up to the stairs that matter.
      const round = range(p, 0.1, 0.3);
      const near = range(p, 0.37, 0.49);
      const angle = lerp(lerp(-0.5, 0.34, round), 0.2, near) + pointer.x * 0.05;
      const rising = lerp(lerp(0.2, 0.36, round), 0.24, near) - pointer.y * 0.03;
      const distance = lerp(lerp(22, 21.5, round), 18.2, near);
      look.set(lerp(lerp(-1, -0.1, round), -0.2, near), lerp(lerp(-0.3, 0, round), 0.9, near), lerp(0, -0.6, near));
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
