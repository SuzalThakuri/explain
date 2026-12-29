import * as THREE from 'three';
import { label, lerp, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { cat, dog, truck } from '../vectors';

// GPT-2 small's embedding table as a column of discs. An id picks one disc; its rim carries
// the row's real 768 numbers as bars, pointing out when positive and in when negative.
const ROWS = 50257;
const DISCS = 150; // each stands for about 335 rows
const TALL = 9;
const RADIUS = 1.7;
const RIM = 2.35;
const REACH = 4; // bar length for a value of 1
const N = cat.length;

export const posterProgress = 0.64;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  const { ground } = studio(ctx, { floor: -TALL / 2 - 0.3, radius: 8 });

  const casing = new THREE.MeshPhysicalMaterial({ color: '#1C5361', roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.35 });
  const column = new THREE.InstancedMesh(new THREE.CylinderGeometry(RADIUS, RADIUS, (TALL / DISCS) * 0.62, 72), casing, DISCS);
  column.castShadow = column.receiveShadow = true;
  column.frustumCulled = false;
  const slot = (id: number) => Math.round((id / ROWS) * DISCS - 0.5);
  const at = new THREE.Matrix4();
  for (let i = 0; i < DISCS; i++) {
    // The two discs that slide out leave real gaps.
    const taken = i === slot(3797) || i === slot(3290);
    column.setMatrixAt(i, taken ? at.makeScale(0, 0, 0) : at.makeTranslation(0, TALL / 2 - ((i + 0.5) / DISCS) * TALL, 0));
  }
  const stack = new THREE.Group();
  const first = label('row 0', { size: 0.58, color: colors.muted });
  const last = label('row 50,256', { size: 0.58, color: colors.muted });
  first.center.set(0, 0.5);
  last.center.set(0, 0.5);
  first.position.set(RADIUS + 0.35, TALL / 2 - 0.05, 0);
  last.position.set(RADIUS + 0.35, -TALL / 2 + 0.1, 0);
  stack.add(column, first, last);
  scene.add(stack);

  const barMaterial = new THREE.MeshStandardMaterial({ roughness: 0.42 });
  const spoke = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const face = new THREE.CylinderGeometry(RIM, RIM, 0.09, 96).rotateX(Math.PI / 2);
  const pale = new THREE.Color('#DCE6E1');
  const deep = new THREE.Color('#5FA3AE');
  const dim = new THREE.Color('#2F6B78');
  const mix = new THREE.Color();
  const pose = new THREE.Object3D();

  const rings = [
    { name: 'cat', id: 3797, values: cat },
    { name: 'dog', id: 3290, values: dog },
    { name: 'truck', id: 7779, values: truck },
  ].map(({ name, id, values }, r) => {
    const group = new THREE.Group();
    const disc = new THREE.Mesh(face, r ? casing : casing.clone());
    disc.castShadow = disc.receiveShadow = true;
    const bars = new THREE.InstancedMesh(spoke, barMaterial, N);
    bars.castShadow = true;
    bars.frustumCulled = false;
    const title = textPlane(name, { size: 1.05, color: r ? colors.text : accent, weight: 700 });
    const number = textPlane(String(id), { size: 0.62, color: colors.muted });
    title.position.set(0, 0.2, 0.05);
    number.position.set(0, -0.48, 0.05);
    group.add(disc, bars, title, number);
    scene.add(group);

    // Where each bar goes once the ones that agree with cat are gathered into one arc.
    const agrees = values.map((value, i) => value * cat[i]! > 0);
    const total = agrees.filter(Boolean).length;
    let yes = 0, no = total;
    const sorted = agrees.map((same) => (same ? yes++ : no++));
    return { group, bars, title, number, values, agrees, sorted, total, disc, drawn: '' };
  });
  const [catRing, dogRing, truckRing] = rings as [typeof rings[0], typeof rings[0], typeof rings[0]];
  const catDisc = catRing.disc.material as THREE.MeshPhysicalMaterial;

  /** Lay out one ring's bars. `grow` 0..1 length, `gather` 0..1 from table order to agree/disagree. */
  const lay = (ring: typeof rings[0], grow: number, gather: number) => {
    const key = `${grow.toFixed(4)} ${gather.toFixed(4)}`;
    if (key === ring.drawn) return;
    ring.drawn = key;
    ring.values.forEach((value, i) => {
      // Growth runs round the rim in table order.
      const local = range(grow * 1.35 - (i / N) * 0.35, 0, 1);
      const turn = -((lerp(i, ring.sorted[i]!, gather) + 0.5) / N) * Math.PI * 2;
      const length = (value / 10000) * REACH * local;
      pose.position.set(-Math.sin(turn) * RIM, Math.cos(turn) * RIM, 0.1);
      pose.rotation.set(0, 0, length < 0 ? turn + Math.PI : turn);
      pose.scale.set(((Math.PI * 2 * RIM) / N) * 0.72, Math.max(0.0001, Math.abs(length)), 0.1);
      pose.updateMatrix();
      ring.bars.setMatrixAt(i, pose.matrix);
      ring.bars.setColorAt(i, ring === catRing && marked.has(i) ? accent : mix.copy(value > 0 ? pale : deep).lerp(ring.agrees[i] ? accent : dim, gather));
    });
    ring.bars.instanceMatrix.needsUpdate = true;
    ring.bars.instanceColor!.needsUpdate = true;
  };

  // Tags for the rows as they slide out, three sample numbers, and the two scores.
  const tag = (text: string, size: number, color: THREE.Color, left = true) => {
    const sprite = label(text, { size, color, weight: 650 });
    sprite.center.set(left ? 0 : 1, 0.5);
    scene.add(sprite);
    return sprite;
  };
  const catTag = tag('cat 3797', 0.5, accent);
  const dogTag = tag('dog 3290', 0.5, colors.text, false);
  const samples = [80, 265, 470].map((i) => {
    // Nearest strong value, so the label has something to point at.
    let best = i;
    for (let k = i; k < i + 40; k++) if (Math.abs(cat[k]!) > Math.abs(cat[best]!)) best = k;
    const turn = ((best + 0.5) / N) * Math.PI * 2;
    const sprite = label((cat[best]! / 10000).toFixed(2).replace('-', '\u2212'), { size: 0.6, color: colors.text });
    const away = RIM + 1.75;
    sprite.center.set(Math.sin(turn) > 0 ? 0 : 1, 0.5);
    sprite.position.set(Math.sin(turn) * away, Math.cos(turn) * away, 0.2);
    scene.add(sprite);
    return { best, sprite };
  });
  const marked = new Set(samples.map(({ best }) => best));
  const scores = [dogRing, truckRing].map((ring) => {
    const sprite = label(`${ring.total} of ${N} agree`, { size: 0.6, color: accent, weight: 700 });
    scene.add(sprite);
    return sprite;
  });

  const chance = label('two random tokens: about 437', { size: 0.58, color: colors.text });
  chance.position.set(0, -5.6, 0.2);
  scene.add(chance);

  const look = new THREE.Vector3();

  return {
    update({ progress: p, time, pointer }) {
      const out = range(p, 0.19, 0.34); // the disc leaves the column
      const turnUp = range(p, 0.44, 0.56); // and turns to face us
      const grow = range(p, 0.49, 0.6);
      const three = range(p, 0.69, 0.8);
      const gather = range(p, 0.79, 0.9);

      const sink = turnUp * -26;
      stack.position.y = sink;
      ground.position.y = -TALL / 2 - 0.3 + sink;
      const small = RADIUS / RIM;

      const y0 = TALL / 2 - ((slot(3797) + 0.5) / DISCS) * TALL;
      const y1 = TALL / 2 - ((slot(3290) + 0.5) / DISCS) * TALL;
      const thin = lerp(0.4, 1, turnUp); // as thin as its neighbours while it is in the column
      catRing.group.position.set(lerp(out * 1.5, 0, turnUp), lerp(lerp(y0, 0, turnUp), 2.35, three), lerp(out * 1.7, 0, turnUp));
      catRing.group.rotation.set(lerp(-Math.PI / 2, 0, turnUp), 0, Math.sin(time * 0.3) * 0.015 * turnUp);
      catRing.group.scale.set(lerp(lerp(small, 1, turnUp), 0.6, three), lerp(lerp(small, 1, turnUp), 0.6, three), thin);
      catDisc.color.lerpColors(accent, casing.color, turnUp);
      catRing.title.material.opacity = range(turnUp, 0.4, 0.9);
      catRing.number.material.opacity = range(turnUp, 0.4, 0.9) * (1 - three); // too small to read once there are three

      // Dog's disc sits a few hundred rows above. It only peeks out, then returns later as a full ring.
      const later = three > 0;
      dogRing.group.position.set(later ? lerp(-9, -2.55, three) : -out * 1.5, later ? -2 : y1 + sink, later ? 0 : out * 1.1);
      dogRing.group.rotation.set(later ? 0 : -Math.PI / 2, later ? (1 - three) * 1.2 : 0, 0);
      dogRing.group.scale.set(later ? 0.6 * three : small, later ? 0.6 * three : small, later ? 1 : 0.4);
      dogRing.title.visible = later;
      dogRing.number.visible = truckRing.number.visible = false;
      truckRing.group.visible = later;
      truckRing.group.position.set(lerp(9, 2.55, three), -2, 0);
      truckRing.group.rotation.y = (1 - three) * -1.2;
      truckRing.group.scale.setScalar(0.6 * Math.max(three, 0.001));

      lay(catRing, grow, 0);
      lay(dogRing, later ? 1 : 0, gather);
      lay(truckRing, later ? 1 : 0, gather);

      const tags = range(p, 0.28, 0.33) * (1 - range(p, 0.43, 0.46));
      catTag.position.set(1.75, y0 - 1.15, 1.9);
      dogTag.position.set(-1.35, y1 + 1.05, 1);
      catTag.material.opacity = dogTag.material.opacity = tags;
      first.material.opacity = last.material.opacity = 1 - range(p, 0.18, 0.24);
      samples.forEach(({ sprite }, i) => { sprite.material.opacity = range(p, 0.57 + i * 0.01, 0.6 + i * 0.01) * (1 - range(p, 0.67, 0.7)); });
      scores.forEach((sprite, i) => {
        sprite.position.set(i ? 2.55 : -2.55, -4.65, 0.2);
        sprite.material.opacity = range(p, 0.88, 0.91);
      });

      chance.material.opacity = range(p, 0.9, 0.93);

      // Camera: the full column, down onto the open drawer, then square on to read the rim.
      const close = range(p, 0.16, 0.33);
      const front = range(p, 0.43, 0.57);
      const angle = lerp(lerp(-0.45, 0.16, close), lerp(0.24, 0.02, three), front) + pointer.x * 0.06;
      const rise = lerp(lerp(0.16, 0.46, close), lerp(0.08, 0.02, three), front) - pointer.y * 0.04;
      const distance = lerp(lerp(22.5, 15.5, close), lerp(20.5, 21.5, three), front);
      look.set(0, lerp(lerp(0, 3.3, close), lerp(0, -0.55, three), front), lerp(close * 0.8, 0, front));
      camera.position.set(look.x + Math.sin(angle) * Math.cos(rise) * distance, look.y + Math.sin(rise) * distance, look.z + Math.cos(angle) * Math.cos(rise) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
