// Aim arc: a glowing curve from the held orb to the selected target, with
// motes of light flowing along it. Idea from Lumos AR (github.com/ardov/lumos-ar, MIT).
import * as THREE from 'three';
import { glowTexture } from './orb-visual.js';

const MOTES = 42;
const LINE_SEGMENTS = 40;
const UP = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

export class AimArc {
  constructor(scene) {
    this.curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
    this.time = 0;
    this.fade = 0;
    this.color = new THREE.Color();

    const motePos = new Float32Array(MOTES * 3);
    const moteCol = new Float32Array(MOTES * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(motePos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(moteCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.028, map: glowTexture, vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINE_SEGMENTS + 1) * 3), 3));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));

    for (const o of [this.motes, this.line]) {
      o.frustumCulled = false;
      o.visible = false;
      scene.add(o);
    }
  }

  // Call every frame. from/to are world positions; pass null to fade the arc out.
  update(dt, from, to, hex) {
    this.time += dt;
    const on = !!(from && to);
    this.fade = THREE.MathUtils.clamp(this.fade + (on ? dt * 6 : -dt * 8), 0, 1);
    this.motes.visible = this.line.visible = this.fade > 0;
    if (!this.motes.visible) return;

    if (on) {
      const { v0, v1, v2 } = this.curve;
      v0.copy(from);
      v2.copy(to);
      const dist = from.distanceTo(to);
      v1.lerpVectors(from, to, 0.5).addScaledVector(UP, 0.08 + dist * 0.18); // a gentle lob
      this.color.setHex(hex);
    }

    const p = new THREE.Vector3();
    const pos = this.motes.geometry.attributes.position;
    const col = this.motes.geometry.attributes.color;
    for (let i = 0; i < MOTES; i++) {
      const u = (i / MOTES + this.time * 0.9) % 1; // motes flow towards the target
      this.curve.getPoint(u, p);
      pos.setXYZ(i, p.x, p.y, p.z);
      const bright = Math.sin(Math.PI * u) * (i % 3 === 0 ? 1 : 0.55) * this.fade;
      _c.copy(this.color).lerp(new THREE.Color(0xffffff), i % 3 === 0 ? 0.4 : 0).multiplyScalar(bright);
      col.setXYZ(i, _c.r, _c.g, _c.b);
    }
    pos.needsUpdate = col.needsUpdate = true;

    const lp = this.line.geometry.attributes.position;
    for (let i = 0; i <= LINE_SEGMENTS; i++) {
      this.curve.getPoint(i / LINE_SEGMENTS, p);
      lp.setXYZ(i, p.x, p.y, p.z);
    }
    lp.needsUpdate = true;
    this.line.material.color.copy(this.color).multiplyScalar(0.45 * this.fade);
  }
}
