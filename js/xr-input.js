// Turns hand gestures into spell actions.
import * as THREE from 'three';
import { GESTURE } from './config.js';
import { toast } from './ui.js';
import { getDevice, nextDeviceToTag } from './devices.js';

//   caster: the palm-up hand with the orbs hovering above it
//   holder: the other hand, once it has grabbed an orb

// Keeps a target where its room anchor says it is.
export function followPose(target) {
  return (p, q) => {
    target.object.position.set(p.x, p.y, p.z);
    target.object.quaternion.set(q.x, q.y, q.z, q.w);
  };
}

export class XRInput {
  constructor(hands, book, targets, camera, anchors) {
    this.anchors = anchors;
    this.hands = hands;
    this.book = book;
    this.targets = targets;
    this.camera = camera;
    this.aim = { hand: null, anchor: new THREE.Vector3(), timer: 0, done: false, victim: null };
    this.tag = { hand: null, anchor: new THREE.Vector3(), timer: 0, done: false };
    this.caster = null;
    this.holder = null;
    this.downTimer = 0;
    this.lostTimer = 0;
  }

  update(dt) {
    const { hands, book } = this;

    this.updatePointing(dt);

    if (this.holder) this.updateHolder();
    else if (this.caster) this.updateCaster(dt);
    else {
      const h = hands.list.find((x) => x.tracked && x.palmUp);
      if (h) {
        this.caster = h;
        this.downTimer = this.lostTimer = 0;
        book.conjure(h.palm);
      }
    }

    this.updateTagging(dt);
  }

  // Pinch and hold still on a device (Echo, lamp…) to tag it. Pinching near a
  // device you've already tagged moves it; otherwise the next untagged device
  // in the Smart home list is used.
  updateTagging(dt) {
    const { tag, targets } = this;
    const hand = this.hands.list.find((h) => h.tracked && h.pinch && !h.palmUp
      && h !== this.holder && h !== this.caster);
    if (!hand) { tag.hand = null; tag.done = false; return; }

    if (tag.hand !== hand || hand.pinchPoint.distanceTo(tag.anchor) > 0.03) {
      tag.hand = hand;
      tag.anchor.copy(hand.pinchPoint);
      tag.timer = 0;
    }
    if (tag.done) return;

    tag.timer += dt;
    const delay = 0.3; // quick pinches don't show anything
    if (tag.timer < delay) return;
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const progress = Math.min(1, (tag.timer - delay) / GESTURE.tagHold);
    targets.showReticle(tag.anchor, head, progress, 0.35);
    if (progress >= 1) {
      tag.done = true;
      targets.hideReticle();
      const near = targets.deviceNear(tag.anchor);
      const device = near ? getDevice(near.id) : nextDeviceToTag(targets.deviceIds);
      if (!device) { toast('All devices are tagged'); return; }
      // You pinch on top of the device, so centre the rune circle a little lower, on it.
      const t = targets.placeDevice(device, tag.anchor.clone().add(new THREE.Vector3(0, -0.05, 0)), head);
      // Anchor it to the room so it's still there next session
      this.anchors?.place(device.id, t.object.position, t.object.quaternion, followPose(t));
      toast(`${device.name} tagged`);
    }
  }

  updateCaster(dt) {
    const { caster, book } = this;
    if (caster.tracked) book.setAnchor(caster.palm); // orbs follow the palm wherever it moves

    // Orbs stay while the palm is roughly up. Turning it down, or losing tracking
    // for a while, sends them away.
    const down = caster.tracked && caster.palmDot < GESTURE.palmDownDot;
    this.downTimer = down ? this.downTimer + dt : 0;
    this.lostTimer = caster.tracked ? 0 : this.lostTimer + dt;
    if (this.downTimer > GESTURE.palmDownHold || this.lostTimer > GESTURE.lostHold || !book.hasHover) {
      book.dismiss();
      this.caster = null;
      return;
    }

    const other = this.hands.other(caster);
    if (other.tracked && other.grabStarted && book.tryGrab(other.grabPoint)) {
      this.holder = other;
      this.caster = null;
    }
  }

  // Point with one hand and hold still: at empty space to place a target along
  // the ray, or at an existing target (red reticle) to remove it.
  updatePointing(dt) {
    const { aim, targets } = this;
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const hand = this.hands.list.find((h) => h.tracked && h.pointing && h !== this.holder && h !== this.caster);

    if (!hand) {
      aim.hand = null;
      aim.done = false;
      aim.victim = null;
      targets.hideReticle();
      return;
    }

    const victim = aim.done ? aim.victim : targets.pointedAt(hand.pointOrigin, hand.pointDir);
    const spot = victim
      ? victim.object.position
      : hand.pointOrigin.clone().addScaledVector(hand.pointDir, GESTURE.targetDistance);
    if (aim.hand !== hand || victim !== aim.victim || (!victim && spot.distanceTo(aim.anchor) > GESTURE.pointWobble)) {
      aim.hand = hand;
      aim.victim = victim;
      aim.anchor.copy(spot);
      aim.timer = 0;
    }
    if (aim.done) { targets.hideReticle(); return; } // wait for the point to be released

    aim.timer += dt;
    const progress = Math.min(1, aim.timer / GESTURE.pointHold);
    if (victim) targets.showReticle(victim.object.position, head, progress, 1.3, 0xff4444);
    else targets.showReticle(aim.anchor, head, progress);
    if (progress < 1) return;

    aim.done = true;
    targets.hideReticle();
    if (victim) {
      this.anchors?.forget(victim.id); // devices: so it doesn't come back next session
      targets.dissolve(victim);
      toast(victim.device ? `${getDevice(victim.id)?.name ?? 'Device'} untagged` : 'Target removed');
    } else {
      const t = targets.add(aim.anchor.clone(), head);
      // Pin it to the room, so redrawing the boundary or recentring doesn't move it
      this.anchors?.place(t.id, t.object.position, t.object.quaternion, followPose(t), { persist: false });
    }
  }

  updateHolder() {
    const { holder, book } = this;
    if (!book.held) { this.holder = null; return; }
    if (holder.tracked) {
      book.hold(holder.grabPoint);
      // Hold your hand out towards a target to select it: the ray runs from your eyes through the orb.
      const head = this.camera.getWorldPosition(new THREE.Vector3());
      const gaze = this.camera.getWorldDirection(new THREE.Vector3());
      book.setAim(head, holder.grabPoint.clone().sub(head), gaze);
    }
    if (holder.grabEnded || !holder.tracked) {
      book.release(holder.velocity);
      this.holder = null;
    }
  }
}
