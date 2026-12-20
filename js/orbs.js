// Spellbook: the orbs and everything they do. Input modules (XR hands or
// desktop mouse) call conjure / setAnchor / cycleColour / tryGrab / hold /
// release, so the spell logic doesn't depend on the input device.
import * as THREE from 'three';
import { COLOURS, ORB, PHYSICS } from './config.js';
import { toast } from './ui.js';

const UP = new THREE.Vector3(0, 1, 0);

function makeGlowTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export const glowTexture = makeGlowTexture();
const coreGeometry = new THREE.SphereGeometry(ORB.radius, 20, 14);

class Orb {
  constructor(colour) {
    this.object = new THREE.Group();
    this.core = new THREE.Mesh(coreGeometry, new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }));
    this.glow.scale.setScalar(ORB.radius * 6);
    this.object.add(this.core, this.glow);
    this.state = 'hover'; // hover | held | flying | fading | dead
    this.velocity = new THREE.Vector3();
    this.age = 0;
    this.fade = 1;
    this.setColour(colour);
  }

  get position() { return this.object.position; }

  setColour(colour) {
    const { hex } = colour;
    this.colour = colour;
    this.hex = hex;
    this.core.material.color.setHex(hex).lerp(new THREE.Color(0xffffff), 0.35);
    this.glow.material.color.setHex(hex);
  }

  dispose() {
    this.object.removeFromParent();
    this.core.material.dispose();
    this.glow.material.dispose();
  }
}

export class Spellbook {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;
    this.colourIndex = 0;
    this.orbs = [];
    this.anchor = new THREE.Vector3();
    this.held = null;
    this.time = 0;
  }

  get colour() { return COLOURS[this.colourIndex]; }
  get hovering() { return this.orbs.filter((o) => o.state === 'hover'); }
  get hasHover() { return this.hovering.length > 0; }

  conjure(anchor) {
    if (this.hasHover || this.held) return;
    this.anchor.copy(anchor);
    for (let i = 0; i < ORB.count; i++) {
      const orb = new Orb(this.colour);
      orb.slot = i;
      orb.object.scale.setScalar(0.01);
      this.orbs.push(orb);
      this.scene.add(orb.object);
    }
    this.layoutHover(0);
  }

  setAnchor(pos) { this.anchor.copy(pos); }

  cycleColour(step = 1) {
    this.colourIndex = (this.colourIndex + step + COLOURS.length) % COLOURS.length;
    for (const o of this.orbs) if (o.state === 'hover' || o.state === 'held') o.setColour(this.colour);
    toast(`Colour: ${this.colour.name}`);
  }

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
    best.fade = 1;
    best.object.scale.setScalar(1);
    this.held = best;
    return best;
  }

  hold(point) {
    if (this.held) this.held.position.copy(point);
  }

  // Let go of the held orb. A fast release is a throw; a slow one just drops it.
  release(velocity) {
    const o = this.held;
    if (!o) return;
    this.held = null;
    const fast = velocity.length() >= PHYSICS.minThrowSpeed;
    o.velocity.copy(velocity).multiplyScalar(fast ? PHYSICS.throwBoost : 1);
    o.state = 'flying';
    o.age = 0;
  }

  // Lay hovering orbs out in a slowly turning ring above the anchor.
  layoutHover(dt) {
    const ring = this.hovering;
    const spin = this.time * 0.8;
    ring.forEach((o) => {
      const a = spin + (o.slot / ORB.count) * Math.PI * 2;
      const bob = Math.sin(this.time * 3 + o.slot) * 0.006;
      const target = new THREE.Vector3(
        Math.cos(a) * ORB.arcRadius,
        ORB.hoverHeight + bob,
        Math.sin(a) * ORB.arcRadius,
      ).add(this.anchor);
      if (dt === 0) o.position.copy(target);
      else o.position.lerp(target, Math.min(1, dt * 18));
      const s = o.object.scale.x;
      o.object.scale.setScalar(Math.min(1, s + dt * 4));
    });
  }

  update(dt) {
    this.time += dt;
    this.layoutHover(dt);
    for (const o of this.orbs) {
      if (o.state === 'flying') this.fly(o, dt);
      else if (o.state === 'held') this.sparkle(o, 1, 0.3);
      if (o.state === 'fading') {
        o.fade -= dt * 3;
        o.object.scale.setScalar(Math.max(0.001, o.fade));
        o.position.addScaledVector(UP, dt * 0.05);
        if (o.fade <= 0) o.state = 'dead';
      }
    }
    this.removeDead();
  }

  fly(o, dt) {
    const p = o.position;
    const v = o.velocity;
    const prev = p.clone();
    v.y += PHYSICS.gravity * dt;
    v.multiplyScalar(Math.max(0, 1 - PHYSICS.drag * dt));
    p.addScaledVector(v, dt);

    if (p.y < ORB.radius) { // bounce on the floor (y = 0 in local-floor space)
      p.y = ORB.radius;
      v.y = -v.y * PHYSICS.restitution;
      v.x *= 0.8;
      v.z *= 0.8;
    }

    if (this.onMove?.(o, prev, p)) return; // a collision consumed the orb
    this.sparkle(o, 4, 0.5, prev);

    o.age += dt;
    if (o.age > ORB.lifetime) o.state = 'fading';
  }

  // Trail particles, spread along the segment travelled this frame.
  sparkle(o, count, life, from = o.position) {
    const jitter = new THREE.Vector3();
    const at = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      at.lerpVectors(from, o.position, Math.random());
      jitter.randomDirection().multiplyScalar(0.05 + Math.random() * 0.1);
      this.particles.emit(at, jitter, o.hex, life * (0.6 + Math.random() * 0.6), 0.012 + Math.random() * 0.012);
    }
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
        o.dispose();
      } else {
        alive.push(o);
      }
    }
    this.orbs = alive;
  }
}
