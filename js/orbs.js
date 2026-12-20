// Spellbook: the orbs and everything they do. Input modules (XR hands or
// desktop mouse) call conjure / setAnchor / tryGrab / hold / release, so the
// spell logic doesn't depend on the input device.
import * as THREE from 'three';
import { AIM, COLOURS, ORB, PHYSICS } from './config.js';
import { OrbVisual } from './orb-visual.js';

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

class Orb {
  constructor(colour, slot) {
    this.colour = colour;
    this.hex = colour.hex;
    this.slot = slot;
    this.visual = new OrbVisual(colour.hex);
    this.object = this.visual.object;
    this.state = 'hover'; // hover | held | flying | fading | dead
    this.velocity = new THREE.Vector3();
    this.homing = null; // target the orb is locked on to
    this.age = 0;
    this.fade = 1;
  }

  get position() { return this.object.position; }
}

export class Spellbook {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;
    this.orbs = [];
    this.anchor = new THREE.Vector3();
    this.held = null;
    this.time = 0;
    this.viewer = null; // camera, used to turn the orb arc towards you
    this.targets = null; // Targets, used by aim assist
    this.onMove = null; // (orb, from, to) => true if the orb hit something
  }

  get hovering() { return this.orbs.filter((o) => o.state === 'hover'); }
  get hasHover() { return this.orbs.some((o) => o.state === 'hover'); }

  // One orb of each colour, in a fixed arc above the anchor (the palm).
  conjure(anchor) {
    if (this.hasHover || this.held) return;
    this.anchor.copy(anchor);
    COLOURS.forEach((colour, i) => {
      const orb = new Orb(colour, i);
      orb.object.scale.setScalar(0.01);
      this.orbs.push(orb);
      this.scene.add(orb.object);
    });
    this.layoutHover(0);
  }

  setAnchor(pos) { this.anchor.copy(pos); }

  dismiss() {
    for (const o of this.hovering) o.state = 'fading';
  }

  // Grab the nearest hovering orb within reach of point. The others fade out.
  tryGrab(point, reach = ORB.grabDistance) {
    let best = null;
    let bestD = reach;
    for (const o of this.hovering) {
      const d = o.position.distanceTo(point);
      if (d < bestD) { best = o; bestD = d; }
    }
    if (!best) return null;
    this.dismiss();
    best.state = 'held';
    best.object.scale.setScalar(1);
    this.held = best;
    return best;
  }

  hold(point) {
    if (this.held) this.held.position.copy(point);
  }

  // Let go of the held orb. A fast release is a throw, and locks on to a
  // target if the throw points roughly at one. A slow release just drops it.
  release(velocity) {
    const o = this.held;
    if (!o) return;
    this.held = null;
    const fast = velocity.length() >= PHYSICS.minThrowSpeed;
    o.velocity.copy(velocity).multiplyScalar(fast ? PHYSICS.throwBoost : 1);
    o.homing = fast ? this.pickTarget(o.position, o.velocity) : null;
    o.state = 'flying';
    o.age = 0;
  }

  // Aim assist: the target closest to the throw's horizontal direction,
  // inside the assist cone. Up/down angle is ignored, since throws are lobbed.
  pickTarget(from, velocity) {
    if (!this.targets) return null;
    const dir = _v.set(velocity.x, 0, velocity.z);
    if (dir.lengthSq() < 1e-4) return null;
    dir.normalize();
    const cosCone = Math.cos(THREE.MathUtils.degToRad(AIM.coneDegrees));
    let best = null;
    let bestScore = -Infinity;
    for (const t of this.targets.list) {
      const to = _w.subVectors(t.object.position, from);
      const dist = to.length();
      to.y = 0;
      if (to.lengthSq() < 1e-4) continue;
      const cos = to.normalize().dot(dir);
      if (cos < cosCone) continue;
      const score = cos - dist * 0.01; // prefer better-aimed, then nearer
      if (score > bestScore) { best = t; bestScore = score; }
    }
    return best;
  }

  // Fixed arc of orbs, side by side as you look at your palm.
  layoutHover(dt) {
    const hovering = this.hovering;
    const right = _w.set(1, 0, 0);
    if (this.viewer) {
      const head = this.viewer.getWorldPosition(_v);
      const toPalm = head.sub(this.anchor).negate();
      toPalm.y = 0;
      if (toPalm.lengthSq() > 1e-6) right.crossVectors(toPalm.normalize(), UP).normalize();
    }
    const towardViewer = new THREE.Vector3().crossVectors(right, UP); // outer orbs curve in towards you
    const mid = (ORB.count - 1) / 2;

    for (const o of hovering) {
      const k = o.slot - mid; // -2 … 2
      const bob = Math.sin(this.time * 2.2 + o.slot * 1.3) * 0.004;
      const target = new THREE.Vector3()
        .copy(this.anchor)
        .addScaledVector(right, k * ORB.spacing)
        .addScaledVector(UP, ORB.hoverHeight - Math.abs(k) * 0.012 + bob)
        .addScaledVector(towardViewer, Math.abs(k) * 0.015);
      if (dt === 0) o.position.copy(target);
      else o.position.lerp(target, Math.min(1, dt * 20));
      o.object.scale.setScalar(Math.min(1, o.object.scale.x + dt * 4));
    }
  }

  update(dt) {
    this.time += dt;
    this.layoutHover(dt);
    for (const o of this.orbs) {
      if (o.state === 'flying') this.fly(o, dt);
      if (o.state === 'hover') this.wisps(o, dt, 1);
      if (o.state === 'held') this.wisps(o, dt, 2);
      if (o.state === 'fading') {
        o.fade -= dt * 3;
        o.object.scale.setScalar(Math.max(0.001, o.fade));
        o.position.addScaledVector(UP, dt * 0.05);
        if (o.fade <= 0) o.state = 'dead';
      }
      const energy = o.state === 'held' ? 1.25 : o.state === 'flying' ? 1.4 : 1;
      o.visual.update(dt, energy);
    }
    this.removeDead();
  }

  fly(o, dt) {
    const p = o.position;
    const v = o.velocity;
    const prev = p.clone();

    if (o.homing) {
      // Steer towards the target. The steering gets stronger with time, so it always arrives.
      const speed = Math.max(v.length(), AIM.minSpeed);
      const desired = _v.subVectors(o.homing.object.position, p).normalize().multiplyScalar(speed);
      v.lerp(desired, Math.min(1, dt * AIM.turnRate * (1 + o.age * 4)));
    } else {
      v.y += PHYSICS.gravity * dt;
      v.multiplyScalar(Math.max(0, 1 - PHYSICS.drag * dt));
    }
    p.addScaledVector(v, dt);

    if (p.y < ORB.radius) { // bounce on the floor (y = 0 in local-floor space)
      p.y = ORB.radius;
      v.y = -v.y * PHYSICS.restitution;
      v.x *= 0.8;
      v.z *= 0.8;
    }

    if (this.onMove?.(o, prev, p)) return; // a collision consumed the orb
    this.trail(o, prev);

    o.age += dt;
    if (o.age > ORB.lifetime) o.state = 'fading';
  }

  // Comet trail: a few particles spread along the segment travelled this frame.
  trail(o, from) {
    const jitter = new THREE.Vector3();
    const at = new THREE.Vector3();
    for (let i = 0; i < 6; i++) {
      at.lerpVectors(from, o.position, Math.random());
      jitter.randomDirection().multiplyScalar(0.05 + Math.random() * 0.12);
      const hex = Math.random() < 0.25 ? 0xffffff : o.hex;
      this.particles.emit(at, jitter, hex, 0.35 + Math.random() * 0.4, 0.012 + Math.random() * 0.016);
    }
  }

  // Embers that drift up off a hovering or held orb.
  wisps(o, dt, rate) {
    const chance = dt * 14 * rate;
    if (Math.random() > chance) return;
    const at = _v.randomDirection().multiplyScalar(ORB.radius * 0.9).add(o.position);
    const vel = _w.randomDirection().multiplyScalar(0.03).addScaledVector(UP, 0.08);
    this.particles.emit(at, vel, o.hex, 0.5 + Math.random() * 0.4, 0.008 + Math.random() * 0.008);
  }

  // Remove an orb with a burst of particles in its colour.
  explode(o) {
    this.particles.burst(o.position, o.hex);
    o.state = 'dead';
  }

  removeDead() {
    const alive = [];
    for (const o of this.orbs) {
      if (o.state === 'dead') {
        if (o === this.held) this.held = null;
        o.visual.dispose();
      } else {
        alive.push(o);
      }
    }
    this.orbs = alive;
  }
}
