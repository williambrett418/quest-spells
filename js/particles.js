// One pooled, additive point cloud for all trails and bursts (a single draw call).
import * as THREE from 'three';

const vertexShader = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uScale;
  void main() {
    vColor = color;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * projectionMatrix[1][1] * uScale / max(-mv.z, 0.01);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vAlpha * smoothstep(1.0, 0.0, d);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * a, a);
  }
`;

const _c = new THREE.Color();

export class Particles {
  constructor(scene, max = 5000) {
    this.max = max;
    this.next = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.gravity = new Float32Array(max);
    this.startCol = new Float32Array(max * 3);
    this.endCol = new Float32Array(max * 3);
    this.fades = new Uint8Array(max); // 1 if the colour changes over the particle's life

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry = g;

    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uScale: { value: 500 } },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  // Pixel scale for point sizes: about half the render target height.
  setViewportHalfHeight(px) { this.material.uniforms.uScale.value = px; }

  // gravity: vertical acceleration (negative falls, positive rises like flame).
  // endHex: optional colour the particle shifts to by the end of its life.
  emit(p, v, hex, life = 0.6, size = 0.02, gravity = 0, endHex = -1) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    _c.setHex(hex);
    this.col.set([_c.r, _c.g, _c.b], i * 3);
    this.startCol.set([_c.r, _c.g, _c.b], i * 3);
    this.fades[i] = endHex >= 0 ? 1 : 0;
    if (endHex >= 0) {
      _c.setHex(endHex);
      this.endCol.set([_c.r, _c.g, _c.b], i * 3);
    }
    this.life[i] = this.maxLife[i] = life;
    this.baseSize[i] = size;
    this.gravity[i] = gravity;
  }

  burst(p, hex, count = 140) {
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.randomDirection().multiplyScalar(0.8 + Math.random() * 2.6);
      const tint = Math.random() < 0.2 ? 0xffffff : hex;
      this.emit(p, v, tint, 0.6 + Math.random() * 0.7, 0.015 + Math.random() * 0.025, -4);
    }
  }

  update(dt) {
    const drag = Math.max(0, 1 - 2.5 * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] += this.gravity[i] * dt;
      this.vel[k] *= drag; this.vel[k + 1] *= drag; this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = t;
      if (this.fades[i]) {
        const s = this.startCol;
        const e = this.endCol;
        this.col[k] = e[k] + (s[k] - e[k]) * t;
        this.col[k + 1] = e[k + 1] + (s[k + 1] - e[k + 1]) * t;
        this.col[k + 2] = e[k + 2] + (s[k + 2] - e[k + 2]) * t;
      }
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * t);
    }
    const a = this.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.aAlpha.needsUpdate = a.aSize.needsUpdate = true;
  }
}
