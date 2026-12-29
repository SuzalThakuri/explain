import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { label, lerp, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// From above, a task goes round in a circle. From the side, every lap sits on the last one:
// the circuit is a coil, and the plaques it leaves behind are the growing record.
// The umbrella run is invented.
const R = 2.05;
const PITCH = 1.42;
const FLOOR = -0.75;
const LAPS = 3;
const ACT = 1 / 3;
const OBSERVE = 2 / 3;
// [laps travelled, side, words, look]
const PLAQUES = [
  [0, -1, 'Read calendar', 'ask'], [OBSERVE, 1, '17:00, Oslo', 'result'],
  [1, -1, 'Get forecast', 'ask'], [1 + OBSERVE, 1, 'Error: bad time', 'error'],
  [2, -1, 'Fix time, retry', 'ask'], [2 + OBSERVE, 1, 'Rain, 80%', 'result'],
] as const;

export const posterProgress = 0.97;

/** Where the task is after `u` laps. Decide is front left, act is at the back, observe is front right. */
function at(u: number, target = new THREE.Vector3()) {
  const angle = -Math.PI / 3 - u * Math.PI * 2;
  // The failed call leaves a buckled stretch of track between act and observe.
  const f = (u - 1 - ACT - 0.05) / 0.24;
  const buckle = f > 0 && f < 1 ? Math.sin(f * Math.PI * 7) * Math.sin(f * Math.PI) * 0.2 : 0;
  return target.set(Math.sin(angle) * (R + buckle * 0.6), u * PITCH + buckle, Math.cos(angle) * (R + buckle * 0.6));
}
class Coil extends THREE.Curve<THREE.Vector3> {
  override getPoint(t: number, target?: THREE.Vector3) { return at(t * LAPS, target); }
}

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7 });
  const solid = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const gloss = (color: THREE.ColorRepresentation) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const pink = gloss(accent);
  const cream = gloss('#DCE6E1');
  const teal = gloss('#3F8795');
  const yellow = gloss(colors.genai);

  // --- base plate with the plain circle people expect ---
  const base = solid(new THREE.CylinderGeometry(R + 0.75, R + 0.85, 0.3, 96), new THREE.MeshStandardMaterial({ color: '#174753', roughness: 0.75, envMapIntensity: 0.45 }));
  base.position.y = FLOOR + 0.15;
  const groove = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 12, 128), new THREE.MeshBasicMaterial({ color: '#03141A' }));
  groove.rotation.x = Math.PI / 2;
  groove.scale.z = 0.2;
  groove.position.y = FLOOR + 0.3;
  scene.add(base, groove);

  // --- three stations: posts that rise with the coil ---
  const stations = ([['Decide', 0, pink], ['Act', ACT, teal], ['Observe', OBSERVE, cream]] as const).map(([name, u, material]) => {
    const foot = at(u).setY(0).multiplyScalar((R + 0.3) / R).setY(FLOOR + 0.3); // just outside the track
    const post = solid(new THREE.CylinderGeometry(0.11, 0.11, 1, 24).translate(0, 0.5, 0), material);
    const collar = solid(new THREE.CylinderGeometry(0.34, 0.38, 0.2, 40), material);
    post.position.copy(foot);
    collar.position.copy(foot);
    const title = label(name, { size: 0.62, font: 'display', weight: 700, color: colors.text });
    title.center.set(name === 'Act' ? 0.5 : name === 'Decide' ? 1 : 0, 0.5);
    scene.add(post, collar, title);
    return { post, title, foot, u };
  });

  // --- the coil. Colour says who made each stretch: request, machine, result read back in. ---
  const SEGMENTS = LAPS * 150;
  const geometry = new THREE.TubeGeometry(new Coil(), SEGMENTS, 0.085, 12);
  const tint = new Float32Array(geometry.attributes.position!.count * 3);
  for (let i = 0; i <= SEGMENTS; i++) {
    const part = ((i / SEGMENTS) * LAPS) % 1;
    const color = part < ACT ? accent : part < OBSERVE ? teal.color : cream.color;
    for (let j = 0; j <= 12; j++) color.toArray(tint, (i * 13 + j) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  const coil = solid(geometry, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.5 }));
  const PER_SEGMENT = 12 * 6;
  scene.add(coil);

  // --- the task itself ---
  const task = solid(new THREE.SphereGeometry(0.27, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', emissive: '#FFFFFF', emissiveIntensity: 0.25, roughness: 0.25, clearcoat: 1 }));
  const goal = label('Umbrella at 5 pm?', { size: 0.5 });
  scene.add(task, goal);

  // --- plaques left behind at each stop ---
  const plate = new RoundedBoxGeometry(2.6, 0.64, 0.16, 3, 0.07);
  const plaques = PLAQUES.map(([u, side, words, look]) => {
    const group = new THREE.Group();
    const print = textPlane(words, { size: 0.42, color: colors.ground, weight: 650 });
    print.position.z = 0.083;
    group.add(solid(plate, look === 'ask' ? pink : look === 'error' ? yellow : cream), print);
    const p = at(u);
    group.position.copy(p);
    scene.add(group);
    return { group, u, side, look, x: p.x + side * 1.72 };
  });

  // --- the way out ---
  const answer = new THREE.Group();
  const answerPrint = textPlane('Yes, take one', { size: 0.66, color: colors.ground, weight: 700 });
  answerPrint.position.z = 0.113;
  answer.add(solid(new RoundedBoxGeometry(4.3, 0.98, 0.22, 3, 0.1), pink), answerPrint);
  const end = at(LAPS);
  const exit = new THREE.CubicBezierCurve3(end, end.clone().add(new THREE.Vector3(-0.5, 0.35, -0.9)), new THREE.Vector3(-1.2, end.y + 1.3, -0.9), new THREE.Vector3(0, end.y + 1.9, 0));
  const exitTrack = solid(new THREE.TubeGeometry(exit, 60, 0.085, 12), pink);
  scene.add(answer, exitTrack);

  const look = new THREE.Vector3();
  return {
    update({ progress: p, time, pointer }) {
      // Five steps, a fifth each: the circle, lap 1, lap 2 fails, lap 3 works, leave.
      const lap = (k: number, from: number) =>
        range(p, from, from + 0.045) * ACT + range(p, from + 0.05, from + 0.085) * (OBSERVE - ACT) + (k < 3 ? range(p, from + 0.16, from + 0.2) : range(p, from + 0.15, from + 0.2)) * ACT;
      const u = lap(1, 0.2) + lap(2, 0.4) + lap(3, 0.6);
      const leave = range(p, 0.83, 0.9);
      const arrive = range(p, 0.02, 0.1);

      geometry.setDrawRange(0, Math.floor((u / LAPS) * SEGMENTS) * PER_SEGMENT);
      coil.visible = u > 0;
      exitTrack.visible = leave > 0;
      exitTrack.geometry.setDrawRange(0, Math.floor(leave * 60) * PER_SEGMENT);

      if (leave > 0) exit.getPoint(leave, task.position); else at(u, task.position);
      task.position.x -= (1 - arrive) * 2.6;
      task.position.z += (1 - arrive) * 1.6;
      task.position.y += Math.sin(time * 1.6) * 0.025;
      task.scale.setScalar(Math.max(0.001, 1 - range(p, 0.88, 0.91)));
      goal.position.copy(task.position).add(look.set(0.3, 0, 2.75));
      goal.material.opacity = range(p, 0.03, 0.08) * (1 - range(p, 0.19, 0.22));
      goal.visible = goal.material.opacity > 0;

      const rise = u * PITCH;
      stations.forEach(({ post, title, foot }, i) => {
        const top = Math.max(0.35, rise + 0.95);
        post.scale.y = top - foot.y;
        const out = i === 0 ? -0.35 : i === 2 ? 0.35 : 0;
        title.position.set(foot.x + out, top + 0.2 + (i === 1 ? 0.15 : 0), foot.z);
        title.material.opacity = i === 1 ? 1 - range(p, 0.82, 0.86) : 1;
      });

      plaques.forEach(({ group, u: stop, side, look: kind, x }) => {
        const t = stop === 0 ? range(p, 0.185, 0.215) : range(u, stop - 0.05, stop);
        group.visible = t > 0;
        group.position.x = lerp(x - side * 1.2, x, t);
        group.scale.setScalar(Math.max(0.001, t));
        group.rotation.z = kind === 'error' ? -0.13 * t : 0;
      });
      const shown = range(p, 0.87, 0.93);
      answer.visible = shown > 0;
      answer.position.set(0, end.y + 2.05, 0.1);
      answer.scale.setScalar(Math.max(0.001, shown));

      // Camera: straight down on a circle, then down to the side, where the circle turns out to be a coil.
      const tilt = range(p, 0.17, 0.3);
      const side = range(p, 0.38, 0.5);
      const elevation = lerp(lerp(1.42, 0.55, tilt), 0.2, side) - pointer.y * 0.03;
      const around = lerp(0, -0.1, side) + pointer.x * 0.07;
      const distance = lerp(lerp(18.6, 20, tilt), 20.4, side);
      look.set(0, lerp(lerp(-0.4, 0.35, tilt), 2.6, side), 0);
      look.y = lerp(look.y, lerp(1.1, 2.6, range(p, 0.6, 0.72)), side);
      camera.position.set(
        Math.sin(around) * Math.cos(elevation) * distance,
        look.y + Math.sin(elevation) * distance,
        Math.cos(around) * Math.cos(elevation) * distance,
      );
      camera.lookAt(look);
    },
  };
};

export default create;
