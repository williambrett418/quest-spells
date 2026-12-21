// Mouse and keyboard fallback for testing in a normal browser.
//   Space: conjure   drag orb + release: throw
//   Shift+click: place a target   Alt+click: tag the next smart device   Ctrl+click: remove a target
//   right-drag: look around
import * as THREE from 'three';
import { ORB } from './config.js';
import { getDevice, nextDeviceToTag } from './devices.js';
import { toast } from './ui.js';

const PALM = new THREE.Vector3(0, 1.25, -0.5); // virtual palm, low in front of the camera
const FORWARD_BOOST = 1.5; // a mouse can't push forwards, so flick speed becomes depth

export class DesktopInput {
  constructor(dom, camera, book, targets, surfaces, isXR) {
    Object.assign(this, { dom, camera, book, targets, surfaces, isXR });
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.dragPlane = new THREE.Plane();
    this.history = [];
    this.dragging = false;
    this.looking = false;
    this.yaw = 0;
    this.pitch = 0;

    dom.addEventListener('pointerdown', (e) => this.onDown(e));
    dom.addEventListener('pointermove', (e) => this.onMove(e));
    dom.addEventListener('pointerup', (e) => this.onUp(e));
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  onKey(e) {
    if (this.isXR() || e.repeat) return;
    if (e.code === 'Space') { e.preventDefault(); this.book.conjure(this.palm()); }
  }

  // The virtual palm stays fixed relative to the camera.
  palm() {
    return PALM.clone().sub(new THREE.Vector3(0, 1.6, 0)).applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);
  }

  setRay(e) {
    const r = this.dom.getBoundingClientRect();
    this.mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.mouse, this.camera);
  }

  onDown(e) {
    if (this.isXR()) return;
    if (e.button === 2) { this.looking = true; this.dom.setPointerCapture(e.pointerId); return; }
    if (e.button !== 0) return;
    this.setRay(e);

    if (e.ctrlKey) { this.removeTarget(); return; }
    if (e.shiftKey || e.altKey) { this.placeTarget(e.altKey); return; }

    const ray = this.raycaster.ray;
    const orb = this.book.hovering
      .filter((o) => ray.distanceToPoint(o.position) < ORB.radius * 2.5)
      .sort((a, b) => a.position.distanceTo(ray.origin) - b.position.distanceTo(ray.origin))[0];
    if (!orb || !this.book.tryGrab(orb.position, 0.001)) return;

    const facing = this.camera.getWorldDirection(new THREE.Vector3());
    this.dragPlane.setFromNormalAndCoplanarPoint(facing, orb.position);
    this.dragging = true;
    this.history = [{ t: performance.now() / 1000, p: orb.position.clone() }];
    this.book.setAim(ray.origin, ray.direction);
    this.dom.setPointerCapture(e.pointerId);
  }

  onMove(e) {
    if (this.looking) {
      this.yaw -= e.movementX * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.004, -1.2, 1.2);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      return;
    }
    if (!this.dragging) return;
    this.setRay(e);
    const p = this.raycaster.ray.intersectPlane(this.dragPlane, new THREE.Vector3());
    if (!p) return;
    this.book.hold(p);
    this.book.setAim(this.raycaster.ray.origin, this.raycaster.ray.direction);
    const t = performance.now() / 1000;
    this.history.push({ t, p });
    while (this.history.length > 2 && t - this.history[0].t > 0.1) this.history.shift();
  }

  onUp(e) {
    if (this.looking && e.button === 2) { this.looking = false; return; }
    if (!this.dragging) return;
    this.dragging = false;

    const h = this.history;
    const now = performance.now() / 1000;
    const last = h[h.length - 1];
    const first = h[0];
    const span = Math.max(now - first.t, 0.016);
    const v = last.p.clone().sub(first.p).divideScalar(span);
    if (now - last.t > 0.1) v.set(0, 0, 0); // mouse stopped before release

    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    v.multiplyScalar(0.8).addScaledVector(forward, v.length() * FORWARD_BOOST);
    // Letting go over a selected target throws at it, even without a flick.
    const sel = this.book.selected;
    if (sel && v.length() < 3) {
      v.subVectors(sel.object.position, this.book.held.position).setY(0).normalize().multiplyScalar(3);
    }
    this.book.release(v);
  }

  removeTarget() {
    const t = this.targets.pointedAt(this.raycaster.ray.origin, this.raycaster.ray.direction, 0);
    if (!t) return;
    this.targets.dissolve(t);
    toast(t.device ? `${getDevice(t.id)?.name ?? 'Device'} untagged` : 'Target removed');
  }

  placeTarget(device = false) {
    const hit = this.raycaster.intersectObjects(this.surfaces, false)[0];
    if (!hit) return;
    const pos = hit.point.clone();
    if (hit.object.name === 'floor') pos.y = 0.25;
    else pos.addScaledVector(hit.face.normal, 0.05);
    if (!device) { this.targets.add(pos, this.camera.position); return; }
    const near = this.targets.deviceNear(pos);
    const d = near ? getDevice(near.id) : nextDeviceToTag(this.targets.deviceIds);
    if (!d) { toast('All devices are tagged'); return; }
    this.targets.placeDevice(d, pos, this.camera.position);
    toast(`${d.name} tagged`);
  }

  update() {
    if (this.isXR()) return;
    if (this.book.hasHover) this.book.setAnchor(this.palm());
  }
}
