// Small glowing dots on your fingertips and palm, so you can see the headset
// is tracking your hands. The palm dot grows and turns gold as you hold it up
// to conjure orbs.
import * as THREE from 'three';
import { glowTexture } from './orb-visual.js';
import { GESTURE } from './config.js';

const TIPS = ['thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'];
const IDLE = new THREE.Color(0x99ccff);
const READY = new THREE.Color(0xffcc33);

function dot(size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture, color: IDLE, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  s.scale.setScalar(size);
  s.visible = false;
  return s;
}

export class HandGlow {
  constructor(scene, hands) {
    this.hands = hands;
    this.sets = hands.list.map(() => {
      const tips = TIPS.map(() => dot(0.018));
      const palm = dot(0.03);
      for (const s of [...tips, palm]) scene.add(s);
      return { tips, palm };
    });
  }

  update() {
    this.hands.list.forEach((hand, i) => {
      const { tips, palm } = this.sets[i];
      const on = hand.tracked;
      TIPS.forEach((name, k) => {
        const p = on && hand.joint(name);
        tips[k].visible = !!p;
        if (p) tips[k].position.copy(p);
      });
      palm.visible = on;
      if (!on) return;
      palm.position.copy(hand.palm);
      const charge = Math.min(1, hand._palmUpTimer / GESTURE.palmUpHold);
      palm.material.color.copy(IDLE).lerp(READY, charge);
      palm.scale.setScalar(0.03 + charge * 0.03);
    });
  }
}
