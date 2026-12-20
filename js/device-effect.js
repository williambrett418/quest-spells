// Extra hit effect for smart-device targets (the rune circle around your Echo,
// lamp, …): shockwave rings rippling out from the rune circle and a column of
// sparkles rising from the device.
import * as THREE from 'three';

const waveGeo = new THREE.RingGeometry(0.96, 1, 64);

const _p = new THREE.Vector3();
const _v = new THREE.Vector3();

export class DeviceEffect {
  // target: the target record whose object (rune circle group) we decorate
  constructor(target, particles) {
    this.target = target;
    this.particles = particles;
    this.waves = [];
    this.energy = 0;
    this.hex = 0xffffff;
  }

  hit(hex) {
    this.hex = hex;
    this.energy = 1;
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({
        color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      }));
      m.scale.setScalar(0.2);
      m.userData.age = -i * 0.16;
      this.target.object.add(m); // in the rune circle's plane, facing you
      this.waves.push(m);
    }
  }

  update(dt) {
    if (this.energy > 0) {
      this.column(dt, this.energy);
      this.energy = Math.max(0, this.energy - dt / 2.5);
    }
    this.waves = this.waves.filter((m) => {
      const a = (m.userData.age += dt);
      if (a < 0) return true;
      m.scale.setScalar(0.2 + a * 0.8);
      m.material.opacity = Math.max(0, 0.9 * (1 - a / 1.0));
      if (a < 1.0) return true;
      m.removeFromParent();
      m.material.dispose();
      return false;
    });
  }

  // Sparkles spiralling up out of the device
  column(dt, e) {
    const centre = this.target.object.position;
    const n = Math.ceil(dt * 150 * e);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.05 + Math.random() * 0.05;
      _p.set(Math.cos(a) * r, 0, Math.sin(a) * r).add(centre);
      _v.set(-Math.sin(a) * 0.25, 0.6 + Math.random() * 0.9, Math.cos(a) * 0.25);
      const white = Math.random() < 0.25;
      this.particles.emit(_p, _v, white ? 0xffffff : this.hex, 0.6 + Math.random() * 0.6, 0.012 + Math.random() * 0.012);
    }
  }
}
