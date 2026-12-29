import * as THREE from 'three';
import { clamp01, ease, lerp } from '../../engine/helpers';
import type { Frame, SceneContext } from '../../engine/types';

/** Progress, then angle round the subject, height angle, distance, and the point looked at. */
export type Shot = [at: number, angle: number, rise: number, distance: number, x: number, y: number, z: number];

/** Moves the camera through `shots`, resting at each. Two equal shots in a row hold it still. */
export function film(camera: THREE.PerspectiveCamera, shots: Shot[], { progress, pointer }: Frame) {
  let i = 0;
  while (i < shots.length - 2 && progress > shots[i + 1]![0]) i++;
  const a = shots[i]!, b = shots[i + 1]!;
  const t = ease(clamp01((progress - a[0]) / (b[0] - a[0])));
  const [, angle, rise, distance, x, y, z] = a.map((v, k) => lerp(v, b[k]!, t)) as Shot;
  const turn = angle + pointer.x * 0.05;
  const lift = rise - pointer.y * 0.03;
  camera.position.set(x + Math.sin(turn) * Math.cos(lift) * distance, y + Math.sin(lift) * distance, z + Math.cos(turn) * Math.cos(lift) * distance);
  camera.lookAt(x, y, z);
}

export const finishes = ({ accent }: SceneContext) => ({
  ceramic: new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
  lit: new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.22, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
  glaze: new THREE.MeshPhysicalMaterial({ color: '#2F6B78', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  casing: new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.45 }),
});

export function solid(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Text that nothing in the scene may cover, on a dark backing so it reads over busy ground. */
export function onTop<T extends THREE.Sprite>(sprite: T, backing?: THREE.ColorRepresentation) {
  sprite.material.depthTest = false;
  sprite.renderOrder = 10;
  if (backing !== undefined) {
    const map = sprite.material.map!;
    const canvas = map.image as HTMLCanvasElement;
    const pad = canvas.height * 0.22;
    const plate = document.createElement('canvas');
    plate.width = canvas.width + pad * 2;
    plate.height = canvas.height;
    const g = plate.getContext('2d')!;
    g.fillStyle = `#${new THREE.Color(backing).getHexString()}`;
    g.globalAlpha = 0.86;
    g.roundRect(0, 0, plate.width, plate.height, pad * 0.6);
    g.fill();
    g.globalAlpha = 1;
    g.drawImage(canvas, pad, 0);
    map.image = plate;
    sprite.scale.x *= plate.width / canvas.width;
  }
  return sprite;
}
