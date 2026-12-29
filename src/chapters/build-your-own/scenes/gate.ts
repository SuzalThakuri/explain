import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxes, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// The assistant as a vertical drop: every part passes its work down, so anything not
// physically stopped reaches the outbox. The gate is two steel blades across the shaft.
const STEPS = 5;
const FLOOR = -4.3;
const SEARCH_Y = 2.75;
const DRAFT_Y = 0.75;
const GATE_Y = -1.75;
const TRAY_Y = FLOOR + 0.62;
const SHEET = { w: 1.15, h: 1.35 };
const BLADE = 1.12;

export const posterProgress = 0.75;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7 });

  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const casing = new THREE.MeshPhysicalMaterial({ color: '#1C5361', roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: '#7F9AA0', roughness: 0.32, metalness: 0.85 });
  const alarm = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.16, roughness: 0.35, clearcoat: 0.5 });
  const button = alarm.clone();
  const ink = new THREE.MeshStandardMaterial({ color: '#456069', roughness: 0.8 });
  const wire = new THREE.LineBasicMaterial({ color: colors.muted, transparent: true });

  const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, r = 0.05) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  /** A sleeve with an open top and bottom, its name printed on the front. */
  const sleeve = (name: string, h: number, material: THREE.Material) => {
    const group = new THREE.Group();
    const print = textPlane(name, { size: 0.62, color: colors.text, weight: 680 });
    print.position.z = 0.803;
    group.add(
      box(3, h, 0.14, material, 0, 0, 0.73), box(3, h, 0.14, material, 0, 0, -0.73),
      box(0.14, h, 1.4, material, -1.43), box(0.14, h, 1.4, material, 1.43), print,
    );
    scene.add(group);
    return group;
  };

  // --- the plan: rails and four empty bays ---
  for (const x of [-1.75, 1.75]) scene.add(box(0.14, 7.9, 0.14, steel, x, FLOOR + 3.95, -0.95, 0.03));
  const bays = ([['Search', SEARCH_Y, 1.1], ['Draft', DRAFT_Y, 1.1], ['Approve', GATE_Y, 0.62], ['Send', TRAY_Y, 1.1]] as const).map(([name, y, h]) => {
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(3, h, 1.6)), wire.clone());
    const text = textPlane(name, { size: 0.55, color: colors.text });
    lines.position.y = text.position.y = y;
    text.position.z = 0.8;
    scene.add(lines, text);
    return { lines, text };
  });

  // --- the parts ---
  const search = sleeve('Search', 1.1, casing);
  const draft = sleeve('Draft', 1.1, casing);
  const tray = sleeve('Send', 1.1, casing);
  tray.add(box(3, 0.1, 1.6, casing, 0, -0.5));

  const sides = [-1, 1].map((side) => {
    const housing = new THREE.Group();
    housing.add(
      box(1.3, 0.16, 1.9, casing, side * 2.45, 0.27), box(1.3, 0.16, 1.9, casing, side * 2.45, -0.27),
      box(1.3, 0.7, 0.16, casing, side * 2.45, 0, 0.87), box(1.3, 0.7, 0.16, casing, side * 2.45, 0, -0.87),
      box(0.16, 0.7, 1.9, casing, side * 3.05),
    );
    const blade = box(1.56, 0.32, 1.5, alarm, 0, 0, 0, 0.03);
    // Teeth, so the two blades read as a lock and not a shelf.
    for (const z of side < 0 ? [-0.45, 0.15] : [-0.15, 0.45]) blade.add(box(0.3, 0.32, 0.28, alarm, side * -0.82, 0, z, 0.03));
    housing.add(blade);
    scene.add(housing);
    return { side, housing, blade };
  });
  const yes = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 40), button);
  yes.rotation.x = Math.PI / 2;
  const yesText = textPlane('Yes', { size: 0.42, color: colors.text, weight: 700 });
  yesText.position.set(2.2, 0, 0.953);
  sides[1]!.housing.add(yes, yesText);

  // --- what travels ---
  const topic = new THREE.Group();
  const topicText = textPlane('Solid-state batteries', { size: 0.27, color: colors.ground, weight: 650 });
  topicText.position.z = 0.062;
  topic.add(box(2.6, 0.62, 0.12, ceramic), topicText);
  scene.add(topic);

  const PAGES = 5;
  const pages = boxes(PAGES, ceramic, [0.46, 0.6, 0.035], 0.015);
  const pageInk = boxes(PAGES * 3, ink, [0.3, 0.035, 0.01], 0.004);
  pageInk.castShadow = false;
  scene.add(pages, pageInk);

  const brief = new THREE.Group();
  brief.add(box(SHEET.w, SHEET.h, 0.07, ceramic, 0, 0, 0, 0.03));
  brief.add(box(0.62, 0.1, 0.02, alarm, -0.14, 0.48, 0.04, 0.008));
  const lines = boxes(6, ink, [0.86, 0.045, 0.012], 0.004);
  lines.castShadow = false;
  for (let i = 0; i < 6; i++) place(lines, i, i === 5 ? -0.13 : 0, 0.28 - i * 0.14, 0.04, [i === 5 ? 0.7 : 1, 1, 1]);
  brief.add(lines);
  scene.add(brief);
  // The sleeves would cut a hard shadow across the paper just where it has to be read.
  for (const paper of [brief, pages, pageInk]) paper.traverse((o) => { o.receiveShadow = false; });

  const look = new THREE.Vector3();
  //           wide   search draft  gate   outbox
  const LOOK = [0.05, 1.95, 0.55, -0.95, -2.1];
  const DISTANCE = [20.5, 15, 14.5, 14.5, 16];
  const ANGLE = [0.5, 0.36, -0.3, 0.3, 0.42];
  const RISE = [0.2, 0.17, 0.16, 0.24, 0.26];

  return {
    update({ progress: p, time, pointer }) {
      /** 0..1 while step k's own progress goes from a to b. */
      const at = (k: number, a: number, b: number) => range(p, (k + a) / STEPS, (k + b) / STEPS);
      /** The same, falling: slow at first, then fast. */
      const fall = (k: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (p * STEPS - k - a) / (b - a))); return t * t; };
      const hover = Math.sin(time * 1.1) * 0.03;

      const arrive = [at(1, -0.12, 0.2), at(2, -0.12, 0.18), at(3, -0.12, 0.16), at(4, -0.12, 0.14)];
      bays.forEach(({ lines, text }, i) => {
        const seen = 1 - range(arrive[i]!, 0.5, 0.95);
        lines.material.opacity = seen * 0.7;
        text.material.opacity = seen;
        lines.visible = text.visible = seen > 0;
      });
      const enter = (part: THREE.Object3D, i: number, y: number, from: number) => {
        part.visible = arrive[i]! > 0;
        part.position.set(lerp(from, 0, arrive[i]!), y, 0);
      };
      enter(search, 0, SEARCH_Y, 8);
      enter(draft, 1, DRAFT_Y, -8);
      enter(tray, 3, TRAY_Y, 8);

      // Topic: waits above the shaft, then drops into Search.
      const drop = fall(1, 0.2, 0.34);
      topic.visible = drop < 1;
      topic.position.set(0, lerp(3.98 + hover, SEARCH_Y, drop), 0);

      // Pages: found by Search, then gathered into Draft.
      const found = at(1, 0.3, 0.48);
      const gather = at(2, 0.16, 0.36);
      pages.visible = pageInk.visible = found > 0 && gather < 1;
      for (let i = 0; i < PAGES; i++) {
        const spread = (i - 2) * 0.54 * found * (1 - gather * 0.7);
        const y = lerp(lerp(SEARCH_Y, 1.76 + (i % 2) * 0.05 + hover, found), DRAFT_Y, gather);
        const z = (i % 2 ? 0.12 : -0.12) * found;
        place(pages, i, spread, y, z);
        for (let k = 0; k < 3; k++) place(pageInk, i * 3 + k, spread, y + 0.15 - k * 0.12, z + 0.02);
      }

      // Brief: out of Draft, onto the blades, and through only once they part.
      const written = at(2, 0.32, 0.5);
      const landed = fall(3, 0.3, 0.4);
      const settle = Math.min(1, Math.max(0, (p * STEPS - 3.4) / 0.16));
      const bounce = Math.sin(settle * Math.PI) * (1 - settle) * 0.22;
      const press = at(4, 0.14, 0.2);
      const open = at(4, 0.2, 0.32);
      const sent = fall(4, 0.3, 0.44);
      const hang = -0.52 + hover * (1 - landed);
      const rest = GATE_Y + 0.16 + SHEET.h / 2;
      brief.visible = written > 0;
      brief.position.set(0, lerp(lerp(lerp(DRAFT_Y, hang, written), rest, landed) + bounce, TRAY_Y + 0.42, sent), 0);
      brief.scale.setScalar(lerp(0.7, 1, written));
      brief.rotation.z = bounce * 0.25;

      const shut = at(3, 0.14, 0.27) * (1 - open);
      for (const { side, housing, blade } of sides) {
        housing.visible = arrive[2]! > 0;
        housing.position.set(side * lerp(6, 0, arrive[2]!), GATE_Y, 0);
        blade.position.x = side * (0.82 + (1 - shut) * BLADE);
      }
      yes.position.set(2.78, 0, 1.04 - press * 0.1);
      button.emissiveIntensity = 0.1 + press * 0.9;

      // Camera: the whole shaft first, then down it, one part at a time.
      let y = LOOK[0]!, distance = DISTANCE[0]!, angle = ANGLE[0]!, rise = RISE[0]!;
      for (let k = 1; k < STEPS; k++) {
        const t = at(k, -0.25, 0.28);
        y = lerp(y, LOOK[k]!, t);
        distance = lerp(distance, DISTANCE[k]!, t);
        angle = lerp(angle, ANGLE[k]!, t);
        rise = lerp(rise, RISE[k]!, t);
      }
      angle += pointer.x * 0.06;
      rise -= pointer.y * 0.03;
      look.set(0, y, 0);
      camera.position.set(Math.sin(angle) * Math.cos(rise) * distance, y + Math.sin(rise) * distance, Math.cos(angle) * Math.cos(rise) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
