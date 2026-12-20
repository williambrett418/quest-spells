// Targets placed in the room, plus the reticle shown while placing one.
import * as THREE from 'three';

const RADIUS = 0.2; // hit sphere radius
const ringGeo = new THREE.TorusGeometry(0.16, 0.012, 10, 48);
const discGeo = new THREE.CircleGeometry(0.15, 40);
const dotGeo = new THREE.CircleGeometry(0.03, 20);

function labelSprite(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.font = 'bold 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 32, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false }));
  s.scale.setScalar(0.08);
  s.position.y = 0.24;
  return s;
}

const _closest = new THREE.Vector3();
const _seg = new THREE.Line3();

export class Targets {
  constructor(scene) {
    this.scene = scene;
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
  add(position, lookAt) {
    const id = `target-${this.nextId++}`;
    const object = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x222233, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false,
    });
    object.add(
      new THREE.Mesh(ringGeo, ringMat),
      new THREE.Mesh(discGeo, discMat),
      new THREE.Mesh(dotGeo, ringMat),
      labelSprite(id.split('-')[1]),
    );
    object.position.copy(position);
    if (lookAt) object.lookAt(lookAt.x, position.y, lookAt.z);
    this.scene.add(object);
    const target = { id, object, ringMat, discMat, flash: 0, radius: RADIUS, spawn: 0 };
    object.scale.setScalar(0.01);
    this.list.push(target);
    return target;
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

  flash(target, hex) {
    target.flash = 1;
    target.discMat.color.setHex(hex);
    target.ringMat.color.setHex(hex);
  }

  showReticle(position, lookAt, progress) {
    this.reticle.visible = true;
    this.reticle.position.copy(position);
    this.reticle.lookAt(lookAt);
    this.reticleFill.scale.setScalar(Math.max(0.01, progress));
  }

  hideReticle() { this.reticle.visible = false; }

  update(dt) {
    for (const t of this.list) {
      t.spawn = Math.min(1, t.spawn + dt * 4);
      const pulse = 1 + t.flash * 0.25;
      t.object.scale.setScalar(t.spawn * pulse);
      if (t.flash > 0) {
        t.flash = Math.max(0, t.flash - dt * 1.5);
        t.discMat.opacity = 0.45 + t.flash * 0.5;
        if (t.flash === 0) {
          t.ringMat.color.setHex(0xdddddd);
          t.discMat.color.setHex(0x222233);
        }
      }
    }
  }
}
