import * as THREE from 'three';

/** A dark petrol studio with softboxes, baked once and shared by every scene for reflections and fill light. */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#0A2E3A');
  const box = new THREE.BoxGeometry();
  const materials: THREE.MeshBasicMaterial[] = [];
  const softbox = (color: string, power: number, position: [number, number, number], size: [number, number, number]) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) });
    materials.push(material);
    const mesh = new THREE.Mesh(box, material);
    mesh.position.set(...position);
    mesh.scale.set(...size);
    room.add(mesh);
  };
  softbox('#FFF4E2', 7, [0, 9, 2], [9, 0.2, 5]); // overhead key
  softbox('#BFE6EA', 3.5, [-10, 3, 2], [0.2, 7, 5]); // cool left
  softbox('#FFE2B0', 2.5, [10, 2, -3], [0.2, 5, 7]); // warm right
  softbox('#DDF2F0', 1.6, [0, 3, 11], [12, 2, 0.2]); // front strip, for a line of light on flat faces
  softbox('#06222B', 1, [0, -8, 0], [30, 0.2, 30]); // floor
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.03);
  generator.dispose();
  box.dispose();
  for (const m of materials) m.dispose();
  return target;
}
