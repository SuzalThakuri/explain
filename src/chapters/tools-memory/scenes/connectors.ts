import * as THREE from 'three';
import { boxes, clamp01, curve, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { block, film, materials } from '../parts';

// A board with apps along one edge and services along the other. Every crossing needs its own
// adapter, so the count is an area. With a shared standard it becomes the length of two edges.
// The apps and services are examples.
const APPS = ['Chat', 'Editor', 'Help desk', 'Agent'];
const SERVICES = ['Files', 'Calendar', 'Orders', 'Email', 'Search', 'Payments'];
const CELL = 1.3;
const EDGE = 1.35; // from the outer crossing to the plugs
const X = (a: number) => (a - (APPS.length - 1) / 2) * CELL;
const Z = (s: number) => (s - (SERVICES.length - 1) / 2) * CELL;
const APP_Z = Z(SERVICES.length - 1) + EDGE;
const SERVICE_X = X(0) - EDGE;
const AGENT = 3;
const ORDERS = 2;

export const posterProgress = 0.3;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: -0.32, radius: 9 });
  const { paper, casing, glaze, signal } = materials(ctx);

  const board = block([APPS.length * CELL + 2.3, 0.3, SERVICES.length * CELL + 2.3], casing, 0.08);
  board.position.set(-0.55, -0.16, 0.55);
  scene.add(board);

  // --- tracks: one per app, one per service ---
  const track = new THREE.MeshStandardMaterial({ color: '#4B8390', roughness: 0.6 });
  const tracks = boxes(APPS.length + SERVICES.length, track, [1, 0.03, 1], 0.01);
  tracks.castShadow = false;
  scene.add(tracks);

  const apps = boxes(APPS.length, paper, [0.92, 0.7, 0.8], 0.09);
  const services = boxes(SERVICES.length, glaze, [0.8, 0.7, 0.92], 0.09);
  scene.add(apps, services);
  const name = (text: string, x: number, z: number, right: boolean) => {
    const sprite = label(text, { size: 0.64 });
    sprite.center.set(right ? 1 : 0, 0.5);
    sprite.position.set(x, 0.35, z);
    scene.add(sprite);
    return sprite;
  };
  const appNames = APPS.map((text, a) => name(text, X(a) + 0.28, APP_Z + 1.35, false));
  const serviceNames = SERVICES.map((text, s) => name(text, SERVICE_X - 1.35, Z(s) + 0.28, true));

  // --- the adapters: no two alike ---
  const shapes = [
    new THREE.BoxGeometry(0.56, 1, 0.56), new THREE.CylinderGeometry(0.3, 0.3, 1, 24), new THREE.ConeGeometry(0.38, 1, 5),
    new THREE.CylinderGeometry(0.16, 0.4, 1, 6), new THREE.CylinderGeometry(0.4, 0.2, 1, 4), new THREE.CylinderGeometry(0.32, 0.32, 1, 3),
  ];
  const hues = ['#9DB8B8', '#5E97A3', '#C9D8D2', '#3F7D8B', '#7FA9AE'].map((c) => new THREE.Color(c));
  const rough = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const adapters = shapes.map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry, rough, APPS.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });

  // --- the standard: the same plug everywhere ---
  const plugs = boxes(APPS.length + SERVICES.length, signal, [0.62, 0.5, 0.62], 0.1);
  scene.add(plugs);

  const total = (text: string) => {
    const sprite = label(text, { size: 0.95, font: 'display', weight: 750, color: colors.text });
    sprite.position.set(0.3, 4.3, -1.6);
    scene.add(sprite);
    return sprite;
  };
  const counts = [total('20 custom adapters'), total('24 custom adapters'), total('10 standard plugs')];

  // --- one app talking to one service, along its own connection ---
  const ends = (s: number) => [new THREE.Vector3(X(AGENT), 0.45, APP_Z - 0.75), new THREE.Vector3(SERVICE_X + 0.75, 0.45, Z(s))] as const;
  const live = curve(...ends(ORDERS), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }), new THREE.Vector3(0, 3.4, 0), 0.045);
  const quiet = [0, 4].map((s) => curve(...ends(s), track, new THREE.Vector3(0, 2.2, 0), 0.03));
  scene.add(live, ...quiet);

  const parcels = ([
    ['What can you do?', false, 0.62, 0.65], ['get_order, get_returns', true, 0.665, 0.695],
    ['get_order("A-117")', false, 0.805, 0.84], ['Arrived 40 days ago', true, 0.86, 0.895],
  ] as const).map(([text, back, from, to]) => {
    const box = block([0.52, 0.4, 0.52], back ? paper : signal, 0.07);
    const words = label(text, { size: 0.8, weight: 700, color: back ? colors.text : accent });
    scene.add(box, words);
    return { box, words, back, from, to };
  });

  return {
    update(frame) {
      const { progress: p } = frame;
      // Five steps: every pair, one more service, one standard, ask what it offers, call it.
      const sixth = range(p, 0.2, 0.245);
      const fold = range(p, 0.405, 0.475);
      const plug = range(p, 0.435, 0.485);

      const length = (n: number) => n * CELL;
      APPS.forEach((_, a) => {
        place(apps, a, X(a), 0.35, APP_Z + 0.35);
        const grow = range(p, -0.05 + a * 0.01, 0.06 + a * 0.01);
        place(tracks, a, X(a), 0.005, 0.4, [0.07, 1, Math.max(0.001, (length(SERVICES.length) + 0.9) * grow)]);
        place(plugs, a, X(a), 0.25, APP_Z - 0.42, Math.max(0.001, plug));
      });
      SERVICES.forEach((_, s) => {
        const here = s === SERVICES.length - 1 ? sixth : 1;
        place(services, s, SERVICE_X - 0.35, 0.35, Z(s), Math.max(0.001, here));
        place(tracks, APPS.length + s, -0.4, 0.005, Z(s), [Math.max(0.001, (length(APPS.length) + 0.9) * here), 1, 0.07]);
        place(plugs, APPS.length + s, SERVICE_X + 0.42, 0.25, Z(s), Math.max(0.001, plug));
        serviceNames[s]!.material.opacity = here;

        APPS.forEach((_, a) => {
          const k = a * SERVICES.length + s;
          const start = s === SERVICES.length - 1 ? 0.23 + a * 0.008 : ((k * 7) % 20) * 0.0022;
          const up = range(p, start, start + 0.035);
          // Each one slides along a track to the nearer edge and is gone when the plug is there.
          const toApp = (a + s) % 2 === 0;
          const go = clamp01(fold * 1.35 - ((k * 5) % 7) * 0.05);
          const size = up * (1 - range(go, 0.7, 1));
          const tall = 0.7 + ((k * 13) % 10) * 0.11;
          place(adapters[(a * 2 + s) % 6]!, a, lerp(X(a), toApp ? X(a) : SERVICE_X + 0.42, go), (tall * size) / 2, lerp(Z(s), toApp ? APP_Z - 0.42 : Z(s), go),
            [Math.max(0.001, size), Math.max(0.001, tall * size), Math.max(0.001, size)], hues[(k * 3) % 5]);
        });
      });

      const talk = range(p, 0.57, 0.615);
      counts[0]!.material.opacity = range(p, 0.065, 0.08) * (1 - range(p, 0.23, 0.25));
      counts[1]!.material.opacity = range(p, 0.265, 0.285) * (1 - range(p, 0.405, 0.425));
      counts[2]!.material.opacity = range(p, 0.46, 0.485) * (1 - talk);
      appNames.forEach((n, a) => { n.material.opacity = a === AGENT ? 1 : 1 - talk * 0.65; });
      serviceNames.forEach((n, s) => { if (s !== ORDERS) n.material.opacity *= 1 - talk * 0.65; });

      live.draw(range(p, 0.57, 0.615));
      quiet.forEach((c) => c.draw(range(p, 0.59, 0.65)));
      parcels.forEach(({ box, words, back, from, to }, i) => {
        const next = parcels[i + 1]?.from ?? 2;
        const t = range(p, from, to);
        const seen = range(p, from - 0.01, from + 0.01) * (1 - range(p, next - 0.015, next - 0.003));
        // Stops just short of the end so the words stay clear of the names.
        live.path.getPoint(lerp(back ? 0.94 : 0.06, back ? 0.4 : 0.6, t), box.position);
        box.visible = words.visible = seen > 0;
        box.scale.setScalar(Math.max(0.001, seen));
        words.position.copy(box.position).y += 0.8;
        words.material.opacity = seen;
      });

      film(camera, [
        { from: 0, at: 0, look: [-0.3, 0.2, 0.9], turn: -0.72, rise: 0.95, far: 24 },
        { from: 0, at: 0.085, look: [-0.3, 0.9, 0.9], turn: -0.72, rise: 0.66, far: 26 },
        { from: 0.4, at: 0.49, look: [-0.3, 0.9, 0.9], turn: -0.86, rise: 0.74, far: 26 },
        { from: 0.57, at: 0.63, look: [-0.4, 0.9, 1.2], turn: -0.66, rise: 0.56, far: 26.5 },
      ], frame);
    },
  };
};

export default create;
