// In-headset diagnostics: a small panel that floats below your view in AR.
// Page text can't be seen inside immersive mode, so this is the only way to
// tell whether hands are tracked, which features the headset granted, and
// whether anything has thrown an error.
import * as THREE from 'three';

const W = 512;
const H = 256;

export class DebugHud {
  constructor(scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.2),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: false }),
    );
    this.mesh.renderOrder = 100;
    this.mesh.visible = false;
    scene.add(this.mesh);

    this.errors = [];
    this.timer = 0;
    this.placed = false;
    this._goal = new THREE.Vector3();
    this._head = new THREE.Vector3();
    this._fwd = new THREE.Vector3();

    window.addEventListener('error', (e) => this.error(e.message));
    window.addEventListener('unhandledrejection', (e) => this.error(e.reason?.message || String(e.reason)));
  }

  error(msg) {
    const text = String(msg).slice(0, 60);
    if (this.errors[this.errors.length - 1] === text) return;
    this.errors.push(text);
    if (this.errors.length > 3) this.errors.shift();
    console.warn('[hud]', msg);
  }

  // Run fn, reporting (not throwing) any error so one broken part can't stop the frame.
  guard(name, fn) {
    try { fn(); } catch (err) { this.error(`${name}: ${err.message}`); }
  }

  update(dt, { camera, session, hands, caster, holder, pinned = 0, targetCount = 0 }) {
    this.mesh.visible = !!session;
    if (!session) { this.placed = false; return; }

    // Lazily follow the head: about 55 cm ahead and a little below eye level.
    camera.getWorldPosition(this._head);
    camera.getWorldDirection(this._fwd);
    this._fwd.y = 0;
    if (this._fwd.lengthSq() < 1e-4) this._fwd.set(0, 0, -1);
    this._fwd.normalize();
    this._goal.copy(this._head).addScaledVector(this._fwd, 0.55);
    this._goal.y -= 0.28;
    if (!this.placed) { this.mesh.position.copy(this._goal); this.placed = true; }
    else this.mesh.position.lerp(this._goal, Math.min(1, dt * 2));
    this.mesh.lookAt(this._head);

    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.2; // redraw five times a second

    const sources = [...session.inputSources];
    const handCount = sources.filter((s) => s.hand).length;
    const padCount = sources.length - handCount;
    const feats = session.enabledFeatures;
    const handFeat = feats ? (feats.includes('hand-tracking') ? 'yes' : 'NO') : '?';
    const anchorFeat = feats ? (feats.includes('anchors') ? 'yes' : 'no') : '?';

    const lines = [
      [`Inputs: ${handCount} hand(s), ${padCount} controller(s)`, handCount ? '#7f7' : '#f77'],
      [`Hand tracking granted: ${handFeat}   anchors: ${anchorFeat}`, handFeat === 'NO' ? '#f77' : '#ccc'],
      [`Targets pinned to room: ${pinned} of ${targetCount}`, pinned < targetCount ? '#fd6' : '#ccc'],
    ];
    for (const h of hands.list) {
      const name = h.handedness || '?';
      if (!h.tracked) { lines.push([`${name}: not tracked`, '#f77']); continue; }
      const role = h === caster ? ' [orbs]' : h === holder ? ' [holding]' : '';
      const flags = [h.palmUp && 'PALM UP', h.pinch && 'pinch', h.fist && 'fist', h.pointing && 'point']
        .filter(Boolean).join(' ');
      lines.push([`${name}: palm ${h.palmDot.toFixed(2)} ${flags}${role}`, h.palmDot > 0.65 ? '#7f7' : '#fff']);
    }
    if (padCount && !handCount) lines.push(['Put the controllers down to use hands', '#fd6']);
    for (const e of this.errors) lines.push([`ERR ${e}`, '#f66']);
    this.draw(lines);
  }

  draw(lines) {
    const c = this.ctx;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(10, 8, 24, 0.85)';
    c.beginPath();
    c.roundRect(0, 0, W, H, 20);
    c.fill();
    c.font = 'bold 24px system-ui, sans-serif';
    c.textBaseline = 'top';
    lines.slice(0, 9).forEach(([text, colour], i) => {
      c.fillStyle = colour;
      c.fillText(text, 16, 12 + i * 28, W - 32);
    });
    this.texture.needsUpdate = true;
  }
}
