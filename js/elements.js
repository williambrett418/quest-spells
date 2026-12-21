// Elemental looks for the spell orbs, so each colour reads as its spell:
//   red Fire · blue Frost · green Nature · purple Arcane · gold Lightning
// Each element can:
//   update(dt, rate)  ambient effects around a hovering/held orb (rate 0 = adornments only)
//   trail(dt, a, b)   effects along the path of a thrown orb
//   burst(pos)        impact effect
//   dispose()
import * as THREE from 'three';
import { ORB } from './config.js';
import { glowTexture } from './orb-visual.js';
import { runeTexture } from './targets.js';
import { leafGeo, shardGeo } from './fx.js';

const R = ORB.radius;
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// Emit `rate` per second smoothly across frames.
class Emitter {
  constructor() { this.debt = 0; }
  count(rate, dt) {
    this.debt += rate * dt;
    const n = Math.floor(this.debt);
    this.debt -= n;
    return n;
  }
}

class Element {
  constructor(orb, { particles, fx }) {
    this.orb = orb;
    this.particles = particles;
    this.fx = fx;
    this.time = Math.random() * 10;
    this.owned = []; // materials to dispose
  }
  get pos() { return this.orb.position; }
  surface(scale = 1) { return _p.randomDirection().multiplyScalar(R * scale).add(this.pos); }
  own(material) { this.owned.push(material); return material; }
  update(dt) { this.time += dt; }
  trail() {}
  burst() {}
  dispose() { for (const m of this.owned) m.dispose(); }
}

// ── Fire ────────────────────────────────────────────────────────────────────
class Fire extends Element {
  constructor(...a) { super(...a); this.flames = new Emitter(); this.embers = new Emitter(); }

  flame(at, scale = 1) {
    _v.set(rand(-0.04, 0.04), rand(0.12, 0.3), rand(-0.04, 0.04));
    this.particles.emit(at, _v, pick([0xfff4b0, 0xffd060, 0xffb030]), rand(0.3, 0.6), rand(0.024, 0.04) * scale, 0.6, 0xff2200);
  }

  update(dt, rate) {
    super.update(dt);
    for (let i = this.flames.count(110 * rate, dt); i > 0; i--) {
      const at = this.surface(0.75);
      at.y = Math.max(at.y, this.pos.y - R * 0.2); // flames come from the top half
      this.flame(at);
    }
    for (let i = this.embers.count(5 * rate, dt); i > 0; i--) {
      _v.set(rand(-0.08, 0.08), rand(0.2, 0.35), rand(-0.08, 0.08));
      this.particles.emit(this.surface(), _v, 0xffb050, rand(0.7, 1.1), 0.006, 0.15, 0xff3300);
    }
  }

  trail(dt, a, b) {
    for (let i = 0; i < 10; i++) this.flame(_d.lerpVectors(a, b, Math.random()).addScaledVector(_p.randomDirection(), R * 0.5), 1.3);
  }

  burst(pos) {
    for (let i = 0; i < 130; i++) {
      _v.randomDirection().multiplyScalar(rand(0.5, 2.2));
      this.particles.emit(pos, _v, pick([0xffffff, 0xfff0a0, 0xffc040]), rand(0.5, 0.9), rand(0.03, 0.055), 1.6, 0xff1a00);
    }
    for (let i = 0; i < 40; i++) {
      _v.randomDirection().multiplyScalar(rand(1, 3)).add(new THREE.Vector3(0, 1, 0));
      this.particles.emit(pos, _v, 0xffa040, rand(0.8, 1.4), 0.008, -2, 0xff2200);
    }
  }
}

// ── Frost ───────────────────────────────────────────────────────────────────
class Frost extends Element {
  constructor(...a) {
    super(...a);
    this.mist = new Emitter();
    this.twinkles = new Emitter();
    this.shardTimer = 0;
    const mat = this.own(new THREE.MeshBasicMaterial({ color: 0xdaf6ff, transparent: true, opacity: 0.9 }));
    this.crystals = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(shardGeo, mat);
      m.userData.i = i;
      this.orb.object.add(m);
      return m;
    });
  }

  update(dt, rate) {
    super.update(dt);
    const t = this.time;
    for (const m of this.crystals) { // crystals orbit on a tilted ring
      const i = m.userData.i;
      const a = t * 0.9 + (i / 6) * Math.PI * 2;
      m.position.set(Math.cos(a) * R * 1.7, Math.sin(a * 2 + i) * R * 0.45, Math.sin(a) * R * 1.7);
      m.rotation.set(t * 1.5 + i, t * 2 + i, 0.3);
    }
    for (let i = this.mist.count(16 * rate, dt); i > 0; i--) {
      _v.set(rand(-0.03, 0.03), rand(-0.06, -0.02), rand(-0.03, 0.03));
      this.particles.emit(this.surface(0.9), _v, 0xe0f4ff, rand(0.8, 1.3), rand(0.018, 0.03), -0.08, 0x2f6fd0);
    }
    for (let i = this.twinkles.count(8 * rate, dt); i > 0; i--) {
      this.particles.emit(this.surface(rand(1.2, 2.4)), _v.set(0, -0.01, 0), 0xffffff, rand(0.25, 0.45), 0.009);
    }
  }

  trail(dt, a, b) {
    for (let i = 0; i < 6; i++) {
      _v.set(rand(-0.1, 0.1), rand(-0.1, 0.05), rand(-0.1, 0.1));
      this.particles.emit(_d.lerpVectors(a, b, Math.random()), _v, pick([0xffffff, 0xcdeeff]), rand(0.5, 0.9), rand(0.008, 0.014), -0.6, 0x5aa8ff);
    }
    this.shardTimer -= dt;
    if (this.shardTimer <= 0) {
      this.shardTimer = 0.07;
      this.fx.spawnPiece('shard', b, _v.set(rand(-0.3, 0.3), rand(0, 0.3), rand(-0.3, 0.3)), { hex: 0xcff4ff, life: 0.7, gravity: -4, scale: 0.7 });
    }
  }

  burst(pos) {
    for (let i = 0; i < 16; i++) {
      _v.randomDirection().multiplyScalar(rand(0.8, 2.4)).add(new THREE.Vector3(0, 0.8, 0));
      this.fx.spawnPiece('shard', pos, _v, { hex: pick([0xe8fbff, 0xb5e6ff]), life: rand(1.4, 2.2), gravity: -9.8, drag: 0.3, scale: rand(0.9, 1.6) });
    }
    for (let i = 0; i < 90; i++) {
      _v.randomDirection().multiplyScalar(rand(0.3, 1.8));
      this.particles.emit(pos, _v, pick([0xffffff, 0xd8f2ff]), rand(0.6, 1.2), rand(0.015, 0.035), -0.4, 0x3b7fe0);
    }
  }
}

// ── Nature ──────────────────────────────────────────────────────────────────
const LEAF_GREENS = [0x55dd44, 0x8fe35a, 0x2fa83a];

class Nature extends Element {
  constructor(...a) {
    super(...a);
    this.pollen = new Emitter();
    this.leafTimer = 0;
    this.leaves = Array.from({ length: 5 }, (_, i) => {
      const m = new THREE.Mesh(leafGeo, this.own(new THREE.MeshBasicMaterial({ color: LEAF_GREENS[i % 3], side: THREE.DoubleSide })));
      m.userData.i = i;
      this.orb.object.add(m);
      return m;
    });
  }

  update(dt, rate) {
    super.update(dt);
    const t = this.time;
    for (const m of this.leaves) { // leaves flutter round the orb in a spiral
      const i = m.userData.i;
      const a = t * 1.1 + (i / 5) * Math.PI * 2;
      m.position.set(Math.cos(a) * R * 1.65, Math.sin(t * 1.6 + i * 1.3) * R * 0.6, Math.sin(a) * R * 1.65);
      m.rotation.set(Math.sin(t * 6 + i) * 0.5, -a, 0.6 + Math.sin(t * 4 + i) * 0.3);
    }
    for (let i = this.pollen.count(9 * rate, dt); i > 0; i--) {
      _v.set(rand(-0.03, 0.03), rand(0.03, 0.08), rand(-0.03, 0.03));
      this.particles.emit(this.surface(rand(1, 1.8)), _v, 0xf2ff8a, rand(0.9, 1.5), 0.007, 0.02, 0x4fc23a);
    }
  }

  trail(dt, a, b) {
    for (let i = 0; i < 4; i++) {
      _v.set(rand(-0.06, 0.06), rand(-0.02, 0.06), rand(-0.06, 0.06));
      this.particles.emit(_d.lerpVectors(a, b, Math.random()), _v, 0xb8ff70, rand(0.5, 0.8), 0.01, 0, 0x2f9a30);
    }
    this.leafTimer -= dt;
    if (this.leafTimer <= 0) {
      this.leafTimer = 0.06;
      this.fx.spawnPiece('leaf', b, _v.set(rand(-0.2, 0.2), rand(0, 0.2), rand(-0.2, 0.2)),
        { hex: pick(LEAF_GREENS), life: 1.6, gravity: -1.0, drag: 2.5, flutter: 1.5 });
    }
  }

  burst(pos) {
    for (let i = 0; i < 22; i++) {
      _v.randomDirection().multiplyScalar(rand(0.6, 2)).add(new THREE.Vector3(0, 0.8, 0));
      this.fx.spawnPiece('leaf', pos, _v, { hex: pick(LEAF_GREENS), life: rand(2.2, 3.2), gravity: -1.4, drag: 2.2, flutter: 2.2, scale: rand(1, 1.5) });
    }
    for (let i = 0; i < 70; i++) {
      _v.randomDirection().multiplyScalar(rand(0.3, 1.6));
      this.particles.emit(pos, _v, pick([0xf2ff8a, 0x9dff6a]), rand(0.6, 1.1), rand(0.012, 0.025), -0.5, 0x2f9a30);
    }
  }
}

// ── Arcane ──────────────────────────────────────────────────────────────────
const ARCANE = [0xffffff, 0xe0b0ff, 0xff90e8];

class Arcane extends Element {
  constructor(...a) {
    super(...a);
    this.stars = new Emitter();
    const plane = new THREE.PlaneGeometry(R * 3.4, R * 3.4);
    this.rings = [0, 1].map((i) => {
      const m = new THREE.Mesh(plane, this.own(new THREE.MeshBasicMaterial({
        map: runeTexture, color: 0xc477ff, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })));
      const g = new THREE.Group(); // tilt in the group, spin the plane
      g.rotation.set(i ? 1.1 : -0.5, i ? 0.6 : 0, i ? 0.3 : 1.2);
      g.add(m);
      this.orb.object.add(g);
      return m;
    });
  }

  update(dt, rate) {
    super.update(dt);
    this.rings[0].rotation.z += dt * 1.4;
    this.rings[1].rotation.z -= dt * 1.0;
    for (let i = this.stars.count(12 * rate, dt); i > 0; i--) {
      this.particles.emit(this.surface(rand(1.3, 2.8)), _v.set(0, 0.01, 0), pick(ARCANE), rand(0.35, 0.6), rand(0.008, 0.016), 0, 0x8a2be2);
    }
  }

  trail(dt, a, b) {
    for (let i = 0; i < 6; i++) {
      _v.randomDirection().multiplyScalar(0.03);
      this.particles.emit(_d.lerpVectors(a, b, Math.random()), _v, pick(ARCANE), rand(0.6, 1.0), rand(0.008, 0.016), 0, 0x7a1fd0);
    }
  }

  burst(pos) {
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({
      map: runeTexture, color: 0xd08cff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    ring.position.copy(pos);
    this.fx.addTransient(ring, 0.8, (o, t) => {
      o.scale.setScalar(0.1 + t * 0.8);
      o.material.rotation = t * 3;
      o.material.opacity = 1 - t;
    });
    for (let i = 0; i < 110; i++) {
      _v.randomDirection().multiplyScalar(rand(0.3, 1.8));
      this.particles.emit(pos, _v, pick(ARCANE), rand(0.6, 1.2), rand(0.01, 0.03), 0, 0x6a1bb8);
    }
  }
}

// ── Lightning ───────────────────────────────────────────────────────────────

// A jagged polyline from a to b by midpoint displacement.
function boltPath(a, b, jag, depth = 4) {
  let pts = [a.clone(), b.clone()];
  let amount = jag;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const mid = pts[i - 1].clone().lerp(pts[i], 0.5).add(_v.randomDirection().multiplyScalar(amount));
      next.push(mid, pts[i]);
    }
    pts = next;
    amount *= 0.5;
  }
  return pts;
}

// Glowing points packed along bolt polylines (reads as electricity in a headset).
class BoltCloud {
  constructor(maxPoints = 500, size = 0.008) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPoints * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.max = maxPoints;
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size, map: glowTexture, color: 0xfff0a0, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    this.points.userData.ownGeometry = true;
  }

  set(paths, step = 0.0035) {
    const attr = this.points.geometry.attributes.position;
    let n = 0;
    for (const pts of paths) {
      for (let i = 1; i < pts.length && n < this.max; i++) {
        const len = pts[i - 1].distanceTo(pts[i]);
        const k = Math.max(1, Math.ceil(len / step));
        for (let s = 0; s < k && n < this.max; s++) {
          _d.lerpVectors(pts[i - 1], pts[i], s / k);
          attr.setXYZ(n++, _d.x, _d.y, _d.z);
        }
      }
    }
    attr.needsUpdate = true;
    this.points.geometry.setDrawRange(0, n);
  }
}

class Lightning extends Element {
  constructor(...a) {
    super(...a);
    this.sparks = new Emitter();
    this.cloud = new BoltCloud(320, 0.01);
    this.own(this.cloud.points.material);
    this.orb.object.add(this.cloud.points); // local space: arcs follow the orb
    this.next = 0;
  }

  update(dt, rate) {
    super.update(dt);
    this.next -= dt;
    if (this.next <= 0) { // re-strike the arcs every few frames so they crackle
      this.next = rand(0.04, 0.09);
      const paths = [];
      const n = Math.random() < 0.15 ? 0 : 2 + ((Math.random() * 2) | 0);
      for (let i = 0; i < n; i++) {
        const dir = new THREE.Vector3().randomDirection();
        const a = dir.clone().multiplyScalar(R * 0.9);
        const b = dir.clone().multiplyScalar(R * rand(1.8, 2.8)).add(_v.randomDirection().multiplyScalar(R * 0.6));
        paths.push(boltPath(a, b, R * 0.35, 3));
      }
      this.cloud.set(paths);
    }
    for (let i = this.sparks.count(14 * rate, dt); i > 0; i--) {
      _v.randomDirection().multiplyScalar(rand(0.6, 1.4));
      this.particles.emit(this.surface(), _v, 0xffffff, rand(0.12, 0.28), 0.006, -3, 0xffc020);
    }
  }

  trail(dt, a, b) {
    for (let i = 0; i < 6; i++) {
      _v.randomDirection().multiplyScalar(rand(0.3, 1.0));
      this.particles.emit(_d.lerpVectors(a, b, Math.random()), _v, 0xffffff, rand(0.1, 0.25), 0.006, -3, 0xffb000);
    }
    if (Math.random() < 0.5) this.strike([[a.clone(), b.clone()]], 0.08, 0.02);
  }

  // Transient bolts in world space. ends: [[from, to], …]
  strike(ends, life, jag) {
    const cloud = new BoltCloud(900, 0.016);
    let regen = 0;
    const make = () => cloud.set(ends.map(([p, q]) => boltPath(p, q, jag, 4)));
    make();
    this.fx.addTransient(cloud.points, life, (o, t, dt) => {
      regen -= dt;
      if (regen <= 0) { regen = 0.05; make(); }
      o.material.opacity = 1 - t * t;
    });
  }

  burst(pos) {
    const ends = Array.from({ length: 6 }, () => [pos.clone(), pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(rand(0.15, 0.35)))]);
    this.strike(ends, 0.4, 0.05);
    for (let i = 0; i < 120; i++) {
      _v.randomDirection().multiplyScalar(rand(0.8, 3));
      this.particles.emit(pos, _v, pick([0xffffff, 0xfff3a0]), rand(0.2, 0.5), rand(0.006, 0.012), -6, 0xffa000);
    }
  }
}

const ELEMENTS = { red: Fire, blue: Frost, green: Nature, purple: Arcane, gold: Lightning };

// Orb shell styling per element: swirl speed and flicker.
export const SHELL_STYLE = {
  red: { speed: 2.2, flicker: 0.12 },
  blue: { speed: 0.5, flicker: 0 },
  green: { speed: 0.8, flicker: 0 },
  purple: { speed: 1.2, flicker: 0.05 },
  gold: { speed: 1.6, flicker: 0.45 },
};

export function createElement(name, orb, ctx) {
  const Kind = ELEMENTS[name] || Element;
  return new Kind(orb, ctx);
}
