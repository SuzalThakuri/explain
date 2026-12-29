import * as THREE from 'three';
import { boxes, clamp01, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// A pneumatic post on a socketed bench. Six identical model calls and one piece of ordinary code
// are lifted out, moved and re-piped into each of the five patterns, then one email is sent through.
// The email and the scores are made up.

type Spot = [x: number, z: number];
type Span = [from: number, to: number];
interface Pattern {
  /** Print names behind the parts, because a pipe leaves from the front. */
  behind?: boolean;
  ends: [string, string];
  /** Model number -> where it stands and what it is told to do. `enter`: when it leaves the shelf, if not at the start. */
  models: Record<number, { at: Spot; name: string; enter?: Span }>;
  code?: { at: Spot; name: string };
  /** Corner points on the bench. `grow`: when the pipe appears, if not at the start. */
  pipes: { through: Spot[]; grow?: Span }[];
  /** A capsule travelling a pipe. Capsules that move together need different numbers. */
  legs: { pipe: number; t: Span; capsule?: number }[];
  calls: { model: number; t: Span }[];
  /** When the code lets things pass. */
  opens?: Span;
  notes?: { text: string; at: Spot; t: Span }[];
}

const IN: Spot = [-4.55, 0];
const OUT: Spot = [4.55, 0];
const LANES = [-2.45, 0, 2.45];
/** Along the bench, across it at x, along again. */
const jog = (a: Spot, x: number, b: Spot): Spot[] => (a[1] === b[1] ? [a, b] : [a, [x, a[1]], [x, b[1]], b]);

const PATTERNS: Pattern[] = [
  { // chaining
    ends: ['Email', 'Reply'],
    models: { 0: { at: [-2.35, 0], name: 'Extract' }, 1: { at: [2.35, 0], name: 'Draft' } },
    code: { at: [0, 0], name: 'Gate' },
    pipes: [{ through: [IN, [-2.35, 0]] }, { through: [[-2.35, 0], [0, 0]] }, { through: [[0, 0], [2.35, 0]] }, { through: [[2.35, 0], OUT] }],
    legs: [{ pipe: 0, t: [0.22, 0.28] }, { pipe: 1, t: [0.33, 0.38] }, { pipe: 2, t: [0.43, 0.48] }, { pipe: 3, t: [0.53, 0.6] }],
    calls: [{ model: 0, t: [0.27, 0.33] }, { model: 1, t: [0.47, 0.53] }],
    opens: [0.38, 0.43],
  },
  { // routing
    ends: ['Email', 'Reply'],
    models: {
      0: { at: [-2.1, 0], name: 'Router' },
      1: { at: [1.4, LANES[0]!], name: 'Delivery' }, 2: { at: [1.4, LANES[1]!], name: 'Billing' }, 3: { at: [1.4, LANES[2]!], name: 'Damage' },
    },
    pipes: [
      { through: [IN, [-2.1, 0]] },
      ...LANES.map((z) => ({ through: jog([-2.1, 0], -0.4, [1.4, z]) })),
      ...LANES.map((z) => ({ through: jog([1.4, z], 3.1, OUT) })),
    ],
    legs: [{ pipe: 0, t: [0.22, 0.28] }, { pipe: 3, t: [0.34, 0.43] }, { pipe: 6, t: [0.49, 0.58] }],
    calls: [{ model: 0, t: [0.27, 0.34] }, { model: 3, t: [0.42, 0.49] }],
  },
  { // parallelization
    ends: ['Draft', 'Verdict'],
    models: {
      1: { at: [-0.7, LANES[0]!], name: 'Policy' }, 2: { at: [-0.7, LANES[1]!], name: 'Facts' }, 3: { at: [-0.7, LANES[2]!], name: 'Tone' },
    },
    code: { at: [2.3, 0], name: 'Combine' },
    pipes: [
      ...LANES.map((z) => ({ through: jog(IN, -2.6, [-0.7, z]) })),
      ...LANES.map((z) => ({ through: jog([-0.7, z], 0.95, [2.3, 0]) })),
      { through: [[2.3, 0], OUT] },
    ],
    legs: [
      ...[0, 1, 2].map((i) => ({ pipe: i, t: [0.2, 0.3] as Span, capsule: i })),
      ...[0, 1, 2].map((i) => ({ pipe: i + 3, t: [0.36 + i * 0.012, 0.42 + i * 0.012] as Span, capsule: i })),
      { pipe: 6, t: [0.49, 0.55] },
    ],
    calls: [1, 2, 3].map((model) => ({ model, t: [0.29, 0.348 + model * 0.012] as Span })),
    opens: [0.45, 0.49],
  },
  { // orchestrator and workers: the middle is empty until the lead has read the email
    ends: ['Email', 'Reply'],
    models: {
      0: { at: [-2.3, 0], name: 'Lead' }, 3: { at: [2.3, 0], name: 'Join' },
      4: { at: [0, -1.9], name: 'Lateness', enter: [0.24, 0.32] }, 5: { at: [0, 1.9], name: 'Damage', enter: [0.255, 0.335] },
    },
    pipes: [
      { through: [IN, [-2.3, 0]] },
      ...[-1.9, 1.9].map((z) => ({ through: jog([-2.3, 0], -1.2, [0, z]), grow: [0.31, 0.36] as Span })),
      ...[-1.9, 1.9].map((z) => ({ through: jog([0, z], 1.2, [2.3, 0]), grow: [0.33, 0.37] as Span })),
      { through: [[2.3, 0], OUT] },
    ],
    legs: [
      { pipe: 0, t: [0.17, 0.215] },
      ...[0, 1].map((i) => ({ pipe: i + 1, t: [0.36, 0.41] as Span, capsule: i })),
      ...[0, 1].map((i) => ({ pipe: i + 3, t: [0.44, 0.49] as Span, capsule: i })),
      { pipe: 5, t: [0.53, 0.58] },
    ],
    calls: [{ model: 0, t: [0.21, 0.26] }, { model: 4, t: [0.4, 0.445] }, { model: 5, t: [0.41, 0.45] }, { model: 3, t: [0.48, 0.53] }],
  },
  { // evaluator and optimizer
    behind: true,
    ends: ['Email', 'Reply'],
    models: { 0: { at: [-1.9, 0], name: 'Writer' }, 1: { at: [1.9, 0], name: 'Evaluator' } },
    pipes: [
      { through: [IN, [-1.9, 0]] }, { through: [[-1.9, 0], [1.9, 0]] },
      { through: [[1.9, 0], [1.9, 2.1], [-1.9, 2.1], [-1.9, 0]] }, { through: [[1.9, 0], OUT] },
    ],
    legs: [
      { pipe: 0, t: [0.18, 0.23] }, { pipe: 1, t: [0.27, 0.32] }, { pipe: 2, t: [0.38, 0.47] },
      { pipe: 1, t: [0.51, 0.56] }, { pipe: 3, t: [0.61, 0.67] },
    ],
    calls: [{ model: 0, t: [0.22, 0.27] }, { model: 1, t: [0.31, 0.37] }, { model: 0, t: [0.46, 0.51] }, { model: 1, t: [0.55, 0.61] }],
    notes: [{ text: '2 of 3', at: [0, 2.75], t: [0.34, 0.5] }, { text: '3 of 3', at: [3.25, 1.75], t: [0.58, 2] }],
  },
];

const MODELS = 6;
const PIPE_Y = 0.42;
const PIPE_R = 0.17;
const SHELF_Z = -4.6;
const PARKED = 0.8; // parts on the shelf are drawn smaller, so they stay in the background
const shelf = (i: number): Spot => [-4.2 + i * 1.4, SHELF_Z]; // slot 6 is for the code

/** Straight runs with rounded elbows. */
function piping(through: Spot[]) {
  const at = through.map(([x, z]) => new THREE.Vector3(x, PIPE_Y, z));
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = at[0]!;
  for (let i = 1; i < at.length - 1; i++) {
    const [before, corner, after] = [at[i - 1]!, at[i]!, at[i + 1]!];
    const into = corner.clone().add(before.clone().sub(corner).setLength(0.5));
    const out = corner.clone().add(after.clone().sub(corner).setLength(0.5));
    path.add(new THREE.LineCurve3(from, into));
    path.add(new THREE.QuadraticBezierCurve3(into, corner, out));
    from = out;
  }
  path.add(new THREE.LineCurve3(from, at.at(-1)!));
  return path;
}

const SEGMENTS = 72;
function tube(path: THREE.CurvePath<THREE.Vector3>, radius: number, sides: number, material: THREE.Material) {
  const geometry = new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, SEGMENTS, radius, sides);
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    draw(t: number) {
      mesh.visible = t > 0;
      geometry.setDrawRange(0, Math.round(clamp01(t) * SEGMENTS) * sides * 6);
    },
  };
}

export const posterProgress = 0.72;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: -0.5, radius: 8 });

  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const casing = new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.45 });
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#2F6B78', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const dark = new THREE.MeshBasicMaterial({ color: '#03141A' });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#BFE3E6', roughness: 0.12, transparent: true, opacity: 0.34, depthWrite: false });
  const wake = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  const capsuleMaterial = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.45, roughness: 0.35, clearcoat: 0.5 });

  // --- the bench, with a socket at every place a part could stand ---
  const bench = boxes(1, casing, [11.2, 0.5, 10.6], 0.14);
  place(bench, 0, 0, -0.25, -0.1);
  scene.add(bench);
  const socket = new THREE.CircleGeometry(0.045, 10).rotateX(-Math.PI / 2);
  const sockets = new THREE.InstancedMesh(socket, dark, 21 * 11);
  for (let i = 0; i < 21 * 11; i++) place(sockets, i, (i % 21 - 10) * 0.5, 0.004, (Math.floor(i / 21) - 5) * 0.5);
  scene.add(sockets);
  const seats = new THREE.InstancedMesh(new THREE.CircleGeometry(0.46, 40).rotateX(-Math.PI / 2), dark, MODELS + 1);
  for (let i = 0; i <= MODELS; i++) place(seats, i, shelf(i)[0], 0.005, SHELF_Z);
  scene.add(seats);

  // --- the parts ---
  const lit = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const profile = [[0, 0], [0.62, 0], [0.66, 0.05], [0.66, 0.66], [0.58, 0.76], [0.4, 0.76], [0.4, 0.7], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
  const drums = lit(new THREE.LatheGeometry(profile, 56), ceramic, MODELS);
  // The lamp on top: dark until this call has been made.
  const lampMaterial = new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.35, clearcoat: 0.4 });
  lampMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * 0.35;');
  };
  const lamps = lit(new THREE.SphereGeometry(0.37, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), lampMaterial, MODELS);
  const codeBox = boxes(1, glaze, [1.15, 0.78, 1.15], 0.06);
  const blade = boxes(1, ceramic, [0.12, 0.62, 0.86], 0.03);
  scene.add(codeBox, blade);
  const trays = boxes(2, glaze, [0.85, 0.62, 0.95], 0.08);
  place(trays, 0, IN[0], 0.31, 0);
  place(trays, 1, OUT[0], 0.31, 0);
  scene.add(trays);

  const capsules = [0, 1, 2].map(() => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.26, 6, 16), capsuleMaterial);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });

  // --- the bill: one bead for every model call this email has used ---
  const BILL_Z = 4.45;
  const bill = textPlane('Model calls', { size: 0.66, color: colors.text, weight: 650 });
  bill.rotation.x = -Math.PI / 2;
  bill.position.set(-4.9 + bill.geometry.parameters.width / 2, 0.01, BILL_Z);
  scene.add(bill);
  const beadX = (i: number) => -4.45 + bill.geometry.parameters.width + i * 0.62;
  const cups = new THREE.InstancedMesh(new THREE.CircleGeometry(0.21, 28).rotateX(-Math.PI / 2), dark, 4);
  for (let i = 0; i < 4; i++) place(cups, i, beadX(i), 0.006, BILL_Z);
  scene.add(cups);
  const beads = lit(new THREE.SphereGeometry(0.2, 24, 16), capsuleMaterial, 4);

  // --- each pattern's own pipes and names ---
  const sets = PATTERNS.map((pattern) => {
    const group = new THREE.Group();
    scene.add(group);
    // Printed on the bench, so a part or a pipe never hides a name.
    const sign = (text: string, x: number, z: number, color = colors.text) => {
      const print = textPlane(text, { size: 0.66, color, weight: 650 });
      print.rotation.x = -Math.PI / 2;
      print.position.set(x, 0.012, z);
      group.add(print);
      return print;
    };
    const beside = pattern.behind ? -1.42 : 1.02;
    const pipes = pattern.pipes.map(({ through, grow = [0.13, 0.21] as Span }) => {
      const path = piping(through);
      const outer = tube(path, PIPE_R, 16, glass);
      const inner = tube(path, 0.045, 6, wake);
      outer.mesh.renderOrder = 2;
      group.add(outer.mesh, inner.mesh);
      return { path, outer, inner, grow };
    });
    return {
      group, pipes,
      ends: [sign(pattern.ends[0], IN[0], 0.86, colors.muted), sign(pattern.ends[1], OUT[0], 0.86, colors.muted)],
      names: Object.entries(pattern.models).map(([i, m]) => ({ model: Number(i), print: sign(m.name, m.at[0], m.at[1] + beside), from: m.enter?.[1] ?? 0.15 })),
      code: pattern.code && sign(pattern.code.name, pattern.code.at[0], pattern.code.at[1] + 0.98, colors.muted),
      notes: (pattern.notes ?? []).map((n) => ({ ...n, print: sign(n.text, ...n.at, accent) })),
    };
  });

  const idle = new THREE.Color('#1B3F49');
  const tint = new THREE.Color();
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const look = new THREE.Vector3(0, 0.1, -0.05);
  const YAW = [-0.26, 0.12, 0.3, -0.16, 0.2];

  /** Lift out, carry across, set down. */
  const carry = (from: Spot, to: Spot, t: number) => ({
    x: lerp(from[0], to[0], t), z: lerp(from[1], to[1], t),
    y: from[0] === to[0] && from[1] === to[1] ? 0 : Math.sin(t * Math.PI) * 1.1,
  });

  return {
    update({ step, stepProgress: s, pointer }) {
      const now = PATTERNS[step]!;
      const before = PATTERNS[step - 1];
      const last = step === PATTERNS.length - 1;
      const away = last ? 0 : range(s, 0.93, 1); // pipes and names leave before the parts move

      for (let i = 0; i < MODELS; i++) {
        const here = now.models[i];
        const [a, b] = here?.enter ?? [0, 0.14 + i * 0.006];
        const moved = range(s, a, b);
        const at = carry(before?.models[i]?.at ?? shelf(i), here?.at ?? shelf(i), moved);
        const size = lerp(before?.models[i] ? 1 : PARKED, here ? 1 : PARKED, moved);
        const calls = now.calls.filter((c) => c.model === i);
        const used = Math.max(0, ...calls.map((c) => range(s, c.t[0], c.t[0] + 0.02))) * (1 - away);
        const working = Math.max(0, ...calls.map((c) => Math.sin(clamp01((s - c.t[0]) / (c.t[1] - c.t[0])) * Math.PI)));
        place(drums, i, at.x, at.y, at.z, size);
        place(lamps, i, at.x, at.y + 0.7 * size, at.z, [size, size * (1 + working * 0.7), size], tint.copy(idle).lerp(accent, used));
      }

      const code = carry(before?.code?.at ?? shelf(MODELS), now.code?.at ?? shelf(MODELS), range(s, 0, 0.14));
      const codeSize = lerp(before?.code ? 1 : PARKED, now.code ? 1 : PARKED, range(s, 0, 0.14));
      const open = now.opens ? range(s, now.opens[0], now.opens[0] + 0.03) * (1 - away) : 0;
      place(codeBox, 0, code.x, code.y + 0.39 * codeSize, code.z, codeSize);
      place(blade, 0, code.x, code.y + (0.6 + open * 0.5) * codeSize, code.z, codeSize);

      sets.forEach((set, k) => {
        set.group.visible = k === step;
        if (k !== step) return;
        const legs = now.legs;
        set.pipes.forEach(({ outer, inner, grow }, i) => {
          outer.draw(range(s, ...grow) * (1 - away));
          const leg = legs.find((l) => l.pipe === i);
          inner.draw(leg ? range(s, ...leg.t) * (1 - away) : 0);
        });
        set.ends.forEach((e) => { e.material.opacity = range(s, 0.1, 0.16) * (1 - away); });
        set.names.forEach(({ print, from }) => { print.material.opacity = range(s, from, from + 0.05) * (1 - away); });
        if (set.code) set.code.material.opacity = range(s, 0.14, 0.19) * (1 - away);
        set.notes.forEach(({ print, t }) => { print.material.opacity = range(s, t[0], t[0] + 0.03) * (1 - range(s, t[1], t[1] + 0.03)); });

        capsules.forEach((mesh, c) => {
          // Between legs a capsule is inside a part, so it only shows in a pipe. The last one rests in the tray's mouth.
          const leg = legs.find((l) => (l.capsule ?? 0) === c && s > l.t[0] && s < l.t[1]);
          mesh.visible = !!leg;
          if (!leg) return;
          const { path } = set.pipes[leg.pipe]!;
          const t = range(s, ...leg.t);
          mesh.position.copy(path.getPointAt(t, point));
          mesh.quaternion.setFromUnitVectors(up, path.getTangentAt(t, tangent));
        });
      });

      for (let i = 0; i < 4; i++) {
        const call = now.calls[i];
        const t = call ? range(s, call.t[0], call.t[0] + 0.03) * (1 - away) : 0;
        place(beads, i, beadX(i), 0.14 + (1 - t) * 0.6, BILL_Z, Math.max(0.0001, t));
      }

      const turn = lerp(YAW[Math.max(0, step - 1)]!, YAW[step]!, range(s, 0, 0.24)) + pointer.x * 0.05;
      const rise = 1.0 + pointer.y * -0.03;
      const distance = 23;
      camera.position.set(Math.sin(turn) * Math.cos(rise) * distance, look.y + Math.sin(rise) * distance, look.z + Math.cos(turn) * Math.cos(rise) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
