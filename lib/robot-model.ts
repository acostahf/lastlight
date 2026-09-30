import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type RobotRig = {
 head: THREE.Group;
 torso: THREE.Group;
 legs: THREE.Group[];
 arm: THREE.Group;
 arms: THREE.Group[];
 eyes: THREE.Mesh[];
 mouth: THREE.Mesh;
 signal: THREE.Mesh;
};

/** Shared, scene-owned parts for the small explorers. Forward is local +Z. */
export function createRobotKit(): {
 geometries: THREE.BufferGeometry[];
 materials: THREE.Material[];
 create: (body: THREE.Group, accent: THREE.Material, role: 'alpha' | 'fighter', melee?: boolean) => RobotRig;
} {
 // Eagerly create the caches so callers can register every resource for disposal.
 const round = new RoundedBoxGeometry(1, 1, 1, 2, .18);
 const helmet = new RoundedBoxGeometry(.66, .56, .49, 4, .22);
 // Round before flattening: a shallow box would cap its corner radius at depth/2.
 const visor = new RoundedBoxGeometry(1, 1, 1, 3, .42);
 const chest = new RoundedBoxGeometry(.385, .37, .286, 3, .09);
 const ball = new THREE.SphereGeometry(.5, 12, 8);
 const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 10);
 const smile = new THREE.TorusGeometry(.044, .007, 4, 14, Math.PI * .8);
 const geometries: THREE.BufferGeometry[] = [round, helmet, visor, chest, ball, cylinder, smile];

 const suit = new THREE.MeshStandardMaterial({color: '#e9eade', roughness: .53, metalness: .07});
 const joints = new THREE.MeshStandardMaterial({color: '#3e5060', roughness: .7, metalness: .25});
 const equipment = new THREE.MeshStandardMaterial({color: '#243843', roughness: .48, metalness: .35});
 const glass = new THREE.MeshStandardMaterial({color: '#0b1c27', roughness: .17, metalness: .42});
 const metal = new THREE.MeshStandardMaterial({color: '#adbec5', roughness: .4, metalness: .56});
 const face = new THREE.MeshBasicMaterial({color: '#bdfff0'});
 const reflection = new THREE.MeshStandardMaterial({color: '#8caeb8', roughness: .2, metalness: .5});
 const status = new THREE.MeshStandardMaterial({color: '#72ead0', emissive: '#72ead0', emissiveIntensity: .8, roughness: .3});
 const materials: THREE.Material[] = [suit, joints, equipment, glass, metal, face, reflection, status];

 function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, w = 1, h = 1, d = 1) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
 }

 function create(body: THREE.Group, accent: THREE.Material, role: 'alpha' | 'fighter', melee = false): RobotRig {
  const torso = new THREE.Group();
  torso.position.y = .75;
  body.add(torso);
  part(torso, chest, suit, 0, .017, 0);
  part(torso, round, joints, 0, -.24, 0, .305, .09, .215);
  part(torso, cylinder, joints, 0, .221, 0, .165, .08, .165);
  part(torso, round, accent, 0, .043, .148, .17, .09, .021);

  // A compact life-support pack and stripe stay readable from the rear camera.
  part(torso, round, suit, 0, .018, -.213, .285, .28, .15);
  part(torso, round, equipment, 0, -.009, -.294, .13, .063, .019);
  part(torso, round, accent, 0, .085, -.295, .255, .035, .02);

  const head = new THREE.Group();
  head.position.set(0, 1.19, .009);
  body.add(head);
  part(head, helmet, suit, 0, 0, 0);
  part(head, visor, glass, 0, -.012, .243, .535, .342, .086);
  for (const side of [-1, 1]) {
   // Shallow colored comms pods, rather than a whole colored helmet.
   part(head, ball, accent, side * .334, -.022, -.012, .089, .179, .174);
  }
  const eyes = [-1, 1].map(side => part(head, round, face, side * .099, .016, .291, .055, .074, .018));
  const mouth = part(head, smile, face, 0, -.067, .293);
  mouth.rotation.z = Math.PI * 1.1;
  part(head, round, reflection, -.127, .104, .289, .088, .014, .006).rotation.z = -.13;
  part(head, cylinder, metal, .196, .337, -.042, .023, .126, .023).rotation.z = -.12;
  const signal = part(head, ball, status, .206, .405, -.042, .061, .061, .061);

  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
   const leg = new THREE.Group();
   leg.position.set(side * .128, .44, 0);
   body.add(leg);
   part(leg, round, suit, 0, -.087, 0, .125, .17, .15);
   part(leg, ball, joints, 0, -.186, .002, .102, .10, .12);
   part(leg, round, suit, 0, -.265, .006, .13, .155, .16);
   part(leg, round, equipment, 0, -.367, .047, .177, .145, .248);
   part(leg, round, accent, 0, -.316, .033, .18, .027, .21);
   legs.push(leg);
  }

  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
   const arm = new THREE.Group();
   arm.position.set(side * .30, .87, 0);
   body.add(arm);
   part(arm, ball, joints, 0, -.008, 0, .139, .139, .139);
   part(arm, round, suit, 0, -.102, 0, .128, .178, .145);
   part(arm, ball, joints, 0, -.208, .006, .105, .098, .118);
   part(arm, round, suit, 0, -.297, .014, .127, .176, .15);
   part(arm, round, accent, 0, -.38, .014, .14, .031, .158);
   part(arm, ball, metal, 0, -.422, .017, .132, .106, .15);
   arms.push(arm);
  }
  const arm = arms[1];

  // Tools and weapons extend along -Y in the arm's rest pose. Rotating the arm
  // by -PI/2 around X therefore aims them along the robot's forward +Z axis.
  if (role === 'alpha') {
   part(arm, cylinder, equipment, 0, -.504, .016, .049, .19, .049);
   part(arm, round, metal, 0, -.609, .016, .16, .043, .075);
   for (const side of [-1, 1]) part(arm, round, metal, side * .06, -.653, .016, .041, .08, .075);
   part(arm, round, status, 0, -.522, .043, .052, .032, .014);
  } else if (melee) {
   part(arm, round, equipment, 0, -.44, .018, .059, .155, .072);
   part(arm, round, metal, 0, -.517, .018, .192, .037, .08);
   part(arm, round, metal, 0, -.677, .018, .072, .305, .062);
   part(arm, round, face, 0, -.681, .051, .027, .286, .008);
  } else {
   part(arm, round, equipment, 0, -.438, -.012, .068, .14, .096);
   part(arm, round, metal, 0, -.546, .015, .148, .223, .16);
   part(arm, cylinder, equipment, 0, -.711, .015, .061, .13, .061);
   part(arm, cylinder, status, 0, -.785, .015, .073, .021, .073);
  }
  return {head, torso, legs, arm, arms, eyes, mouth, signal};
 }

 return {geometries, materials, create};
}
