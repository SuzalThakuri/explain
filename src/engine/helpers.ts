import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneContext } from './types';

// --- motion ---------------------------------------------------------------

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Gentle at both ends. */
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Eased 0..1 while `x` goes from `from` to `to`; holds at the ends. `range(progress, 0.25, 0.4)` */
export const range = (x: number, from: number, to: number) => ease(clamp01((x - from) / (to - from)));

// --- text -----------------------------------------------------------------

export interface TextOptions {
  /** Line height in world units. Default 0.4. */
  size?: number;
  color?: THREE.ColorRepresentation;
  weight?: number;
  /** 'body' is Atkinson Hyperlegible, 'display' is Anybody. */
  font?: 'body' | 'display';
}

const TEXT_PX = 160;
function textMap(text: string, { size = 0.4, color = '#E9F1EC', weight = 600, font = 'body' }: TextOptions) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const face = `${weight} ${TEXT_PX * 0.76}px "${font === 'body' ? 'Atkinson Hyperlegible Next Variable' : 'Anybody Variable'}", sans-serif`;
  g.font = face;
  canvas.width = Math.ceil(g.measureText(text).width);
  canvas.height = TEXT_PX;
  g.font = face; // resizing resets the context
  g.textBaseline = 'alphabetic';
  g.fillStyle = `#${new THREE.Color(color).getHexString()}`;
  g.fillText(text, 0, TEXT_PX * 0.74);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { map, width: (canvas.width / TEXT_PX) * size, height: size };
}

/** Text that always faces the camera. Set `.center` to (0, .5) or (1, .5) to align left or right; fade with `.material.opacity`. */
export function label(text: string, options: TextOptions = {}) {
  const { map, width, height } = textMap(text, options);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
  sprite.scale.set(width, height, 1);
  return sprite;
}

/** Text printed flat on a surface. Faces +z; its width is `.geometry.parameters.width`. */
export function textPlane(text: string, options: TextOptions = {}) {
  const { map, width, height } = textMap(text, options);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
}

// --- many small things ----------------------------------------------------

/** `count` rounded boxes in one draw call. Position each with `place`. */
export function boxes(count: number, material: THREE.Material, size: [number, number, number] = [1, 1, 1], radius = 0.04) {
  const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(...size, 2, radius), material, count);
  mesh.frustumCulled = false; // instances move, the cached bounds don't
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const dummy = new THREE.Object3D();
/** Set one instance. Safe to call for every instance on every frame. */
export function place(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, scale: number | [number, number, number] = 1, color?: THREE.Color) {
  dummy.position.set(x, y, z);
  if (typeof scale === 'number') dummy.scale.setScalar(scale); else dummy.scale.set(...scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
  if (color) {
    mesh.setColorAt(i, color);
    mesh.instanceColor!.needsUpdate = true;
  }
}

/** Round dots. `positions` is x,y,z triples; edit `.geometry.attributes.position` and set needsUpdate to move them. */
export function points(positions: Float32Array, { size = 0.08, color = '#9DB8B8' as THREE.ColorRepresentation } = {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ size, color, transparent: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a *= 1.0 - smoothstep(0.4, 0.5, length(gl_PointCoord - 0.5));\n#include <opaque_fragment>',
    );
  };
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** A thin tube from a to b, bowed by `bow`. `curve.draw(t)` reveals it from a (0) to b (1); `curve.path.getPoint(t)` rides it. */
export function curve(a: THREE.Vector3, b: THREE.Vector3, material: THREE.Material, bow = new THREE.Vector3(0, 1, 0), radius = 0.015) {
  const path = new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).add(bow), b);
  const geometry = new THREE.TubeGeometry(path, 48, radius, 6);
  const mesh = new THREE.Mesh(geometry, material);
  const segment = geometry.index!.count / 48;
  return Object.assign(mesh, {
    path,
    draw(t: number) {
      mesh.visible = t > 0;
      geometry.setDrawRange(0, Math.round(clamp01(t) * 48) * segment);
    },
  });
}

// --- set ------------------------------------------------------------------

/** Key light with soft shadows, a cool rim from behind, and a floor that fades into the page. `radius` covers your subject. */
export function studio({ scene, colors, quality }: SceneContext, { floor = -2, radius = 7 } = {}) {
  const key = new THREE.DirectionalLight('#FFF1DC', 3.4);
  key.position.set(-radius * 0.55, radius * 1.15, radius * 1.15);
  if (quality === 'high') {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.blurSamples = 12;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.5, far: radius * 4 });
  }
  const rim = new THREE.DirectionalLight('#8FD6E0', 1.6);
  rim.position.set(radius * 0.7, radius * 0.5, -radius);

  // Fades to the page colour in the shader, after lighting, so it can be dithered. A texture or alpha fade shows rings.
  const material = new THREE.MeshStandardMaterial({ color: colors.surface, roughness: 0.85, envMapIntensity: 0.45, dithering: true });
  material.defines!.USE_UV = '';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pageColor = { value: colors.ground.clone().convertLinearToSRGB() };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 pageColor;\nvoid main() {')
      .replace('#include <dithering_fragment>', `
        gl_FragColor.rgb = mix(pageColor, gl_FragColor.rgb, pow(1.0 - smoothstep(0.0, 0.5, length(vUv - 0.5)), 1.3));
        #include <dithering_fragment>`);
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(radius * 1.8, 64), material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = floor;
  ground.receiveShadow = true;
  scene.add(key, rim, ground);
  return { key, rim, ground };
}
