import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { lerp, range, textPlane, type TextOptions } from '../../engine/helpers';
import type { Frame, SceneContext } from '../../engine/types';

export function materials({ accent }: SceneContext) {
  const physical = (color: THREE.ColorRepresentation, roughness: number, clearcoat: number) =>
    new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, clearcoatRoughness: 0.3 });
  const signal = physical(accent, 0.4, 0.35);
  signal.emissive.copy(accent);
  signal.emissiveIntensity = 0.2;
  return { paper: physical('#DCE6E1', 0.45, 0.5), casing: physical('#174753', 0.85, 0), glaze: physical('#2F6B78', 0.42, 0.5), signal };
}

export function block(size: [number, number, number], material: THREE.Material, radius = 0.06) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, radius), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A slab with left-aligned lines of text printed on its front. */
export function card(width: number, height: number, lines: (TextOptions & { text: string; y?: number; x?: number })[], material: THREE.Material, depth = 0.12) {
  const group = new THREE.Group();
  group.add(block([width, height, depth], material, Math.min(depth / 2, 0.06)));
  for (const { text, x = 0.2, y = 0, ...options } of lines) {
    const print = textPlane(text, options);
    print.position.set(-width / 2 + x + print.geometry.parameters.width / 2, y, depth / 2 + 0.004);
    group.add(print);
  }
  return group;
}

/** Camera positions. Each is reached at `at`, after moving since `from`. Angles in radians round `look`. */
export interface Shot { from: number; at: number; look: [number, number, number]; turn: number; rise: number; far: number }

const look = new THREE.Vector3();
export function film(camera: THREE.PerspectiveCamera, shots: Shot[], { progress, pointer }: Frame) {
  const mix = (pick: (s: Shot) => number) =>
    shots.slice(1).reduce((value, s) => lerp(value, pick(s), range(progress, s.from, s.at)), pick(shots[0]!));
  const turn = mix((s) => s.turn) + pointer.x * 0.05;
  const rise = mix((s) => s.rise) - pointer.y * 0.03;
  const far = mix((s) => s.far);
  look.set(mix((s) => s.look[0]), mix((s) => s.look[1]), mix((s) => s.look[2]));
  camera.position.set(
    look.x + Math.sin(turn) * Math.cos(rise) * far,
    look.y + Math.sin(rise) * far,
    look.z + Math.cos(turn) * Math.cos(rise) * far,
  );
  camera.lookAt(look);
}
