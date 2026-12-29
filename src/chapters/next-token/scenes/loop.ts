import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { curve, label, lerp, range, studio, textPlane } from '../../../engine/helpers';
import type { CreateScene } from '../../../engine/types';
import { shoot, type Shot } from '../shot';

// The text is a road. At its far end the candidates for the next token stand on pillars, as tall as they are
// likely. One steps down to extend the road, the others sink, and new pillars rise one place further on.
// Measured on GPT-2 small (2019). After the first token both roads always take the likeliest one.
type Pass = [string, number][];
const FIRST: Pass = [['cup', 16.4], ['mug', 5.1], ['glass', 5.0], ['bowl', 4.4]];
const CUP: Pass[] = [
  [[',', 24.3], ['and', 22.7], ['.', 11.8], ['board', 9.7]],
  [['and', 17.0], ['then', 7.7], ['but', 3.2]],
  [['then', 6.8], ['the', 5.3], ['I', 4.5]],
  [['sat', 3.2], ['poured', 2.8], ['she', 2.7]],
  [['down', 58.0], ['back', 14.5], ['up', 5.9]],
  [['on', 23.7], ['.', 16.0], [',', 8.1]],
  [['the', 64.4], ['her', 9.3], ['a', 8.5]],
  [['couch', 14.1], ['sofa', 8.4], ['bench', 8.3]],
  [['.', 32.5], [',', 24.7], ['and', 7.2]],
];
const MUG: Pass[] = [
  [[',', 29.6], ['and', 26.8], ['.', 16.5]],
  [['and', 16.1], ['then', 7.8], ['but', 3.3]],
  [['then', 6.7], ['the', 5.7], ['I', 4.7]],
  [['took', 3.2], ['he', 2.6], ['poured', 2.5]],
  [['a', 46.3], ['the', 12.4], ['it', 9.4]],
  [['sip', 26.8], ['deep', 18.6], ['seat', 6.7]],
  [['.', 42.7], ['of', 24.5], [',', 10.4]],
];

const PER_PERCENT = 0.055; // pillar height of one percent
const TALL = 0.62;
const LANE = 1.2; // between candidates
const CUP_Z = -1.3;
const MUG_Z = 2.1;
const START = -5.5;

export const posterProgress = 0.3;

const create: CreateScene = (ctx) => {
  const { scene, camera, colors, accent } = ctx;
  studio(ctx, { floor: 0, radius: 9 });

  const ceramic = () => new THREE.MeshPhysicalMaterial({ color: '#DCE6E1', roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const pale = new THREE.Color('#DCE6E1');
  const dim = new THREE.Color('#4F7C86');
  const plain = ceramic();
  const cupRoad = ceramic();
  const gold = new THREE.MeshPhysicalMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.2, roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const goldCup = gold.clone();
  const pillarMaterial = new THREE.MeshPhysicalMaterial({ color: '#2F6B78', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const track = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
  const pillarGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.04).translate(0, -0.5, 0); // hangs from its top

  const slab = (lines: string[], material: THREE.Material) => {
    const size = 0.48;
    const prints = lines.map((text) => textPlane(text, { size, color: colors.ground, weight: 660 }));
    const width = Math.max(0.36, Math.max(...prints.map((p) => p.geometry.parameters.width)) + 0.2);
    const height = lines.length > 1 ? lines.length * size + 0.24 : TALL;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, 0.24, 3, 0.06), material);
    mesh.castShadow = mesh.receiveShadow = true;
    const group = new THREE.Group();
    group.add(mesh, ...prints);
    prints.forEach((print, i) => print.position.set(
      (print.geometry.parameters.width - width) / 2 + (lines.length > 1 ? 0.1 : (width - print.geometry.parameters.width) / 2),
      ((lines.length - 1) / 2 - i) * size, 0.123));
    group.rotation.x = -0.22;
    scene.add(group);
    return { group, width, height };
  };

  const lead = slab(['She poured', 'the coffee', 'into the'], plain);
  lead.group.position.set(START + lead.width / 2, lead.height / 2, 0.1);
  const leadEnd = START + lead.width;
  const FORK = leadEnd + 0.75;

  // --- every candidate of every pass, built once and shown when its turn comes ---
  /** In steps: 1.5 is the middle of the second step. */
  interface Turn { rise: number; up: number; join: number; done: number }
  function option([text, percent]: [string, number], x: number, z: number, wins: boolean, material: THREE.Material) {
    const tile = slab([text], wins ? material : plain);
    const pillar = new THREE.Mesh(pillarGeometry, wins ? gold : pillarMaterial);
    pillar.castShadow = pillar.receiveShadow = true;
    const share = label(`${percent.toFixed(1)}%`, { size: 0.36, color: wins ? accent : colors.text });
    share.center.set(0, 0.5);
    scene.add(pillar, share);
    return { ...tile, pillar, share, x: x + tile.width / 2, z, wins, tall: percent * PER_PERCENT };
  }
  const passes: { turn: Turn; road: number; x: number; end: number; options: ReturnType<typeof option>[] }[] = [];
  /** The first of `pass` wins. Candidates stand from `lane` towards the camera. Returns where the road then ends. */
  function add(pass: Pass, road: number, x: number, turn: Turn, material: THREE.Material, lane = road) {
    const options = pass.map((o, i) => option(o, x, lane + i * LANE, i === 0, material));
    const end = x + options[0]!.width + 0.08;
    passes.push({ turn, road, x, end, options });
    return end;
  }
  function run(list: Pass[], road: number, from: number, begin: number, end: number, material: THREE.Material) {
    const each = (end - begin) / list.length;
    return list.reduce((x, pass, i) => {
      const t = begin + i * each;
      return add(pass, road, x, { rise: t, up: t + each * 0.4, join: t + each * 0.6, done: t + each }, material);
    }, from);
  }

  const forkTurn: Turn = { rise: 3.0, up: 3.25, join: 3.6, done: 3.82 };
  const afterCup = add(FIRST, CUP_Z, FORK, { rise: 0.02, up: 0.3, join: 0.66, done: 0.88 }, goldCup);
  const afterComma = add(CUP[0]!, CUP_Z, afterCup, { rise: 1.0, up: 1.25, join: 1.7, done: 1.86 }, cupRoad);
  const cupEnd = run(CUP.slice(1), CUP_Z, afterComma, 1.88, 2.42, cupRoad);
  const afterMug = add(FIRST.slice(1), MUG_Z, FORK, forkTurn, gold, CUP_Z + LANE);
  const mugEnd = run(MUG, MUG_Z, afterMug, 3.85, 4.5, plain);

  // --- the road itself: a lit strip from the prompt to the newest token ---
  const strip = (z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.07).translate(0.5, 0, 0), track);
    mesh.position.set(FORK, 0.02, z + 0.24);
    const branch = curve(
      new THREE.Vector3(leadEnd, 0.03, 0.2), new THREE.Vector3(FORK + 0.02, 0.03, z + 0.24), track, new THREE.Vector3(0.12, 0, z * 0.32), 0.03);
    scene.add(mesh, branch);
    return { mesh, branch };
  };
  const cupStrip = strip(CUP_Z);
  const mugStrip = strip(MUG_Z);

  const middle = (START + cupEnd) / 2;
  const wide = (cupEnd - START) / 0.536 + 1.2;
  const near = START + 3;
  const S = 1 / 5;
  const shots: Shot[] = [
    [0, -0.3, 0.5, 12.5, near, 0.3, -0.1],
    [S * 0.5, -0.12, 0.6, 12.5, near, 0.3, 0.3],
    [S * 1.2, -0.08, 0.6, 13, near + 0.35, 0.3, 0.2],
    [S * 1.85, -0.08, 0.6, 13, near + 0.35, 0.3, 0.2],
    [S * 2.2, -0.16, 0.55, 15.5, cupEnd - 4.8, 0.5, -0.4],
    [S * 2.46, -0.06, 0.5, wide, middle, 0.2, 0],
    [S * 2.8, -0.06, 0.5, wide, middle, 0.2, 0],
    [S * 3.2, 0.1, 0.88, 12.5, near, 0.3, 0.3],
    [S * 3.8, 0.1, 0.88, 12.5, near, 0.3, 0.3],
    [S * 4.25, 0.12, 0.66, 15, mugEnd - 3.6, 0.2, 0.6],
    [S * 4.6, 0, 0.74, wide, middle, 0, 0.3],
  ];

  return {
    update(f) {
      const at = f.progress / S;

      // How far each road has got, and the ripple that reads the text before each prediction.
      let cupTo = FORK;
      let mugTo = FORK;
      let ripple = -99;
      let rippleRoad = 0;
      for (const { turn, road, x, end } of passes) {
        const joined = range(at, turn.join, turn.done);
        if (joined > 0) {
          if (road === CUP_Z) cupTo = lerp(x, end, joined); else mugTo = lerp(x, end, joined);
        }
        if (at > turn.rise - 0.02 && at < turn.up) {
          ripple = lerp(START, x + 0.4, (at - turn.rise + 0.02) / (turn.up - turn.rise + 0.02));
          rippleRoad = road;
        }
      }
      const lift = (x: number) => Math.exp(-(((x - ripple) / 0.55) ** 2)) * 0.16;
      lead.group.position.y = lead.height / 2 + lift(START + lead.width / 2);

      for (const { turn, road, options } of passes) {
        const joined = range(at, turn.join, turn.done);
        const sink = range(at, turn.join, lerp(turn.join, turn.done, 0.7));
        options.forEach((o, rank) => {
          const rise = range(at, turn.rise + (turn.up - turn.rise) * (0.25 + rank * 0.08), turn.up);
          const up = o.wins ? rise : rise * (1 - sink);
          o.group.visible = up > 0;
          o.share.visible = up > 0 && sink < 1;
          const top = lerp(-TALL - 0.1, o.wins ? o.tall * (1 - joined) : o.tall, up);
          o.pillar.visible = top > 0.005;
          if (!up) return;
          // A winner standing off its road hops across to it.
          const z = o.wins ? lerp(o.z, road, joined) : o.z;
          const hop = o.wins && o.z !== road ? Math.sin(joined * Math.PI) * 0.9 : 0;
          const read = joined === 1 && road === rippleRoad ? lift(o.x) : 0;
          o.group.position.set(o.x, top + hop + read + TALL / 2, z);
          o.pillar.position.set(o.x, top, o.z);
          o.pillar.scale.set(Math.max(0.3, o.width - 0.1), top + 0.3, 0.3);
          o.share.position.set(o.x + o.width / 2 + 0.1, top + TALL / 2, z);
          o.share.material.opacity = range(rise, 0.7, 1) * (1 - sink);
        });
      }

      for (const [{ mesh, branch }, to, turn] of [[cupStrip, cupTo, passes[0]!.turn], [mugStrip, mugTo, forkTurn]] as const) {
        branch.draw(range(at, turn.join, turn.done));
        mesh.visible = to > FORK;
        mesh.scale.x = Math.max(0.001, to - FORK);
      }

      // The first road steps back while the second is written, then both are lit.
      const back = range(at, 3.0, 3.25) * (1 - range(at, 4.45, 4.65));
      cupRoad.color.copy(pale).lerp(dim, back);
      goldCup.color.copy(accent).lerp(dim, back);
      goldCup.emissiveIntensity = 0.2 * (1 - back);

      shoot(camera, shots, f);
    },
  };
};

export default create;
