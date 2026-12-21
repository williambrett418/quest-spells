// Targets placed in the room, plus the reticle shown while placing one.
// Each target has a turning rune circle and drifting sparkles. When it is
// selected (you hold an orb out towards it) or locked (an orb is homing in),
// it glows in that orb's colour.
import * as THREE from 'three';
import { DeviceEffect } from './device-effect.js';

const RADIUS = 0.2; // hit sphere radius
const IDLE_SPARKLE = 0xc8b8ff;
const ringGeo = new THREE.TorusGeometry(0.16, 0.012, 10, 48);
const discGeo = new THREE.CircleGeometry(0.15, 40);
const dotGeo = new THREE.CircleGeometry(0.03, 20);
const runeGeo = new THREE.PlaneGeometry(0.56, 0.56);

// Procedural rune circle: two rings with angular glyphs between them.
function makeRuneTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const mid = size / 2;
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  g.shadowColor = '#fff';
  g.shadowBlur = 6;

  g.lineWidth = 2;
  for (const r of [96, 122]) {
    g.beginPath();
    g.arc(mid, mid, r, 0, Math.PI * 2);
    g.stroke();
  }

  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const glyphs = 14;
  g.lineWidth = 2.5;
  for (let i = 0; i < glyphs; i++) {
    g.save();
    g.translate(mid, mid);
    g.rotate((i / glyphs) * Math.PI * 2);
    g.translate(0, -109);
    g.beginPath();
    g.moveTo(0, -8); g.lineTo(0, 8); // stem
    for (let k = 0; k < 2; k++) { // a couple of random branches
      const y = (rand() - 0.5) * 12;
      g.moveTo(0, y);
      g.lineTo((rand() < 0.5 ? -1 : 1) * (4 + rand() * 4), y + (rand() - 0.5) * 10);
    }
    g.stroke();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}
export const runeTexture = makeRuneTexture();

function labelSprite(text) {
  const w = 64 * Math.max(1, Math.ceil(text.length / 2));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.font = 'bold 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  s.scale.set(0.08 * (w / 64), 0.08, 1);
  s.position.y = 0.32;
  return s;
}

const _closest = new THREE.Vector3();
const _seg = new THREE.Line3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();

export class Targets {
  constructor(scene, particles) {
    this.scene = scene;
    this.particles = particles;
    this.list = [];
    this.nextId = 1;

    this.reticle = new THREE.Group();
    const outline = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
    this.reticleFill = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.reticle.add(outline, this.reticleFill);
    this.reticle.visible = false;
    scene.add(this.reticle);
  }

  // Place a target at position, turned to face lookAt (usually the player's head).
  // opts: { id, label, hollow } where hollow leaves the centre see-through
  // (used for device targets, so the rune circle frames your real Echo or lamp).
  add(position, lookAt, opts = {}) {
    const id = opts.id ?? `target-${this.nextId++}`;
    const object = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x222233, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false,
    });
    const runeMat = new THREE.MeshBasicMaterial({
      map: runeTexture, color: IDLE_SPARKLE, transparent: true, opacity: 0.35,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const rune = new THREE.Mesh(runeGeo, runeMat);
    rune.position.z = -0.005;
    object.add(rune, new THREE.Mesh(ringGeo, ringMat), labelSprite(opts.label ?? id.split('-')[1]));
    if (!opts.hollow) object.add(new THREE.Mesh(discGeo, discMat), new THREE.Mesh(dotGeo, ringMat));
    object.position.copy(position);
    if (lookAt) object.lookAt(lookAt.x, position.y, lookAt.z);
    object.scale.setScalar(0.01);
    this.scene.add(object);
    object.updateMatrixWorld();
    const target = {
      id, object, ringMat, discMat, rune, runeMat,
      radius: RADIUS, spawn: 0, flash: 0,
      glow: 0, // 0 idle … 1 fully selected
      glowHex: IDLE_SPARKLE,
      locked: false,
      sparkleDebt: 0,
    };
    this.list.push(target);
    return target;
  }

  // A smart-device target: a hollow rune circle framing the real device, with
  // its name and an extra hit effect. Placing the same device again moves it.
  placeDevice(device, position, lookAt) {
    this.remove(device.id);
    const target = this.add(position, lookAt, { id: device.id, label: device.name, hollow: true });
    target.device = true;
    target.effect = new DeviceEffect(target, this.particles);
    return target;
  }

  // Ids of devices tagged so far, and the device target (if any) near a point.
  get deviceIds() { return this.list.filter((t) => t.device).map((t) => t.id); }

  deviceNear(point, within = 0.4) {
    return this.list.find((t) => t.device && t.object.position.distanceTo(point) < within) || null;
  }

  // The target a pointing ray passes closest to (within reach of its rim), or null.
  pointedAt(origin, dir, slack = 0.12) {
    let best = null;
    let bestDist = Infinity;
    for (const t of this.list) {
      const toT = _v.subVectors(t.object.position, origin);
      const along = toT.dot(dir);
      if (along < 0.1) continue; // behind the hand
      const off = toT.addScaledVector(dir, -along).length() - along * 0.04; // a little wider when far away
      if (off < t.radius + slack && off < bestDist) { best = t; bestDist = off; }
    }
    return best;
  }

  // Remove a target with a little puff of grey sparks.
  dissolve(target) {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      _p.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
      target.object.localToWorld(_p);
      _v.subVectors(_p, target.object.position).normalize().multiplyScalar(0.3 + Math.random() * 0.5);
      _v.y += 0.3;
      this.particles.emit(_p, _v, 0xcccccc, 0.5 + Math.random() * 0.4, 0.015, -0.5, 0x333333);
    }
    this.remove(target.id);
  }

  remove(id) {
    const t = this.list.find((x) => x.id === id);
    if (!t) return;
    t.object.removeFromParent();
    this.list = this.list.filter((x) => x !== t);
  }

  // First target touched by a sphere of radius r moving from a to b, or null.
  // Checks the whole segment so fast orbs can't pass through a target between frames.
  hitTest(a, b, r) {
    _seg.set(a, b);
    for (const t of this.list) {
      _seg.closestPointToPoint(t.object.position, true, _closest);
      if (_closest.distanceTo(t.object.position) < t.radius + r) return t;
    }
    return null;
  }

  // Mark one target as selected (or locked on) in an orb's colour; null clears.
  setHighlight(target, hex, locked = false) {
    for (const t of this.list) {
      const on = t === target;
      t.selected = on;
      t.locked = on && locked;
      if (on) t.glowHex = hex;
    }
  }

  flash(target, hex) {
    target.effect?.hit(hex);
    target.flash = 1;
    target.discMat.color.setHex(hex);
    target.ringMat.color.setHex(hex);
    // A ring of sparkles bursting outwards from the rim
    const n = 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      _p.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0);
      target.object.localToWorld(_p);
      _v.subVectors(_p, target.object.position).normalize().multiplyScalar(1.6 + Math.random());
      this.particles.emit(_p, _v, i % 3 ? hex : 0xffffff, 0.6 + Math.random() * 0.3, 0.02, 0);
    }
  }

  // hex tints the reticle: white to place, red to remove.
  showReticle(position, lookAt, progress, scale = 1, hex = 0xffffff) {
    this.reticle.visible = true;
    for (const m of this.reticle.children) m.material.color.setHex(hex);
    this.reticle.scale.setScalar(scale);
    this.reticle.position.copy(position);
    this.reticle.lookAt(lookAt);
    this.reticleFill.scale.setScalar(Math.max(0.01, progress));
  }

  hideReticle() { this.reticle.visible = false; }

  update(dt) {
    for (const t of this.list) {
      t.spawn = Math.min(1, t.spawn + dt * 4);
      const want = t.selected ? 1 : 0;
      t.glow += (want - t.glow) * Math.min(1, dt * 8);
      t.effect?.update(dt);

      const beat = t.locked ? 0.5 + 0.5 * Math.sin(performance.now() / 70) : 0;
      const pulse = 1 + t.flash * 0.25 + t.glow * 0.06 + beat * 0.05;
      t.object.scale.setScalar(t.spawn * pulse);

      // Rune circle: faster spin, brighter and coloured when selected
      t.rune.rotation.z -= dt * (0.35 + t.glow * 2.8);
      t.runeMat.color.setHex(IDLE_SPARKLE).lerp(_c.setHex(t.glowHex), t.glow);
      t.runeMat.opacity = 0.35 + t.glow * 0.6 + beat * 0.2;
      t.rune.scale.setScalar(1 + t.glow * 0.12);

      if (t.flash > 0) {
        t.flash = Math.max(0, t.flash - dt * 1.5);
        t.discMat.opacity = 0.45 + t.flash * 0.5;
        if (t.flash === 0) t.discMat.color.setHex(0x222233);
      }
      if (t.flash === 0) t.ringMat.color.setHex(0xdddddd).lerp(_c.setHex(t.glowHex), t.glow);

      this.sparkle(t, dt);
    }
  }

  // Sparkles orbiting the rim and drifting up: a trickle when idle, a swirl when selected.
  sparkle(t, dt) {
    t.sparkleDebt += dt * (4 + t.glow * 70 + (t.locked ? 40 : 0));
    const hex = t.glow > 0.3 ? t.glowHex : IDLE_SPARKLE;
    while (t.sparkleDebt >= 1) {
      t.sparkleDebt -= 1;
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.06 + t.glow * 0.03;
      _p.set(Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.04);
      t.object.localToWorld(_p);
      // Tangential swirl (in the target's plane) plus a gentle rise
      _v.set(-Math.sin(a), Math.cos(a), 0).transformDirection(t.object.matrixWorld)
        .multiplyScalar(0.1 + t.glow * 0.35);
      _v.y += 0.06;
      const white = Math.random() < 0.2;
      this.particles.emit(_p, _v, white ? 0xffffff : hex, 0.5 + Math.random() * 0.6, 0.01 + Math.random() * 0.012 + t.glow * 0.006);
    }
  }
}
