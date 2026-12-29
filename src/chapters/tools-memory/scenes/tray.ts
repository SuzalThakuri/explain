import * as THREE from 'three';
import { boxes, curve, label, lerp, place, range, studio } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { block, card, film, materials } from '../parts';

// Pieces of a shop's documents stand on a floor where near means similar. A question lands,
// a ring grows until it holds the three nearest, and copies of those go into a rack with six slots.
// Positions and texts are invented; the nearest three are really computed from the positions.
const TOPICS = [
  { name: 'Returns', x: 0.4, z: -3.3 }, { name: 'Delivery', x: -3.6, z: -5.9 }, { name: 'Sizes', x: 3.9, z: -5.9 },
  { name: 'Repairs', x: 3.7, z: -1 }, { name: 'Payment', x: -3.5, z: -0.9 },
];
const QUESTION = { x: 0.95, z: -2.6 };
const NEAREST = 3;

const SLOTS = 6;
const PITCH = 0.92;
const RACK_Z = 4.2;
const slotY = (i: number) => 0.62 + (SLOTS - 1 - i) * PITCH;

export const posterProgress = 0.36;

/** Repeatable noise, so every visit and every rewind looks the same. */
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent, quality } = ctx;
  studio(ctx, { floor: 0, radius: 9 });
  const { paper, casing, glaze, signal } = materials(ctx);

  // --- the library ---
  const COUNT = quality === 'high' ? 130 : 90;
  const chunks = Array.from({ length: COUNT }, (_, i) => {
    const topic = TOPICS[i % TOPICS.length]!;
    const r = Math.sqrt(noise(i + 1)) * 1.8;
    const a = noise(i + 900) * Math.PI * 2;
    return { x: topic.x + Math.cos(a) * r, z: topic.z + Math.sin(a) * r * 0.85, turn: (noise(i + 77) - 0.5) * 0.2, height: 0.75 + noise(i + 41) * 0.4 };
  });
  const distance = (c: { x: number; z: number }) => Math.hypot(c.x - QUESTION.x, c.z - QUESTION.z);
  const order = chunks.map((_, i) => i).sort((a, b) => distance(chunks[a]!) - distance(chunks[b]!));
  const found = order.slice(0, NEAREST);
  const reach = (distance(chunks[found[NEAREST - 1]!]!) + distance(chunks[order[NEAREST]!]!)) / 2;

  const sheets = boxes(COUNT, new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.3 }), [0.36, 0.52, 0.045], 0.02);
  const plain = new THREE.Color('#BFD0CB');
  const dim = new THREE.Color('#3E7079');
  const shade = new THREE.Color();
  scene.add(sheets);
  const topics = TOPICS.map(({ name, x, z }) => {
    const sprite = label(name, { size: 0.72, font: 'display', weight: 700 });
    sprite.position.set(x, 1.45, z - 0.5);
    scene.add(sprite);
    return sprite;
  });

  // --- the question ---
  const pin = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 20), signal);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.012, 1.3, 12), signal);
  head.castShadow = stem.castShadow = true;
  head.position.y = 1.4;
  stem.position.y = 0.65;
  pin.add(head, stem);
  const asked = card(5.75, 0.85, [{ text: 'Can I return these boots?', size: 0.56, weight: 700, color: colors.ground }], signal);
  scene.add(pin, asked);
  const glow = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 96).rotateX(Math.PI / 2), glow);
  scene.add(ring);
  const ties = found.map((i) => {
    const c = chunks[i]!;
    const tie = curve(new THREE.Vector3(QUESTION.x, 0.06, QUESTION.z), new THREE.Vector3(c.x, 0.06, c.z), glow, new THREE.Vector3(), 0.03);
    scene.add(tie);
    return tie;
  });

  // --- the rack: the context window, with room for six ---
  const WIDTH = 6.9;
  const rack = new THREE.Group();
  const back = block([WIDTH + 0.7, SLOTS * PITCH + 0.35, 0.2], casing);
  back.position.set(0, slotY(2.5), -0.32);
  const rails = boxes(SLOTS + 1, glaze, [WIDTH + 0.7, 0.09, 0.55], 0.03);
  for (let i = 0; i <= SLOTS; i++) place(rails, i, 0, slotY(i) + PITCH / 2, -0.05);
  const title = label('Context window: 6 slots', { size: 0.5, font: 'display', weight: 700 });
  title.position.set(0, slotY(0) + 0.95, 0);
  rack.add(back, rails, title);
  rack.position.z = RACK_Z;
  scene.add(rack);

  const slab = (source: string, text: string, material = paper) => {
    const group = card(WIDTH, 0.76, [
      { text: source, size: 0.36, weight: 500, color: '#3A5A60' }, { text, x: 1.55, size: 0.46, weight: 700, color: colors.ground },
    ], material, 0.2);
    rack.add(group);
    return group;
  };
  const question = card(WIDTH, 0.76, [
    { text: 'Question', size: 0.36, weight: 500, color: colors.ground }, { text: 'Can I return these boots?', x: 1.55, size: 0.46, weight: 700, color: colors.ground },
  ], signal, 0.2);
  rack.add(question);
  const passages = ['Unworn boots: 60 days', 'Returns need an order number', 'Refunds go to the same card'].map((t) => slab('Library', t));
  const order117 = slab('Tool', 'A-117 arrived 40 days ago');
  const note = slab('Notebook', 'Prefers exchange to refund');
  const summary = slab('Summary', 'Boots: 60 days if unworn');
  const followUp = card(WIDTH, 0.76, [
    { text: 'Question', size: 0.36, weight: 500, color: colors.ground }, { text: 'Can I swap them for a size 9?', x: 1.55, size: 0.46, weight: 700, color: colors.ground },
  ], signal, 0.2);
  rack.add(followUp);

  const start = new THREE.Vector3();

  return {
    update(frame) {
      const { progress: p, time } = frame;
      // Five steps: the library, the question, copies in the rack, tool and notebook, full.
      const land = range(p, 0.2, 0.24);
      const grow = range(p, 0.245, 0.28);
      const hit = range(p, 0.265, 0.29);
      const away = range(p, 0.4, 0.45); // attention leaves the library
      const rise = range(p, 0.4, 0.44);

      chunks.forEach((c, i) => {
        const up = range(p, -0.06 + noise(i + 5) * 0.06, 0.02 + noise(i + 5) * 0.06);
        const chosen = found.includes(i);
        const y = 0.27 * up + (chosen ? hit * 0.35 : 0);
        shade.copy(plain).lerp(chosen ? accent : dim, chosen ? hit : hit * 0.75);
        place(sheets, i, c.x, y, c.z, [1, c.height * Math.max(0.001, up), 1], shade);
      });
      for (const t of topics) t.material.opacity = 1 - range(p, 0.19, 0.24);

      pin.visible = land > 0;
      pin.position.set(QUESTION.x, lerp(6, 0, land * land), QUESTION.z);
      asked.position.set(QUESTION.x, pin.position.y + 2.5, QUESTION.z);
      asked.visible = land > 0 && away < 1;
      asked.scale.setScalar(Math.max(0.001, 1 - away));
      ring.visible = grow > 0;
      ring.scale.setScalar(Math.max(0.001, reach * grow));
      ring.scale.y = 1;
      ring.position.set(QUESTION.x, 0.05, QUESTION.z);
      ties.forEach((tie, i) => tie.draw(range(p, 0.26 + i * 0.006, 0.28 + i * 0.006)));
      glow.opacity = 1 - away * 0.6;

      rack.position.y = lerp(-SLOTS * PITCH - 2, 0, rise);
      rack.visible = rise > 0;

      // Three passages become one summary, which frees two slots.
      const squash = range(p, 0.83, 0.89);
      const settle = range(p, 0.87, 0.91);
      question.position.set(0, slotY(0), 0);
      passages.forEach((card, i) => {
        const t = range(p, 0.425 + i * 0.01, 0.47 + i * 0.01);
        const c = chunks[found[i]!]!;
        start.set(c.x, 0.7 - rack.position.y, c.z - RACK_Z);
        const y = lerp(slotY(1 + i), slotY(1), squash);
        card.position.set(lerp(start.x, 0, t), lerp(start.y, y, t) + Math.sin(t * Math.PI) * 1.6, lerp(start.z, 0, t));
        card.scale.setScalar(lerp(0.05, 1, t));
        card.scale.y *= Math.max(0.001, 1 - squash * 0.85);
        card.visible = t > 0 && squash < 1;
      });
      summary.visible = squash > 0.5;
      summary.position.set(0, slotY(1), 0.02);
      summary.scale.y = range(squash, 0.5, 1) || 0.001;

      const slide = (card: THREE.Group, t: number, from: number, y: number) => {
        card.visible = t > 0;
        card.position.set(lerp(from, 0, t), y, lerp(0.8, 0, range(t, 0.6, 1)));
      };
      slide(order117, range(p, 0.61, 0.655), 11, lerp(slotY(4), slotY(2), settle));
      slide(note, range(p, 0.64, 0.69), -11, lerp(slotY(5), slotY(3), settle));
      slide(followUp, range(p, 0.9, 0.95), 11, slotY(4));

      head.position.y = 1.4 + Math.sin(time * 1.6) * 0.02;
      film(camera, [
        { from: 0, at: 0, look: [0, 0.3, -3.4], turn: -0.35, rise: 0.5, far: 23 },
        { from: 0.03, at: 0.2, look: [0, 0.3, -3.4], turn: -0.12, rise: 0.62, far: 23 },
        { from: 0.2, at: 0.28, look: [0.7, 0.8, -2.9], turn: 0.14, rise: 0.95, far: 14 },
        { from: 0.4, at: 0.46, look: [0, 3.1, RACK_Z - 0.6], turn: 0.1, rise: 0.2, far: 16.5 },
        { from: 0.8, at: 0.9, look: [0, 3.1, RACK_Z - 0.6], turn: -0.1, rise: 0.16, far: 16 },
      ], frame);
      asked.quaternion.copy(camera.quaternion);
    },
  };
};

export default create;
