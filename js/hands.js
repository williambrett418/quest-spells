// Reads WebXR hand joints into simple per-hand gesture state.
// three.js sets joint.position/quaternion in reference-space coordinates,
// which equal world coordinates here (no camera rig).
import * as THREE from 'three';
import { GESTURE } from './config.js';

const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const UP = new THREE.Vector3(0, 1, 0);

class HandState {
  constructor(group) {
    this.group = group;
    this.handedness = null;
    this.tracked = false;

    this.palm = new THREE.Vector3();
    this.palmNormal = new THREE.Vector3();
    this.pinchPoint = new THREE.Vector3();
    this.grabPoint = new THREE.Vector3();
    this.pointOrigin = new THREE.Vector3();
    this.pointDir = new THREE.Vector3();
    this.velocity = new THREE.Vector3();

    this.palmUp = false;
    this.palmDot = 0; // palm normal · world up: 1 facing up, -1 facing down
    this.pinch = false;
    this.fist = false;
    this.pointing = false;
    this.grabbing = false;

    // One-frame edge flags
    this.pinchStarted = false;
    this.grabStarted = false;
    this.grabEnded = false;

    this._palmUpTimer = 0;
    this._history = []; // { t, p } samples of grabPoint, for throw velocity

    group.addEventListener('connected', (e) => {
      if (e.data.hand) this.handedness = e.data.handedness;
    });
    group.addEventListener('disconnected', () => { this.tracked = false; });
  }

  joint(name) {
    const j = this.group.joints?.[name];
    return j && j.visible ? j.position : null;
  }

  update(dt, time) {
    const wrist = this.joint('wrist');
    const knuckle = this.joint('middle-finger-phalanx-proximal');
    const thumb = this.joint('thumb-tip');
    const indexTip = this.joint('index-finger-tip');
    const meta = this.group.joints?.['middle-finger-metacarpal'];

    const wasPinch = this.pinch;
    const wasGrab = this.grabbing;
    this.tracked = !!(wrist && knuckle && thumb && indexTip && meta);

    if (!this.tracked) {
      this.palmUp = this.pinch = this.fist = this.pointing = this.grabbing = false;
      this._palmUpTimer = 0;
      this._history.length = 0;
      this.pinchStarted = this.grabStarted = false;
      this.grabEnded = wasGrab;
      return;
    }

    this.palm.copy(wrist).lerp(knuckle, 0.6);

    // WebXR joint axes: -Y points out of the palm.
    this.palmNormal.set(0, -1, 0).applyQuaternion(meta.quaternion);
    this.palmDot = this.palmNormal.dot(UP);
    const facingUp = this.palmDot > GESTURE.palmUpDot;
    this._palmUpTimer = facingUp ? this._palmUpTimer + dt : 0;
    this.palmUp = this._palmUpTimer >= GESTURE.palmUpHold;

    // Pinch, with hysteresis so it doesn't flicker
    const pinchDist = thumb.distanceTo(indexTip);
    this.pinch = wasPinch ? pinchDist < GESTURE.pinchOff : pinchDist < GESTURE.pinchOn;
    this.pinchPoint.copy(thumb).add(indexTip).multiplyScalar(0.5);

    // Fist: mean fingertip distance to palm centre
    let sum = 0;
    let n = 0;
    for (const f of FINGERS) {
      const tip = this.joint(`${f}-finger-tip`);
      if (tip) { sum += tip.distanceTo(this.palm); n++; }
    }
    const curl = n ? sum / n : 1;
    this.fist = this.fist ? curl < GESTURE.fistOff : curl < GESTURE.fistOn;

    this.grabbing = this.pinch || this.fist;
    this.grabPoint.copy(this.pinch ? this.pinchPoint : this.palm);

    // Pointing: index extended, the other three curled
    this.pointing = this.extension('index') > 1.45
      && ['middle', 'ring', 'pinky'].every((f) => this.extension(f) < 1.3);
    if (this.pointing) {
      const base = this.joint('index-finger-phalanx-proximal');
      this.pointOrigin.copy(indexTip);
      this.pointDir.copy(indexTip).sub(base).normalize();
    }

    this.pinchStarted = this.pinch && !wasPinch;
    this.grabStarted = this.grabbing && !wasGrab;
    this.grabEnded = !this.grabbing && wasGrab;

    this.trackVelocity(time);
  }

  // Ratio of tip-to-wrist over knuckle-to-wrist: about 1.8 when straight, about 1.1 when curled.
  extension(finger) {
    const wrist = this.joint('wrist');
    const tip = this.joint(`${finger}-finger-tip`);
    const base = this.joint(`${finger}-finger-phalanx-proximal`);
    if (!wrist || !tip || !base) return 0;
    return tip.distanceTo(wrist) / Math.max(base.distanceTo(wrist), 1e-4);
  }

  trackVelocity(time) {
    const h = this._history;
    h.push({ t: time, p: this.grabPoint.clone() });
    while (h.length > 2 && time - h[0].t > 0.12) h.shift();
    const first = h[0];
    const span = time - first.t;
    if (span > 0.01) this.velocity.copy(this.grabPoint).sub(first.p).divideScalar(span);
    else this.velocity.set(0, 0, 0);
  }
}

export class Hands {
  constructor(renderer, scene) {
    this.list = [0, 1].map((i) => {
      const group = renderer.xr.getHand(i);
      scene.add(group);
      return new HandState(group);
    });
  }

  update(dt, time) {
    for (const h of this.list) h.update(dt, time);
  }

  other(hand) {
    return this.list.find((h) => h !== hand);
  }
}

