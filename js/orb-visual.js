// The look of a spell orb: a hot white core, a swirling energy shell with a
// bright rim, and two pulsing additive halos.
import * as THREE from 'three';
import { ORB } from './config.js';

function makeGlowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.15)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export const glowTexture = makeGlowTexture();
const coreGeometry = new THREE.SphereGeometry(ORB.radius * 0.45, 16, 12);
const shellGeometry = new THREE.SphereGeometry(ORB.radius, 32, 24);

const shellVertex = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const shellFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uPower;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vDir;
  void main() {
    float rim = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
    // Two interfering swirl bands make the surface look like moving energy
    float s1 = sin(vDir.y * 9.0 + uTime * 3.1 + sin(vDir.x * 7.0 + uTime * 2.3) * 2.0);
    float s2 = sin(vDir.z * 8.0 - uTime * 2.7 + sin(vDir.y * 6.0 - uTime * 1.9) * 2.0);
    float swirl = smoothstep(0.55, 1.0, s1 * 0.5 + 0.5) + smoothstep(0.6, 1.0, s2 * 0.5 + 0.5);
    vec3 col = uColor * (0.5 + rim * 2.2 + swirl * 0.8) + vec3(1.0) * swirl * 0.25;
    float a = clamp(0.3 + rim * 1.2 + swirl * 0.4, 0.0, 1.0) * uPower;
    gl_FragColor = vec4(col * a, a);
  }
`;

function haloSprite(hex, scale, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color: hex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity,
  }));
  s.scale.setScalar(scale);
  s.userData.base = scale;
  return s;
}

export class OrbVisual {
  // style: { speed, flicker } shell swirl speed and brightness flicker (see elements.js)
  constructor(hex, style = {}) {
    this.speed = style.speed ?? 1;
    this.flicker = style.flicker ?? 0;
    this.object = new THREE.Group();
    const white = new THREE.Color(0xffffff);

    this.core = new THREE.Mesh(coreGeometry, new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).lerp(white, 0.75),
    }));
    this.shell = new THREE.Mesh(shellGeometry, new THREE.ShaderMaterial({
      vertexShader: shellVertex,
      fragmentShader: shellFragment,
      uniforms: {
        uColor: { value: new THREE.Color(hex) },
        uTime: { value: Math.random() * 10 },
        uPower: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.halo = haloSprite(hex, ORB.radius * 6, 0.9);
    this.aura = haloSprite(hex, ORB.radius * 14, 0.3);
    this.object.add(this.aura, this.halo, this.shell, this.core);
    this.phase = Math.random() * Math.PI * 2;
  }

  // energy: 1 when hovering, brighter when held or flying
  update(dt, energy = 1) {
    const u = this.shell.material.uniforms;
    u.uTime.value += dt * this.speed;
    const t = u.uTime.value;
    const pulse = 1 + Math.sin(t * 5 + this.phase) * 0.08 + Math.sin(t * 13 + this.phase) * 0.04;
    this.halo.scale.setScalar(this.halo.userData.base * pulse * energy);
    this.aura.scale.setScalar(this.aura.userData.base * (2 - pulse) * energy);
    u.uPower.value = Math.min(1.4, energy) * (1 - this.flicker * Math.random());
  }

  dispose() {
    this.object.removeFromParent();
    for (const m of [this.core, this.shell, this.halo, this.aura]) m.material.dispose();
  }
}
