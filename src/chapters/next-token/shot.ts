import * as THREE from 'three';
import { lerp, range } from '../../engine/helpers';
import type { Frame } from '../../engine/types';

/** Arrive at this view when progress reaches `at`: angle round, angle up, distance, and the point looked at. */
export type Shot = [at: number, around: number, up: number, distance: number, x: number, y: number, z: number];

const look = new THREE.Vector3();

/** Moves the camera between shots. Two equal shots in a row hold it still. */
export function shoot(camera: THREE.PerspectiveCamera, shots: Shot[], { progress, pointer }: Frame) {
  const next = shots.findIndex(([at]) => at > progress);
  const b = shots[next < 0 ? shots.length - 1 : next]!;
  const a = next > 0 ? shots[next - 1]! : b;
  const t = a === b ? 1 : range(progress, a[0], b[0]);
  const [, around, up, distance, x, y, z] = a.map((value, i) => lerp(value, b[i]!, t)) as Shot;
  const angle = around + pointer.x * 0.05;
  const rise = up - pointer.y * 0.03;
  look.set(x, y, z);
  camera.position.set(
    x + Math.sin(angle) * Math.cos(rise) * distance,
    y + Math.sin(rise) * distance,
    z + Math.cos(angle) * Math.cos(rise) * distance,
  );
  camera.lookAt(look);
}
