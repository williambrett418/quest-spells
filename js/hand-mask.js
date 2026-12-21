// Hand mask: invisible copies of your tracked hands that write only depth.
// Anything behind your real fingers (orbs, sparkles, arcs) is hidden, so
// effects sit in the scene instead of drawing over your hands in passthrough.
// Approach from Lumos AR (github.com/ardov/lumos-ar, MIT): capsules along each
// finger bone plus a thick slab for the palm.
import * as THREE from 'three';

const CHAINS = [
  ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
  ...['index', 'middle', 'ring', 'pinky'].map((f) => [
    `${f}-finger-metacarpal`, `${f}-finger-phalanx-proximal`, `${f}-finger-phalanx-intermediate`,
    `${f}-finger-phalanx-distal`, `${f}-finger-tip`,
  ]),
];
const BONES_PER_HAND = CHAINS.reduce((n, c) => n + c.length - 1, 0);
const JOINTS_PER_HAND = CHAINS.reduce((n, c) => n + c.length, 0);
const PALM_TRIS = 24; // 6 top, 6 bottom, 12 for the sides

const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

function instanced(geometry, count) {
  const mesh = new THREE.InstancedMesh(geometry, depthOnly, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10; // draw before everything else
  mesh.count = 0;
  return mesh;
}

export class HandMask {
  constructor(scene, hands) {
    this.hands = hands;
    this.bones = instanced(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), BONES_PER_HAND * 2);
    this.joints = instanced(new THREE.SphereGeometry(1, 8, 6), JOINTS_PER_HAND * 2);
    scene.add(this.bones, this.joints);

    this.palms = hands.list.map(() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PALM_TRIS * 9), 3).setUsage(THREE.DynamicDrawUsage));
      const mesh = new THREE.Mesh(g, depthOnly);
      mesh.frustumCulled = false;
      mesh.renderOrder = -10;
      mesh.visible = false;
      scene.add(mesh);
      return mesh;
    });
  }

  update() {
    let b = 0;
    let j = 0;
    this.hands.list.forEach((hand, h) => {
      const palm = this.palms[h];
      palm.visible = false;
      if (!hand.tracked) return;
      const joints = hand.group.joints;
      const at = (name) => {
        const jt = joints[name];
        return jt && jt.visible ? jt : null;
      };

      for (const chain of CHAINS) {
        for (let i = 0; i < chain.length; i++) {
          const a = at(chain[i]);
          if (!a) continue;
          const ra = a.jointRadius || 0.008;
          _m.compose(a.position, _q.identity(), _s.setScalar(ra));
          this.joints.setMatrixAt(j++, _m);
          const c = i + 1 < chain.length ? at(chain[i + 1]) : null;
          if (!c) continue;
          const r = (ra + (c.jointRadius || 0.008)) / 2;
          _dir.subVectors(c.position, a.position);
          const len = _dir.length();
          if (len < 1e-4) continue;
          _q.setFromUnitVectors(Y, _dir.divideScalar(len));
          _mid.addVectors(a.position, c.position).multiplyScalar(0.5);
          _m.compose(_mid, _q, _s.set(r, len, r));
          this.bones.setMatrixAt(b++, _m);
        }
      }
      palm.visible = this.buildPalm(palm, at, hand.palmNormal);
    });
    this.bones.count = b;
    this.joints.count = j;
    this.bones.instanceMatrix.needsUpdate = true;
    this.joints.instanceMatrix.needsUpdate = true;
  }

  // A thick hexagonal slab: wrist corners plus the four knuckles, around the palm centre.
  buildPalm(mesh, at, normal) {
    const wrist = at('wrist');
    const centre = at('middle-finger-metacarpal');
    const knuckles = ['index', 'middle', 'ring', 'pinky'].map((f) => at(`${f}-finger-phalanx-proximal`));
    if (!wrist || !centre || knuckles.some((k) => !k)) return false;

    const side = new THREE.Vector3().subVectors(knuckles[3].position, knuckles[0].position).multiplyScalar(0.37);
    const border = [
      wrist.position.clone().sub(side),
      ...knuckles.map((k) => k.position),
      wrist.position.clone().add(side),
    ];
    const n = normal.clone().multiplyScalar(THREE.MathUtils.clamp(side.length() * 0.58, 0.012, 0.02));
    const c = centre.position;
    const arr = mesh.geometry.attributes.position.array;
    let k = 0;
    const put = (...vs) => { for (const v of vs) { arr[k++] = v.x; arr[k++] = v.y; arr[k++] = v.z; } };
    const up = (v) => v.clone().add(n);
    const dn = (v) => v.clone().sub(n);
    for (let i = 0; i < 6; i++) {
      const a = border[i];
      const d = border[(i + 1) % 6];
      put(up(c), up(a), up(d));
      put(dn(c), dn(d), dn(a));
      put(up(a), dn(a), up(d));
      put(dn(a), dn(d), up(d));
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    return true;
  }
}
