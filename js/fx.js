// Short-lived 3D effect pieces that particles can't do on their own:
// tumbling ice shards, fluttering leaves, and transient objects such as
// lightning strikes or expanding rune rings.
import * as THREE from 'three';

function leafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.011, 0.012, 0, 0.03);
  s.quadraticCurveTo(-0.011, 0.012, 0, 0);
  const g = new THREE.ShapeGeometry(s, 4);
  g.translate(0, -0.015, 0);
  return g;
}

export const leafGeo = leafGeometry();
export const shardGeo = new THREE.OctahedronGeometry(0.008, 0).scale(1, 2.4, 1);

const MATERIALS = {
  leaf: (hex) => new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true }),
  shard: (hex) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9 }),
};
const GEOMETRY = { leaf: leafGeo, shard: shardGeo };

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.pieces = [];
    this.transients = [];
  }

  // A physical piece: { kind: 'leaf' | 'shard', hex, life, gravity, drag, flutter }
  spawnPiece(kind, pos, vel, { hex = 0xffffff, life = 1.5, gravity = -9.8, drag = 0.5, flutter = 0, scale = 1 } = {}) {
    const mesh = new THREE.Mesh(GEOMETRY[kind], MATERIALS[kind](hex));
    mesh.position.copy(pos);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.pieces.push({
      mesh, vel: vel.clone(), life, maxLife: life, gravity, drag, flutter,
      spin: new THREE.Vector3().randomDirection().multiplyScalar(4 + Math.random() * 8),
      phase: Math.random() * 6,
    });
  }

  // Any Object3D that lives for `life` seconds. onUpdate(object, t01, dt) animates it.
  addTransient(object, life, onUpdate) {
    this.scene.add(object);
    this.transients.push({ object, life, maxLife: life, onUpdate });
  }

  update(dt) {
    this.pieces = this.pieces.filter((p) => {
      p.life -= dt;
      p.vel.y += p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      if (p.flutter) { // leaves sway side to side as they fall
        p.phase += dt * 5;
        p.vel.x += Math.cos(p.phase) * p.flutter * dt;
        p.vel.z += Math.sin(p.phase * 0.7) * p.flutter * dt;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.005) { // rest on the floor
        p.mesh.position.y = 0.005;
        p.vel.set(0, 0, 0);
        p.spin.multiplyScalar(0.9);
      }
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      p.mesh.material.opacity = Math.min(1, p.life / Math.min(0.5, p.maxLife)) * (p.mesh.material.userData.base ?? 1);
      if (p.life > 0) return true;
      p.mesh.removeFromParent();
      p.mesh.material.dispose();
      return false;
    });

    this.transients = this.transients.filter((t) => {
      t.life -= dt;
      t.onUpdate?.(t.object, 1 - Math.max(0, t.life) / t.maxLife, dt);
      if (t.life > 0) return true;
      t.object.removeFromParent();
      t.object.traverse((o) => { o.material?.dispose?.(); if (o.userData.ownGeometry) o.geometry.dispose(); });
      return false;
    });
  }
}
