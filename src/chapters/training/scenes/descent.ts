import * as THREE from 'three';
import { boxes, clamp01, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { film, finishes, onTop, solid, type Shot } from '../kit';

// A block of ground whose height is the loss. The marble is the model; it takes real gradient
// steps on this surface. The landscape is invented, but the percentage is exact: loss = -ln(p).
const HALF = 3;
const BASE = -2.6;
const RISE = 1.12; // world units per unit of loss
const R = 0.17;
const RATE = 1.15;

/** Each hill or hollow: centre x, centre z, height, spread. */
type Bump = [number, number, number, number];
interface Ground { x: number; z: number; low: number; bend: number; bumps: Bump[] }
const FIRST: Ground = { x: 1.0, z: 1.0, low: 0.42, bend: 0.115, bumps: [[1.7, -1.7, 0.95, 0.95], [-1.5, 1.5, 0.75, 0.9], [-0.3, -0.2, -0.22, 0.7]] };
const SECOND: Ground = { x: -0.2, z: 1.9, low: 0.3, bend: 0.12, bumps: [[2.0, 1.2, 0.95, 1.0], [-2.0, 0.4, 0.7, 0.8], [0.9, -1.3, 0.35, 0.8]] };

/** Loss and its slope at a point. */
function ground({ x: cx, z: cz, low, bend, bumps }: Ground, x: number, z: number) {
  let loss = low + bend * ((x - cx) ** 2 + (z - cz) ** 2);
  let dx = 2 * bend * (x - cx), dz = 2 * bend * (z - cz);
  for (const [bx, bz, height, spread] of bumps) {
    const g = height * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (2 * spread * spread));
    loss += g;
    dx -= g * (x - bx) / (spread * spread);
    dz -= g * (z - bz) / (spread * spread);
  }
  return { loss, dx, dz };
}

function descend(land: Ground, from: [number, number], count: number) {
  const path = [from];
  for (let i = 0; i < count; i++) {
    const [x, z] = path[i]!;
    const { dx, dz } = ground(land, x, z);
    path.push([x - RATE * dx, z - RATE * dz]);
  }
  return path;
}

const HOPS = 9;
const AGAIN = 5;
const pathA = descend(FIRST, [-2.15, -1.75], HOPS);
const pathB = descend(SECOND, pathA[HOPS]!, AGAIN);

export const posterProgress = 0.73;

const SHOTS: Shot[] = [
  [0, 0.5, 0.52, 18, -0.3, -1, 0],
  [0.12, 0.42, 0.5, 17.6, -0.3, -0.8, 0],
  [0.29, 0.16, 0.2, 17.2, -0.2, -0.5, 0],
  [0.36, 0.16, 0.2, 17.2, -0.2, -0.5, 0],
  [0.47, -0.12, 0.7, 7.6, -1.75, 0.5, -1.4],
  [0.57, -0.06, 0.7, 7.6, -1.75, 0.5, -1.4],
  [0.67, 0.24, 0.62, 17.8, -0.3, -0.9, 0],
  [0.8, 0.3, 0.62, 17.8, -0.3, -0.9, 0],
  [1, 0.5, 0.56, 18, -0.3, -0.9, 0],
];

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent, quality } = ctx;
  studio(ctx, { floor: BASE - 0.02, radius: 6.5 });
  const { lit } = finishes(ctx);

  // --- the block: a grid for the top, four strips for the cut sides ---
  const N = quality === 'high' ? 128 : 72;
  const at = (i: number) => (i / N - 0.5) * 2 * HALF;
  const top: [number, number][] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) top.push([at(i), at(j)]);
  const rim: [number, number, number, number][] = []; // x, z and outward normal
  for (let i = 0; i <= N; i++) rim.push([at(i), HALF, 0, 1]);
  for (let i = 0; i <= N; i++) rim.push([HALF, at(N - i), 1, 0]);
  for (let i = 0; i <= N; i++) rim.push([at(N - i), -HALF, 0, -1]);
  for (let i = 0; i <= N; i++) rim.push([-HALF, at(i), -1, 0]);

  const topIndex: number[] = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + N + 1;
    topIndex.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const sideIndex: number[] = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) {
    const a = (s * (N + 1) + i) * 2;
    sideIndex.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const attribute = (count: number) => new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const topGeometry = new THREE.BufferGeometry().setAttribute('position', attribute(top.length)).setAttribute('normal', attribute(top.length)).setIndex(topIndex);
  const sideGeometry = new THREE.BufferGeometry().setAttribute('position', attribute(rim.length * 2)).setAttribute('normal', attribute(rim.length * 2)).setIndex(sideIndex);
  const samples = [FIRST, SECOND].map((land) => ({ top: top.map(([x, z]) => ground(land, x, z)), rim: rim.map(([x, z]) => ground(land, x, z).loss) }));
  rim.forEach(([,, nx, nz], i) => {
    sideGeometry.attributes.normal!.setXYZ(i * 2, nx, 0, nz);
    sideGeometry.attributes.normal!.setXYZ(i * 2 + 1, nx, 0, nz);
  });

  // Contour lines every quarter unit of loss, drawn in the shader so they stay sharp.
  const contoured = (color: string, lines: number) => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.62, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.lineColor = { value: new THREE.Color('#A9D3D0') };
      shader.uniforms.lowColor = { value: new THREE.Color('#0B303B') };
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vLoss;\nvoid main() {')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLoss = (position.y - ${BASE.toFixed(3)}) / ${RISE.toFixed(3)};`);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vLoss;\nuniform vec3 lineColor;\nuniform vec3 lowColor;\nvoid main() {')
        .replace('#include <color_fragment>', `
          float level = vLoss * 4.0;
          float nearest = abs(fract(level - 0.5) - 0.5) / max(fwidth(level), 1e-4);
          diffuseColor.rgb = mix(lowColor, diffuseColor.rgb, smoothstep(0.3, 2.8, vLoss));
          diffuseColor.rgb = mix(diffuseColor.rgb, lineColor, (1.0 - smoothstep(0.4, 1.4, nearest)) * ${lines.toFixed(2)});`);
    };
    return material;
  };
  scene.add(solid(topGeometry, contoured('#2C6370', 0.5)), solid(sideGeometry, contoured('#235562', 0.22)));

  let shaped = -1;
  function shape(mix: number) {
    if (mix === shaped) return;
    shaped = mix;
    const [a, b] = samples as [typeof samples[0], typeof samples[0]];
    const { position, normal } = topGeometry.attributes;
    top.forEach(([x, z], i) => {
      const s = a.top[i]!, t = b.top[i]!;
      position!.setXYZ(i, x, BASE + lerp(s.loss, t.loss, mix) * RISE, z);
      const nx = -lerp(s.dx, t.dx, mix) * RISE, nz = -lerp(s.dz, t.dz, mix) * RISE;
      const length = Math.hypot(nx, 1, nz);
      normal!.setXYZ(i, nx / length, 1 / length, nz / length);
    });
    const side = sideGeometry.attributes.position!;
    rim.forEach(([x, z], i) => {
      side.setXYZ(i * 2, x, BASE + lerp(a.rim[i]!, b.rim[i]!, mix) * RISE, z);
      side.setXYZ(i * 2 + 1, x, BASE, z);
    });
    position!.needsUpdate = normal!.needsUpdate = side.needsUpdate = true;
  }
  const surface = (x: number, z: number, mix: number) => {
    const a = ground(FIRST, x, z), b = ground(SECOND, x, z);
    return { loss: lerp(a.loss, b.loss, mix), dx: lerp(a.dx, b.dx, mix), dz: lerp(a.dz, b.dz, mix) };
  };

  // --- the marble, its trail, and the figure that rides above it ---
  const marble = solid(new THREE.SphereGeometry(R, 32, 24), lit);
  scene.add(marble);
  const PER = 7;
  const route = [...pathA, ...pathB.slice(1)];
  const dots = boxes((route.length - 1) * PER + 1, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }), [1, 1, 1], 0.5);
  dots.castShadow = dots.receiveShadow = false;
  scene.add(dots);

  const readings = [
    ...pathA.map(([x, z]) => ground(FIRST, x, z).loss),
    ...pathB.map(([x, z]) => ground(SECOND, x, z).loss),
  ].map((loss) => {
    const chance = onTop(label(`${Math.round(Math.exp(-loss) * 100)}%`, { size: 0.92, color: accent, font: 'display', weight: 750 }), colors.ground);
    const height = onTop(label(`loss ${loss.toFixed(1)}`, { size: 0.46, color: colors.text }), colors.ground);
    height.center.set(0, 0.5);
    scene.add(chance, height);
    return { chance, height };
  });
  const caption = onTop(label('chance given to the right token', { size: 0.4, color: colors.text }), colors.ground);
  scene.add(caption);

  // --- a height post, with a level line from the marble ---
  const POST = new THREE.Vector3(-HALF - 0.25, BASE, HALF + 0.1);
  const post = solid(new THREE.BoxGeometry(0.06, 3.9 * RISE, 0.06), new THREE.MeshStandardMaterial({ color: colors.muted, roughness: 0.5 }));
  post.position.set(POST.x, BASE + 1.95 * RISE, POST.z);
  const ticks = boxes(16, new THREE.MeshStandardMaterial({ color: colors.muted, roughness: 0.5 }), [1, 0.03, 0.05], 0.01);
  for (let i = 0; i < 16; i++) place(ticks, i, POST.x - (i % 4 ? 0.07 : 0.13), BASE + (i / 4) * RISE, POST.z, [i % 4 ? 0.14 : 0.26, 1, 1]);
  const level = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, depthTest: false, toneMapped: false }));
  scene.add(post, ticks, level);

  // --- the slope in every direction: long where the ground falls away fastest ---
  const SPOKES = 24;
  const spokes = boxes(SPOKES, new THREE.MeshBasicMaterial({ toneMapped: false }), [1, 1, 1], 0.3);
  spokes.castShadow = spokes.receiveShadow = false;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }));
  scene.add(spokes, arrow);
  const [startX, startZ] = pathA[0]!;
  const start = ground(FIRST, startX, startZ);
  const down = Math.atan2(-start.dz, -start.dx);
  const spoke = new THREE.Object3D();
  const origin = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const tint = new THREE.Color();

  return {
    update(frame) {
      const p = frame.progress;
      // Five steps, a fifth each: a place on the map, its height, its slope, downhill, new ground.
      const shift = range(p, 0.8, 0.85);
      shape(shift);
      const hopsA = clamp01((p - 0.61) / 0.085) * HOPS;
      const hopsB = clamp01((p - 0.86) / 0.06) * AGAIN;
      const travelled = hopsA + hopsB;

      const hop = Math.min(route.length - 2, Math.floor(travelled));
      const within = range(travelled - hop, 0.1, 0.9);
      const x = lerp(route[hop]![0], route[hop + 1]![0], within);
      const z = lerp(route[hop]![1], route[hop + 1]![1], within);
      const here = surface(x, z, shift);
      const y = BASE + here.loss * RISE;
      const n = Math.hypot(here.dx * RISE, 1, here.dz * RISE);
      marble.position.set(x - here.dx * RISE / n * R, y + R / n, z - here.dz * RISE / n * R);

      for (let i = 0; i < dots.count; i++) {
        const t = i / PER, k = Math.min(route.length - 2, Math.floor(t));
        const dx = lerp(route[k]![0], route[k + 1]![0], t - k), dz = lerp(route[k]![1], route[k + 1]![1], t - k);
        const size = t > travelled - 0.05 ? 0.0001 : i % PER ? 0.045 : 0.13;
        place(dots, i, dx, BASE + surface(dx, dz, shift).loss * RISE + 0.02, dz, size);
      }

      // Which reading is current: one per landing on the old ground, then one per landing on the new.
      const reading = shift > 0.5 ? pathA.length + Math.round(hopsB) : Math.round(hopsA);
      const measured = range(p, 0.2, 0.27) * (1 - range(p, 0.38, 0.42) * (1 - range(p, 0.6, 0.65)));
      const near = range(p, 0.38, 0.46) * (1 - range(p, 0.59, 0.64));
      readings.forEach(({ chance, height }, i) => {
        chance.visible = i === reading;
        height.visible = i === reading && measured > 0.01;
        if (!chance.visible) return;
        const scale = lerp(1, 0.62, near);
        const image = (chance.material.map!.image as HTMLCanvasElement);
        chance.scale.set(0.92 * scale * image.width / image.height, 0.92 * scale, 1);
        chance.position.set(x, marble.position.y + lerp(1.28, 1.25, near), z);
        height.position.set(POST.x + 0.15, y - 0.36, POST.z);
        height.material.opacity = measured;
      });
      caption.position.set(x + 0.7, marble.position.y + 0.6, z);
      caption.material.opacity = 1 - range(p, 0.36, 0.4) + range(p, 0.6, 0.64);

      origin.set(POST.x, y, POST.z);
      tip.set(x, y, z);
      level.visible = measured > 0.01;
      level.position.copy(origin).lerp(tip, measured * 0.5);
      level.scale.z = origin.distanceTo(tip) * measured + 0.001;
      level.lookAt(tip);
      level.material.opacity = 0.85;

      const feel = range(p, 0.42, 0.49) * (1 - range(p, 0.6, 0.63));
      const pick = range(p, 0.45, 0.49);
      spokes.visible = arrow.visible = feel > 0;
      for (let i = 0; i < SPOKES && feel > 0; i++) {
        const angle = down + (i / SPOKES) * Math.PI * 2;
        const fall = Math.cos(angle - down); // 1 straight downhill, -1 straight up
        const length = (0.34 + Math.max(0, fall) ** 2 * lerp(0.35, i ? 0.35 : 0.95, pick)) * feel;
        const point = (d: number, out: THREE.Vector3) => {
          const px = startX + Math.cos(angle) * d, pz = startZ + Math.sin(angle) * d;
          return out.set(px, BASE + surface(px, pz, 0).loss * RISE + 0.05, pz);
        };
        point(0.24, origin);
        point(0.24 + length, tip);
        spoke.position.copy(origin).add(tip).multiplyScalar(0.5);
        spoke.lookAt(tip);
        spoke.scale.set(i ? 0.028 : lerp(0.028, 0.06, pick), 0.02, origin.distanceTo(tip));
        spoke.updateMatrix();
        spokes.setMatrixAt(i, spoke.matrix);
        spokes.setColorAt(i, tint.copy(colors.muted).lerp(accent, i ? Math.max(0, fall) * (1 - pick * 0.75) : 1));
        if (!i) {
          arrow.position.copy(tip);
          arrow.lookAt(spoke.position.lerp(tip, 3));
          arrow.scale.setScalar(Math.max(0.001, pick * feel));
        }
      }
      spokes.instanceMatrix.needsUpdate = true;
      if (spokes.instanceColor) spokes.instanceColor.needsUpdate = true;

      film(camera, SHOTS, frame);
    },
  };
};

export default create;
