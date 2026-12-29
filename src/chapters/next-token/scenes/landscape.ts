import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { curve, label, lerp, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { shoot, type Shot } from '../shot';

// A desk-sized machine. The prompt sits on its front ledge. Its top holds one tile for every token
// GPT-2 knows, laid out in id order, and the likely ones rise as spires.
// Measured on GPT-2 small (2019) for "She poured the coffee into the": the 100 likeliest tokens as [id, percent].
const TOP: [number, number][] = [
  [6508, 16.404], [25152, 5.076], [5405, 5.011], [9396, 4.365], [6891, 2.897], [1787, 2.594], [40231, 1.063], [3425, 1.029],
  [14180, 1.026], [27000, 0.976], [14595, 0.921], [1660, 0.911], [1402, 0.887], [6131, 0.876], [9294, 0.823], [26473, 0.813],
  [285, 0.776], [9290, 0.741], [6763, 0.727], [17379, 0.674], [736, 0.662], [3024, 0.625], [8887, 0.623], [7309, 0.532],
  [25772, 0.529], [18086, 0.501], [1588, 0.477], [14361, 0.441], [12202, 0.427], [2046, 0.397], [45808, 0.396], [9433, 0.357],
  [7988, 0.345], [460, 0.324], [3084, 0.32], [4771, 0.314], [27635, 0.3], [1633, 0.298], [473, 0.287], [30500, 0.285],
  [269, 0.275], [48247, 0.265], [15232, 0.254], [686, 0.252], [3091, 0.25], [4572, 0.246], [1353, 0.245], [8837, 0.236],
  [6565, 0.234], [40047, 0.234], [19236, 0.231], [279, 0.23], [24556, 0.226], [573, 0.22], [19346, 0.219], [34164, 0.214],
  [13510, 0.212], [410, 0.212], [30967, 0.211], [266, 0.206], [2876, 0.198], [4692, 0.187], [7009, 0.186], [19783, 0.179],
  [2330, 0.173], [7480, 0.171], [3348, 0.17], [220, 0.17], [9592, 0.17], [629, 0.168], [4220, 0.168], [1310, 0.164],
  [1126, 0.163], [14787, 0.158], [5228, 0.158], [1097, 0.157], [12403, 0.154], [827, 0.152], [442, 0.151], [41306, 0.151],
  [479, 0.15], [264, 0.147], [9814, 0.141], [3042, 0.14], [37973, 0.139], [267, 0.137], [7545, 0.137], [15936, 0.134],
  [3504, 0.133], [3641, 0.132], [734, 0.131], [3223, 0.127], [19638, 0.126], [2042, 0.123], [10746, 0.123], [300, 0.123],
  [20254, 0.122], [17141, 0.119], [880, 0.119], [336, 0.119],
];
const NAMES = ['cup', 'mug', 'glass', 'bowl'];
const PROMPT = ['She', 'poured', 'the', 'coffee', 'into', 'the'];
/** A few entries of the list, to show what one tile is. */
const SAMPLES: [string, number][] = [['pizza', 14256], ['dinosaur', 28257], ['umbrella', 25510], ['violin', 38283], ['ization', 1634], ['lantern', 41207], ['%', 4]];

const COUNT = 50257;
const COLUMNS = 237; // spreads the tall ones out
const ROWS = Math.ceil(COUNT / COLUMNS);
const WIDTH = 8;
const DEPTH = 7;
const FLOOR = -1.55;
const PER_PERCENT = 0.22; // height of one percent

const spot = (id: number): [number, number] => [
  (((id % COLUMNS) + 0.5) / COLUMNS - 0.5) * WIDTH,
  ((Math.floor(id / COLUMNS) + 0.5) / ROWS - 0.5) * DEPTH,
];

export const posterProgress = 0.52;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 8.5 });

  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const casing = new THREE.MeshPhysicalMaterial({ color: '#174753', roughness: 0.7, clearcoat: 0.15, clearcoatRoughness: 0.6, envMapIntensity: 0.6 });
  const gold = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.2, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 });

  // --- the machine: flat top, sloping ledge at the front ---
  const LEDGE = { z: DEPTH / 2 + 0.2, run: 1.15, drop: 1.0 };
  const side = new THREE.Shape([
    new THREE.Vector2(-DEPTH / 2 - 0.2, FLOOR + 0.05), new THREE.Vector2(LEDGE.z + LEDGE.run, FLOOR + 0.05),
    new THREE.Vector2(LEDGE.z + LEDGE.run, -LEDGE.drop), new THREE.Vector2(LEDGE.z, 0), new THREE.Vector2(-DEPTH / 2 - 0.2, 0),
  ]);
  const LENGTH = WIDTH + 0.6;
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(side, { depth: LENGTH, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 })
      .rotateY(-Math.PI / 2).translate(LENGTH / 2, -0.05, 0),
    casing,
  );
  body.castShadow = body.receiveShadow = true;
  scene.add(body);

  // --- one tile per token, placed by the vertex shader ---
  const sweep = { value: 0 };
  const glow = { value: 0 };
  const tile = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(WIDTH / COLUMNS, DEPTH / ROWS).rotateX(-Math.PI / 2);
  tile.index = quad.index;
  tile.attributes = quad.attributes;
  tile.instanceCount = COUNT;
  const tileMaterial = new THREE.MeshStandardMaterial({ color: '#37747F', roughness: 0.7 });
  tileMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { sweep, glow, glowColor: { value: accent } });
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float sweep;\nvarying vec2 vTile;\nvarying float vCrest;\nvarying float vChance;\nvoid main() {')
      .replace('#include <begin_vertex>', `
        float col = float(gl_InstanceID % ${COLUMNS});
        float row = float(gl_InstanceID / ${COLUMNS});
        // The front of the wave runs from the ledge to the back.
        float passed = sweep * 1.3 - (1.0 - row / ${ROWS}.0);
        vCrest = smoothstep(0.0, 0.05, passed) * (1.0 - smoothstep(0.05, 0.28, passed));
        vChance = fract(sin(dot(vec2(col, row), vec2(12.9898, 78.233))) * 43758.5453);
        vTile = position.xz * vec2(${COLUMNS / WIDTH}, ${ROWS / DEPTH});
        vec3 transformed = position * smoothstep(0.0, 0.05, passed);
        transformed += vec3(
          ((col + 0.5) / ${COLUMNS}.0 - 0.5) * ${WIDTH}.0,
          0.012 + vCrest * (0.12 + 0.3 * vChance),
          ((row + 0.5) / ${ROWS}.0 - 0.5) * ${DEPTH}.0);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float glow;\nvarying vec2 vTile;\nuniform vec3 glowColor;\nvarying float vCrest;\nvarying float vChance;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Gaps and tints blend to their average as tiles shrink below a few pixels, or they shimmer.
        vec2 px = fwidth(vTile);
        float far = smoothstep(0.25, 0.55, max(px.x, px.y));
        vec2 inside = smoothstep(-0.5 * px, 0.5 * px, 0.42 - abs(vTile));
        float shade = mix(inside.x * inside.y * (0.65 + 0.7 * vChance), 0.72, far);
        diffuseColor.rgb = mix(vec3(0.006, 0.03, 0.04), diffuseColor.rgb, shade) * (1.0 - 0.8 * glow);`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += glowColor * shade * (vCrest * 0.8 + glow * 0.95);`);
  };
  const tiles = new THREE.Mesh(tile, tileMaterial);
  tiles.frustumCulled = false;
  tiles.receiveShadow = true;
  scene.add(tiles);

  // --- spires: height is probability, to scale ---
  const outline = Array.from({ length: 15 }, (_, i) => {
    const y = i / 14;
    return new THREE.Vector2(i === 14 ? 0 : 0.035 + 0.17 * (1 - y) ** 2.6, y);
  });
  const spires = new THREE.InstancedMesh(
    new THREE.LatheGeometry(outline, 20),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
    TOP.length,
  );
  spires.frustumCulled = false;
  spires.castShadow = spires.receiveShadow = true;
  scene.add(spires);
  const pale = new THREE.Color('#DCE6E1');
  const low = new THREE.Color('#4E95A2');
  const quiet = new THREE.Color('#2B6370');
  const spireColor = new THREE.Color();
  const matrix = new THREE.Matrix4();

  const tags = NAMES.map((name, i) => {
    const [x, z] = spot(TOP[i]![0]);
    const word = label(name, { size: i ? 0.46 : 0.6, color: i ? colors.text : accent, weight: 700 });
    const share = label(`${TOP[i]![1].toFixed(1)}%`, { size: i ? 0.42 : 0.48, color: i ? colors.text : accent });
    word.renderOrder = share.renderOrder = 2;
    scene.add(word, share);
    return { word, share, x, z, height: TOP[i]![1] * PER_PERCENT };
  });

  const samples = SAMPLES.map(([text, id], i) => {
    const [x, z] = spot(id);
    const height = 0.55 + (i % 2) * 0.25;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0), gold);
    stem.position.set(x, 0, z);
    const word = label(text, { size: 0.48, weight: 650 });
    word.center.set(0.5, 0);
    word.position.set(x, height, z);
    scene.add(stem, word);
    return { stem, word, height };
  });

  // --- the whole plain as one number ---
  const shareOfRest = textPlane('61.6%', { size: 2.5, color: colors.ground, weight: 800, font: 'display' });
  shareOfRest.rotation.x = -Math.PI / 2;
  shareOfRest.position.set(0, 0.03, 1.1);
  const rest = textPlane('shared by 50,249 other tokens', { size: 0.56, color: colors.ground, weight: 700 });
  rest.rotation.x = -Math.PI / 2;
  rest.position.set(0, 0.03, 2.6);
  scene.add(shareOfRest, rest);

  // --- the prompt on the ledge, with an empty place at the end ---
  const ledge = new THREE.Group();
  ledge.position.set(0, -LEDGE.drop / 2 + 0.04, LEDGE.z + LEDGE.run / 2 + 0.06);
  ledge.rotation.x = -Math.atan2(LEDGE.run, LEDGE.drop);
  scene.add(ledge);
  const block = (text: string, material: THREE.Material) => {
    const print = textPlane(text, { size: 0.56, color: colors.ground, weight: 650 });
    const width = print.geometry.parameters.width + 0.24;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, 0.78, 0.24, 3, 0.06), material);
    mesh.castShadow = mesh.receiveShadow = true;
    print.position.z = 0.122;
    const group = new THREE.Group();
    group.add(mesh, print);
    return { group, width };
  };
  const words = PROMPT.map((text) => block(text, ceramic));
  const cup = block('cup', gold);
  const GAP = 0.07;
  const total = [...words, cup].reduce((sum, { width }) => sum + width + GAP, -GAP);
  let edge = -total / 2;
  const placed = words.map(({ group, width }) => {
    group.position.set(edge + width / 2, 0, 0.12);
    ledge.add(group);
    edge += width + GAP;
    return group;
  });
  const slotX = edge + cup.width / 2;
  const frame = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x! * cup.width / 2, y! * 0.39)));
  frame.holes.push(new THREE.Path([[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([x, y]) => new THREE.Vector2(x! * (cup.width / 2 - 0.035), y! * 0.355))));
  const slot = new THREE.Mesh(new THREE.ShapeGeometry(frame), new THREE.MeshBasicMaterial({ color: accent, transparent: true, toneMapped: false }));
  slot.position.set(slotX, 0, 0.03);
  const question = textPlane('?', { size: 0.62, color: accent, weight: 700 });
  question.position.set(slotX, 0, 0.03);
  ledge.add(slot, question);
  scene.add(cup.group);

  // --- the winner's flight from the top of its spire to the empty place ---
  ledge.updateMatrixWorld();
  const seat = ledge.localToWorld(new THREE.Vector3(slotX, 0, 0.12));
  const peak = new THREE.Vector3(tags[0]!.x, tags[0]!.height + 0.45, tags[0]!.z);
  const flight = curve(peak, seat, new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }), new THREE.Vector3(1.8, 1.2, 0.8), 0.016);
  scene.add(flight);

  const S = 1 / 5;
  const shots: Shot[] = [
    [0, -0.36, 0.5, 15.8, -0.1, -0.5, 3.6],
    [S * 0.8, -0.1, 0.62, 16.5, 0, -0.6, 3.2],
    [S * 1.12, 0.3, 0.5, 7.5, 0.4, -0.1, 1.3], // close enough to see single tiles
    [S * 1.46, 0.16, 0.62, 21, 0, 0, 0.6],
    [S * 1.75, 0.16, 0.62, 21, 0, 0, 0.6],
    [S * 2.35, -0.16, 0.46, 20.5, 0, 0.9, 0.4],
    [S * 2.8, -0.12, 0.46, 20.5, 0, 0.9, 0.4],
    [S * 3.3, 0, 0.86, 21, 0, 0, 0.6],
    [S * 3.75, 0, 0.86, 21, 0, 0, 0.6],
    [S * 4.35, 0.2, 0.52, 21.5, 0, 0.9, 0.6],
    [1, 0.1, 0.54, 21, 0, 0.8, 0.8],
  ];

  return {
    update(f) {
      const at = f.progress / S; // 1.5 is the middle of the second step
      const rise = (i: number) => range(at, 1.95 + i * 0.0025, 2.3 + i * 0.0025);
      const rested = range(at, 2.9, 3.25) * (1 - range(at, 3.8, 4.05));
      const picked = range(at, 4.05, 4.2);
      const fly = range(at, 4.22, 4.62);
      const sink = range(at, 4.6, 4.8);

      // Reading: a ripple runs along the prompt, then into the machine.
      placed.forEach((group, i) => {
        const hop = range(at, 0.62 + i * 0.05, 0.74 + i * 0.05);
        group.position.z = 0.12 + Math.sin(hop * Math.PI) * 0.16;
      });
      sweep.value = range(at, 0.92, 1.45);
      glow.value = rested;

      TOP.forEach(([id, percent], i) => {
        const [x, z] = spot(id);
        const girth = lerp(0.3, 1, Math.sqrt(percent / 16.4));
        const height = percent * PER_PERCENT * rise(i) * (1 - (i ? sink : 0));
        matrix.makeScale(girth, Math.max(0.0005, height), girth).setPosition(x, height > 0.001 ? 0.01 : -0.3, z);
        spires.setMatrixAt(i, matrix);
        spireColor.copy(low).lerp(pale, Math.min(1, percent / 4));
        if (i === 0) spireColor.lerp(accent, picked);
        else spireColor.lerp(quiet, picked * 0.7);
        spireColor.lerp(i < 8 ? quiet : accent, rested);
        spires.setColorAt(i, spireColor);
      });
      spires.instanceMatrix.needsUpdate = true;
      spires.instanceColor!.needsUpdate = true;

      tags.forEach(({ word, share, x, z, height }, i) => {
        const top = height * rise(i);
        const show = range(at, 2.2 + i * 0.03, 2.32 + i * 0.03) * (1 - rested) * (1 - (i ? picked : range(at, 4.0, 4.08)));
        // The mug's name goes beside its tip, clear of the spire behind it.
        const [dx, dy] = i === 1 ? [0.62, -0.5] : [0, 0];
        word.position.set(x + dx, top + dy + (i ? 0.62 : 0.7), z);
        share.position.set(x + dx, top + dy + 0.24, z);
        word.material.opacity = share.material.opacity = show;
        word.visible = share.visible = show > 0;
      });
      samples.forEach(({ stem, word, height }, i) => {
        const show = range(at, 1.28 + i * 0.02, 1.4 + i * 0.02) * (1 - range(at, 1.82, 1.95));
        stem.visible = word.visible = show > 0;
        stem.scale.y = Math.max(0.001, height * show);
        word.material.opacity = show;
      });
      shareOfRest.material.opacity = rest.material.opacity = range(at, 3.1, 3.3) * (1 - range(at, 3.75, 3.95));
      shareOfRest.visible = rest.visible = shareOfRest.material.opacity > 0;

      // The empty place breathes until it is filled.
      slot.material.opacity = question.material.opacity = (0.75 + 0.25 * Math.sin(f.time * 2.2)) * (1 - range(at, 4.5, 4.6));
      const appear = range(at, 4.02, 4.16);
      cup.group.visible = appear > 0;
      cup.group.scale.setScalar(Math.max(0.001, appear));
      flight.path.getPoint(fly, cup.group.position);
      cup.group.rotation.x = ledge.rotation.x * lerp(0.3, 1, fly);
      flight.draw(fly);

      shoot(camera, shots, f);
    },
  };
};

export default create;
