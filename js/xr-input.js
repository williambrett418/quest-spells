// Turns hand gestures into spell actions.
import * as THREE from 'three';
import { GESTURE } from './config.js';

//   caster: the palm-up hand with the orbs hovering above it
//   holder: the other hand, once it has grabbed an orb

const DISMISS_AFTER = 1.2; // seconds the caster's palm can be turned away before the orbs vanish

export class XRInput {
  constructor(hands, book, targets, camera) {
    this.hands = hands;
    this.book = book;
    this.targets = targets;
    this.camera = camera;
    this.aim = { hand: null, anchor: new THREE.Vector3(), timer: 0, done: false };
    this.caster = null;
    this.holder = null;
    this.awayTimer = 0;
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
        this.awayTimer = 0;
        book.conjure(h.palm);
      }
    }
  }

  updateCaster(dt) {
    const { caster, book } = this;
    if (caster.tracked) book.setAnchor(caster.palm);

    this.awayTimer = caster.tracked && caster.palmUp ? 0 : this.awayTimer + dt;
    if (this.awayTimer > DISMISS_AFTER || !book.hasHover) {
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

  // Point with one hand and hold still to place a target along the ray.
  updatePointing(dt) {
    const { aim, targets } = this;
    const head = this.camera.getWorldPosition(new THREE.Vector3());
    const hand = this.hands.list.find((h) => h.tracked && h.pointing && h !== this.holder && h !== this.caster);

    if (!hand) {
      aim.hand = null;
      aim.done = false;
      targets.hideReticle();
      return;
    }

    const spot = hand.pointOrigin.clone().addScaledVector(hand.pointDir, GESTURE.targetDistance);
    if (aim.hand !== hand || spot.distanceTo(aim.anchor) > GESTURE.pointWobble) {
      aim.hand = hand;
      aim.anchor.copy(spot);
      aim.timer = 0;
    }
    if (aim.done) { targets.hideReticle(); return; } // wait for the point to be released

    aim.timer += dt;
    const progress = Math.min(1, aim.timer / GESTURE.pointHold);
    targets.showReticle(aim.anchor, head, progress);
    if (progress >= 1) {
      targets.add(aim.anchor.clone(), head);
      aim.done = true;
      targets.hideReticle();
    }
  }

  updateHolder() {
    const { holder, book } = this;
    if (!book.held) { this.holder = null; return; }
    if (holder.tracked) {
      book.hold(holder.grabPoint);
      // Hold your hand out towards a target to select it: the ray runs from your eyes through the orb.
      const head = this.camera.getWorldPosition(new THREE.Vector3());
      book.setAim(head, holder.grabPoint.clone().sub(head));
    }
    if (holder.grabEnded || !holder.tracked) {
      book.release(holder.velocity);
      this.holder = null;
    }
  }
}
