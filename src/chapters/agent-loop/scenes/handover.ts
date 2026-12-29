import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxes, label, lerp, place, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';

// A wall with two slots. The model, on the left, can only push text through it.
// On the right a gantry (ordinary code) does the work and sends text back.
const FLOOR = -2.9;
const OUT_Y = 1.35; // upper slot: requests
const BACK_Y = -1.75; // lower slot: results
const COLUMNS = 7;
const ROWS = 4;
const CELL = 0.5;
const BOARD = { x: 2.75, y: -0.55, z: -0.75 };
const TODAY = { column: 2, row: 2 };

export const posterProgress = 0.66;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: FLOOR, radius: 7.5 });
  const gloss = (color: THREE.ColorRepresentation, roughness = 0.42) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const pink = gloss(accent);
  const cream = gloss('#DCE6E1');
  const casing = gloss('#174753', 0.6);
  const teal = gloss('#3F8795');
  const dark = new THREE.MeshBasicMaterial({ color: '#03141A' });
  const box = (w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, r = 0.07) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  // --- the wall, cut into three pieces so the slots are real holes ---
  const SLOT = 0.86;
  const top = 2.6;
  const cuts = [[top, OUT_Y + SLOT / 2], [OUT_Y - SLOT / 2, BACK_Y + SLOT / 2], [BACK_Y - SLOT / 2, FLOOR]] as const;
  for (const [a, b] of cuts) scene.add(box(0.34, a - b, 3.4, casing, 0, (a + b) / 2, 0, 0.05));
  // The slots are only as deep as a slip; fill in behind and in front of them.
  for (const y of [OUT_Y, BACK_Y]) scene.add(box(0.33, SLOT + 0.1, 1.3, casing, 0, y, -1.04, 0.02), box(0.33, SLOT + 0.1, 0.9, casing, 0, y, 1.24, 0.02));

  // --- the model: sealed, one mouth, one tray to read from ---
  const MODEL_X = -3.25;
  scene.add(box(2.3, 2.3, 2, cream, MODEL_X, 1.05, -0.3, 0.2));
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.95), dark);
  mouth.rotation.y = Math.PI / 2;
  mouth.position.set(MODEL_X + 1.152, OUT_Y, 0.2);
  const face = textPlane('Model', { size: 0.72, font: 'display', weight: 750, color: colors.ground });
  face.position.set(MODEL_X, 1.4, 0.702);
  const lamp = box(1.5, 0.16, 0.08, new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.3 }), MODEL_X, 0.72, 0.7, 0.03);
  const lampMaterial = lamp.material as THREE.MeshStandardMaterial;
  scene.add(mouth, face, lamp);

  const TRAY_Y = FLOOR + 0.27;
  scene.add(box(3.1, 0.54, 1.7, casing, MODEL_X, TRAY_Y, 0.2));
  const trayName = textPlane('Context', { size: 0.44 });
  trayName.position.set(MODEL_X, TRAY_Y, 1.052);
  scene.add(trayName);

  // --- slips of text ---
  const slip = (text: string, width: number, material: THREE.Material, size = 0.4) => {
    const group = new THREE.Group();
    const print = textPlane(text, { size, color: colors.ground, weight: 650 });
    print.position.z = 0.043;
    const sheet = box(width, 0.62, 0.08, material, 0, 0, 0, 0.03);
    sheet.receiveShadow = false; // the wall's shadow would cross the words
    group.add(sheet, print);
    scene.add(group);
    return group;
  };
  const goal = slip('Umbrella at 5 pm?', 2.8, cream);
  goal.position.set(MODEL_X, TRAY_Y + 0.58, 0.2);
  const claim = slip('I checked it', 1.95, cream, 0.36);
  const request = slip('get_calendar', 2.4, pink);
  const result = slip('17:00, Oslo', 2.2, cream);

  // --- your code: a gantry over a calendar ---
  const board = box(COLUMNS * CELL + 0.3, ROWS * CELL + 0.3, 0.2, casing, BOARD.x, BOARD.y, BOARD.z);
  const days = boxes(COLUMNS * ROWS, new THREE.MeshPhysicalMaterial({ roughness: 0.45, clearcoat: 0.4 }), [CELL - 0.08, CELL - 0.08, 0.12], 0.04);
  const cell = (column: number, row: number) => [
    BOARD.x + (column - (COLUMNS - 1) / 2) * CELL, BOARD.y + ((ROWS - 1) / 2 - row) * CELL,
  ] as const;
  scene.add(board, days);
  const BEAM_Y = 1.35;
  const BEAM_Z = -0.35;
  const left = BOARD.x - 1.95;
  const right = BOARD.x + 1.95;
  scene.add(box(4.1, 0.16, 0.16, teal, BOARD.x, BEAM_Y, BEAM_Z, 0.04));
  for (const x of [left, right]) scene.add(box(0.16, BEAM_Y - FLOOR, 0.16, teal, x, (BEAM_Y + FLOOR) / 2, BEAM_Z, 0.04));
  const carriage = box(0.62, 0.5, 0.42, teal, 0, BEAM_Y, BEAM_Z);
  const rod = box(0.09, 1, 0.09, cream, 0, 0, BEAM_Z, 0.02);
  const grip = box(0.4, 0.14, 0.3, pink, 0, 0, BEAM_Z, 0.03);
  scene.add(carriage, rod, grip);
  const codeName = label('Your code', { size: 0.62, font: 'display', weight: 750 });
  codeName.position.set(BOARD.x, 2.85, 0);
  scene.add(codeName);

  const plain = new THREE.Color('#2F6B78');
  const tone = new THREE.Color();
  const look = new THREE.Vector3();
  const [todayX, todayY] = cell(TODAY.column, TODAY.row);

  return {
    update({ progress: p, time, pointer }) {
      // Four steps, a quarter each: only words, a request, code runs it, text comes back.
      const says = range(p, 0.04, 0.12);
      const falls = range(p, 0.2, 0.26);
      claim.visible = says > 0 && falls < 1;
      claim.position.set(lerp(-3.2, -1.13, says), OUT_Y - falls * falls * 3.6, 0.2);
      claim.rotation.z = falls * -0.5;
      claim.scale.setScalar(Math.max(0.001, 1 - range(p, 0.24, 0.26)));

      const asks = range(p, 0.28, 0.4);
      const read = range(p, 0.5, 0.54);
      request.visible = asks > 0;
      request.position.set(lerp(-3.2, 1.95, asks), lerp(OUT_Y, 1.95, read), lerp(0.2, 0.25, asks));

      // The gantry only ever moves once it has a request to follow.
      const across = range(p, 0.53, 0.58);
      const down = range(p, 0.575, 0.615) - range(p, 0.64, 0.68);
      const homeX = right - 0.5;
      const x = lerp(homeX, todayX, across);
      const reach = lerp(BEAM_Y - 0.45, todayY + 0.3, down);
      carriage.position.x = rod.position.x = grip.position.x = x;
      rod.position.y = (BEAM_Y + reach) / 2;
      rod.scale.y = BEAM_Y - reach;
      grip.position.y = reach;

      const picked = range(p, 0.6, 0.63);
      for (let i = 0; i < COLUMNS * ROWS; i++) {
        const column = i % COLUMNS;
        const row = Math.floor(i / COLUMNS);
        const [cx, cy] = cell(column, row);
        const today = column === TODAY.column && row === TODAY.row;
        // Cells dip as the carriage passes over their column: it is searching, not guessing.
        const pass = across > 0 && across < 1 ? Math.max(0, 1 - Math.abs(cx - x) / 0.5) : 0;
        tone.copy(plain).lerp(cream.color, today ? picked : pass * 0.5);
        place(days, i, cx, cy, BOARD.z + 0.14 + pass * 0.1 + (today ? picked * 0.12 : 0), 1, tone);
      }

      const lifts = range(p, 0.625, 0.67);
      const falling = range(p, 0.76, 0.8);
      const home = range(p, 0.79, 0.88);
      result.visible = lifts > 0;
      result.scale.setScalar(Math.max(0.001, lerp(0.15, 1, lifts)));
      const seat = range(p, 0.87, 0.91);
      result.position.set(
        lerp(lerp(todayX, 1.9, falling), MODEL_X, home),
        lerp(lerp(todayY, BACK_Y, falling), TRAY_Y + 1.21, seat),
        lerp(BOARD.z + 0.3, 0.2, lifts) + (1 - home) * lifts * 0.25,
      );
      if (home > 0) result.position.z = lerp(0.45, 0.2, Math.min(1, home * 4));

      // The lamp is lit whenever the model is the one working.
      lampMaterial.emissiveIntensity = 0.15 + 0.75 * Math.max(says * (1 - falls), asks * (1 - range(p, 0.4, 0.44)), seat) + Math.sin(time * 3) * 0.04;

      const swing = range(p, 0.24, 0.42) * (1 - range(p, 0.74, 0.88));
      const angle = lerp(-0.2, 0.27, swing) + pointer.x * 0.06;
      const elevation = 0.17 + pointer.y * -0.03;
      const distance = 19.6;
      look.set(0.1, 0, 0);
      camera.position.set(Math.sin(angle) * Math.cos(elevation) * distance, look.y + Math.sin(elevation) * distance, Math.cos(angle) * Math.cos(elevation) * distance);
      camera.lookAt(look);
    },
  };
};

export default create;
