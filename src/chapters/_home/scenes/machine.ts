import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxes, label, lerp, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// The whole site as one machine. A cut-away ceramic sphere holds four yellow parts (chapters 1-4).
// Four pink rings (chapters 5-8) lie in the floor beneath it, then rise and run around it.
// At the end all eight are laid out like parts on a workshop floor.

/** ?poster=0.4 picks another moment; posters.mjs next to this folder uses it for the still pictures. */
export const posterProgress = Number(new URLSearchParams(location.search).get('poster') ?? 0.115);

const FLOOR = -2.75;
const R = 2;
const TAU = Math.PI * 2;
const NAMES = ['Next token', 'Tokens', 'Attention', 'Training', 'Agent loop', 'Tools', 'Patterns', 'Build it'];

// --- turned parts: every profile runs anticlockwise in (radius, y) ---

/** Rectangle from r0 to r1 and y0 to y1 with rounded corners, ready to spin round the axis. */
function profile(r0: number, r1: number, y0: number, y1: number, round = 0.04) {
  const points: THREE.Vector2[] = [];
  const corner = (x: number, y: number, from: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = from + (i / 4) * (Math.PI / 2);
      points.push(new THREE.Vector2(x + Math.cos(a) * round, y + Math.sin(a) * round));
    }
  };
  points.push(new THREE.Vector2(r0 ? (r0 + r1) / 2 : 0, y0));
  corner(r1 - round, y0 + round, -Math.PI / 2);
  corner(r1 - round, y1 - round, 0);
  if (r0) {
    corner(r0 + round, y1 - round, Math.PI / 2);
    corner(r0 + round, y0 + round, Math.PI);
    points.push(points[0]!.clone());
  } else points.push(new THREE.Vector2(0, y1));
  return points;
}

/** The two flat faces left where a turned part is cut. */
function cutFaces(points: THREE.Vector2[], start: number, length: number) {
  const face = (angle: number) => new THREE.ShapeGeometry(new THREE.Shape(points)).rotateY(angle - Math.PI / 2);
  return mergeGeometries([face(start), face(start + length)]);
}

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, quality } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7.5 });
  const around = quality === 'high' ? 96 : 56;

  const coat = (color: THREE.ColorRepresentation, glow = 0, side: THREE.Side = THREE.FrontSide) => new THREE.MeshPhysicalMaterial({
    color, side, emissive: color, emissiveIntensity: glow, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.28,
  });
  const ceramic = coat('#DCE6E1');
  const lining = coat('#123F4B');
  const yellow = coat(colors.genai, 0.2);
  const amber = coat('#C07A12', 0.12);
  const painted = coat(colors.genai, 0.3, THREE.DoubleSide);
  const pink = coat(colors.agentic, 0.16);
  const rose = coat('#B5466F', 0.12, THREE.DoubleSide);

  const solid = (geometry: THREE.BufferGeometry, material: THREE.Material, y = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const turned = (points: THREE.Vector2[], material: THREE.Material, start = 0, length = TAU) =>
    solid(new THREE.LatheGeometry(points, Math.ceil((around * length) / TAU), start, length), material);
  const dummy = new THREE.Object3D();
  const set = (mesh: THREE.InstancedMesh, i: number, angle: number, r: number, y: number, scale: [number, number, number]) => {
    dummy.position.set(Math.sin(angle) * r, y, Math.cos(angle) * r);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(...scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };

  // --- casing: a hollow sphere in four slices, with a wedge cut out and the cut painted ---
  const CUT = 1.75;
  const shells = [1, 0, -1, -2].map((low) => {
    const inner = R - 0.2;
    const arc = (radius: number, from: number, to: number) => Array.from({ length: 15 }, (_, i) => {
      const a = lerp(Math.asin(THREE.MathUtils.clamp(from / radius, -1, 1)), Math.asin(THREE.MathUtils.clamp(to / radius, -1, 1)), i / 14);
      return new THREE.Vector2(Math.max(0, Math.cos(a) * radius), Math.sin(a) * radius - low - 0.5);
    });
    const outside = arc(R, low + 0.018, low + 0.982);
    const inside = arc(inner, low + 0.982, low + 0.018);
    // Repeated points keep the edges sharp.
    const skin = [inside.at(-1)!, outside[0]!, ...outside, outside.at(-1)!, inside[0]!];
    const group = new THREE.Group();
    group.add(
      turned(skin, ceramic, CUT / 2, TAU - CUT),
      turned(inside, lining, CUT / 2, TAU - CUT),
      solid(cutFaces([...outside, ...inside], CUT / 2, TAU - CUT), painted),
    );
    return group;
  });
  // Gauge marks round the equator.
  const marks = boxes(56, lining, [0.022, 0.12, 0.02], 0.005);
  for (let i = 0; i < 56; i++) set(marks, i, lerp(CUT / 2 + 0.06, TAU - CUT / 2 - 0.06, i / 55), R - 0.004, i % 5 ? -0.41 : -0.36, [1, i % 5 ? 0.7 : 1.7, 1]);
  shells[1]!.add(marks);

  // --- 1: a ranked guess. One bar stands well above the rest. ---
  const guess = new THREE.Group();
  const bars = boxes(20, yellow, [0.2, 1, 0.2], 0.03);
  for (let i = 0; i < 20; i++) {
    const h = i ? 0.44 * Math.exp(-i / 7) + 0.05 : 0.001;
    set(bars, i, i * 2.4, 0.245 * Math.sqrt(i), -0.3 + h / 2, [1, h, 1]);
  }
  const winner = boxes(1, ceramic, [0.24, 0.5, 0.24], 0.03);
  set(winner, 0, 0, 0, -0.04, [1, 1, 1]);
  guess.add(turned(profile(0, 1.36, -0.42, -0.3), amber), bars, winner);

  // --- 2: tokens, set side by side ---
  const tokens = new THREE.Group();
  const outer = boxes(18, yellow, [0.35, 0.5, 0.32], 0.05);
  const middle = boxes(10, yellow, [0.35, 0.5, 0.3], 0.05);
  for (let i = 0; i < 18; i++) set(outer, i, (i / 18) * TAU, 1.16, -0.07 + (i % 3) * 0.06, [1, 0.9 + (i % 3) * 0.2, 1]);
  for (let i = 0; i < 10; i++) set(middle, i, (i / 10) * TAU, 0.7, -0.12 + (i % 2) * 0.07, [1, 0.8 + (i % 2) * 0.28, 1]);
  tokens.add(turned(profile(0, 1.38, -0.42, -0.3), amber), outer, middle, turned(profile(0, 0.36, -0.34, 0.24), ceramic));

  // --- 3: attention. Every bead is wired to others, some more heavily. ---
  const attention = new THREE.Group();
  const BEADS = 10;
  const bead = (i: number) => new THREE.Vector3(Math.sin((i / BEADS) * TAU) * 1.14, -0.14, Math.cos((i / BEADS) * TAU) * 1.14);
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 24, 16), ceramic, BEADS);
  for (let i = 0; i < BEADS; i++) beads.setMatrixAt(i, new THREE.Matrix4().setPosition(bead(i)));
  beads.castShadow = true;
  const wires = [[0, 4, 5], [0, 6, 2], [1, 5, 2], [2, 7, 4], [3, 8, 1.6], [4, 9, 2.4], [1, 8, 4], [6, 9, 3], [2, 5, 1.6], [3, 7, 3]].map(([a, b, weight]) => {
    const from = bead(a!), to = bead(b!);
    const top = from.clone().add(to).multiplyScalar(0.5).setY(0.75);
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, top, to), 28, weight! * 0.011, 8);
  });
  attention.add(turned(profile(0, 1.38, -0.42, -0.32), amber), beads, solid(mergeGeometries(wires), yellow));

  // --- 4: training. A stepped bowl, and a ball that works its way to the bottom. ---
  const training = new THREE.Group();
  const EDGE = [1.4, 1.16, 0.92, 0.68, 0.44, 0];
  const LEVEL = [0.4, 0.2, 0.05, -0.06, -0.14];
  LEVEL.forEach((y, i) => training.add(turned(profile(EDGE[i + 1]!, EDGE[i]!, y - (i ? 0.2 : 0.14), y, 0.03), i % 2 ? amber : yellow)));
  const ball = solid(new THREE.SphereGeometry(0.17, 28, 20), ceramic);
  training.add(ball);

  // --- 5: the agent loop. A carriage goes round three stops. ---
  const loop = new THREE.Group();
  const carriage = new THREE.Group();
  carriage.add(solid(new THREE.SphereGeometry(0.27, 28, 20).translate(0, 0.1, 2.35), ceramic));
  loop.add(turned(profile(2.2, 2.5, -0.1, 0.06), pink), carriage);
  for (let i = 0; i < 3; i++) {
    const stop = solid(new THREE.CylinderGeometry(0.27, 0.27, 0.26, 28), rose);
    stop.position.set(Math.sin((i / 3) * TAU) * 2.35, 0, Math.cos((i / 3) * TAU) * 2.35);
    loop.add(stop);
  }

  // --- 6: tools, each a different shape, on one rack ---
  const tools = new THREE.Group();
  tools.add(turned(profile(2.58, 2.92, -0.1, 0.04), rose));
  const shapes = [
    new THREE.CylinderGeometry(0.13, 0.13, 0.36, 24), new THREE.BoxGeometry(0.26, 0.3, 0.26),
    new THREE.ConeGeometry(0.17, 0.4, 28), new THREE.TorusGeometry(0.15, 0.055, 12, 28),
    new THREE.SphereGeometry(0.17, 24, 16), new THREE.CylinderGeometry(0.17, 0.17, 0.34, 6),
  ];
  const rack = mergeGeometries([...shapes, ...shapes.map((s) => s.clone())].map((shape, i) => {
    const a = (i / 12) * TAU;
    return shape.scale(1.35, 1.2, 1.35).rotateY(a).translate(Math.sin(a) * 2.75, 0.22, Math.cos(a) * 2.75);
  }));
  shapes.forEach((s) => s.dispose());
  tools.add(solid(rack, pink));

  // --- 7: five patterns, five sections ---
  const patterns = new THREE.Group();
  const section = profile(3, 3.32, -0.1, 0.1);
  for (let i = 0; i < 5; i++) {
    const start = (i / 5) * TAU, length = TAU / 5 - 0.16;
    const pegs = boxes(i + 1, ceramic, [0.19, 0.16, 0.19], 0.03);
    for (let k = 0; k <= i; k++) set(pegs, k, start + length / 2 + (k - i / 2) * 0.13, 3.16, 0.13, [1, 1, 1]);
    patterns.add(turned(section, pink, start, length), solid(cutFaces(section, start, length), rose), pegs);
  }

  // --- 8: the frame you build yourself, with one big approve button ---
  const frame = new THREE.Group();
  frame.add(turned(profile(3.4, 3.74, -0.1, 0.08), ceramic));
  const button = solid(new THREE.CylinderGeometry(0.32, 0.34, 0.26, 36), pink);
  button.position.set(0, 0.16, 3.57);
  const plate = solid(new THREE.CylinderGeometry(0.46, 0.46, 0.2, 36), rose);
  plate.position.set(0, 0, 3.57);
  const joints = boxes(3, rose, [0.6, 0.3, 0.46], 0.05);
  for (let i = 0; i < 3; i++) set(joints, i, ((i + 1) / 4) * TAU, 3.57, 0, [1, 1, 1]);
  frame.add(button, plate, joints);

  // --- the stand ---
  const stand = turned([[0, 0], [1.25, 0], [1.25, 0], [1.25, 0.14], [1.2, 0.18], [0.75, 0.24], [0.58, 0.5], [0.72, 0.95], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)), lining);
  scene.add(stand);

  // Light from inside the casing, so the cut glows a little.
  const lamp = new THREE.PointLight(colors.genai, 9, 5, 1.6);
  scene.add(lamp);

  // --- where everything goes: whole, model open, model inside its agent, laid out ---
  interface Pose { at: THREE.Vector3; turn: THREE.Quaternion; size: number }
  const pose = (x: number, y: number, z: number, turn = new THREE.Quaternion(), size = 1): Pose => ({ at: new THREE.Vector3(x, y, z), turn, size });
  const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const tilt = euler(0.12, 0.3, -0.26);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(tilt);
  const along = (d: number, lift: number, x = 0, z = 0, turn = tilt, size = 1) => pose(up.x * d + x, up.y * d + lift, up.z * d + z, turn, size);
  const COLUMN = 2.3;
  const column = (i: number) => (i - 1.5) * COLUMN;
  const HIGH = 0.95; // centre of the machine once the rings are up

  const parts = [guess, tokens, attention, training];
  const rings = [loop, tools, patterns, frame];
  const RING_R = [2.5, 2.92, 3.32, 3.78];
  const RING_TILT = [euler(0.5, 0, 0.5), euler(-0.35, 0, -0.75), euler(0.95, 0, -0.2), euler(0.2, 0.5, 0.28)];
  const items = [
    ...shells.map((node, i) => ({
      node, late: i * 0.008, poses: [
        along(1.5 - i, 0), along((1.5 - i) * 1.62, 0.55, 1.5, -2.3, tilt.clone().multiply(euler(0, -0.93, 0))),
        along(1.5 - i, HIGH), pose(column(i), FLOOR + 0.27, -2.75, euler(i === 3 ? Math.PI : 0, 0.2, 0), 0.5),
      ],
    })),
    ...parts.map((node, i) => ({
      node, late: i * 0.012, poses: [
        along(1.5 - i, 0), along((1.5 - i) * 1.62, 0.55, -0.55, 0.5),
        along(1.5 - i, HIGH), pose(column(i), FLOOR + 0.3, -0.35, euler(0, 0, 0), 0.68),
      ],
    })),
    ...rings.map((node, i) => ({
      node, late: i * 0.014, poses: [
        pose(0, FLOOR + 0.1, 0), pose(0, FLOOR + 0.1, 0),
        pose(0, HIGH, 0, RING_TILT[i]), pose(column(i), FLOOR + 0.08, 2.35, euler(0, 0, 0), 0.98 / RING_R[i]!),
      ],
    })),
  ];
  scene.add(...items.map(({ node }) => node));

  const tags = NAMES.map((name, i) => {
    const color = i < 4 ? colors.genai : colors.agentic;
    const tag = label(`${i + 1}  ${name}`, { size: 0.4, color, weight: 700 });
    tag.position.set(column(i % 4), FLOOR + 0.1, i < 4 ? 0.98 : 3.68);
    scene.add(tag);
    return tag;
  });

  const spin = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3();

  return {
    update({ progress: p, time, pointer }) {
      const open = range(p, 0.23, 0.36);
      const join = range(p, 0.5, 0.66);
      const lay = range(p, 0.75, 0.9);

      for (const { node, late, poses } of items) {
        const ring = rings.includes(node);
        const a = range(p, 0.23 + late, 0.34 + late);
        const b = ring ? range(p, 0.55 + late, 0.67 + late) : range(p, 0.49 + late, 0.58 + late);
        const c = range(p, 0.75 + late, 0.87 + late);
        // The casing turns its opening towards the parts before it leaves, and after it is back, so nothing cuts through.
        const shell = shells.includes(node);
        const turnA = shell ? range(p, 0.18, 0.25) : a;
        const turnB = shell ? range(p, 0.58, 0.64) : b;
        const [whole, opened, agent, laid] = poses as [Pose, Pose, Pose, Pose];
        node.position.copy(whole.at).lerp(opened.at, a).lerp(agent.at, b).lerp(laid.at, c);
        node.position.y += Math.sin(c * Math.PI) * 1.2; // over the others, not through them
        node.quaternion.copy(whole.turn).slerp(opened.turn, turnA).slerp(agent.turn, turnB).slerp(laid.turn, c);
        node.scale.setScalar(lerp(1, laid.size, c));
      }

      // Idle: the parts turn slowly in place, the carriage keeps going round.
      parts.forEach((part, i) => part.quaternion.multiply(spin.setFromAxisAngle(Y, (i % 2 ? -1 : 1) * (time * 0.12 + p * 3))));
      rings.forEach((ring, i) => ring.quaternion.multiply(spin.setFromAxisAngle(Y, (i % 2 ? -1 : 1) * (time * 0.05 + p * 2) * (1 - lay))));
      carriage.rotation.y = time * 0.5 + p * 9;

      const roll = range(p, 0.3, 0.46);
      const r = lerp(1.26, 0, roll);
      const step = r / 0.24;
      const k = Math.min(3.999, Math.max(0, 5.25 - step - 0.25));
      const below = Math.floor(k);
      ball.position.set(Math.sin(roll * 11) * r, lerp(LEVEL[below]!, LEVEL[below + 1]!, range(k - below, 0.3, 0.7)) + 0.17, Math.cos(roll * 11) * r);

      stand.position.y = FLOOR - range(p, 0.48, 0.58) * 1.1;
      lamp.position.set(0, lerp(lerp(0, 0.55, open), HIGH, join), lerp(0.4, 1.4, open * (1 - join)));
      lamp.intensity = 9 * (1 - lay);
      tags.forEach((tag, i) => {
        tag.material.opacity = range(p, 0.87 + i * 0.005, 0.9 + i * 0.005);
        tag.visible = tag.material.opacity > 0;
      });

      // Camera: close and low, round the opened stack, back for the rings, then up over the bench.
      const angle = lerp(lerp(lerp(-0.42 + p * 1.6, 0.3, open), -0.3, join), 0, lay) + pointer.x * 0.06;
      const rising = lerp(lerp(lerp(0.3, 0.36, open), 0.3, join), 1.2, lay) - pointer.y * 0.04;
      const distance = lerp(lerp(lerp(14.7, 17, open), 17.2, join), 18.6, lay);
      look.set(0, lerp(lerp(lerp(-0.72, 0.25, open), HIGH - 0.1, join), FLOOR, lay), lerp(0, 0.25, lay));
      camera.position.set(
        Math.sin(angle) * Math.cos(rising) * distance,
        look.y + Math.sin(rising) * distance,
        look.z + Math.cos(angle) * Math.cos(rising) * distance,
      );
      camera.lookAt(look);
    },
  };
};

export default create;
