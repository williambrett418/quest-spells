import * as THREE from 'three';
import { setupXR } from './xr.js';
import { Hands } from './hands.js';
import { Spellbook } from './orbs.js';
import { Particles } from './particles.js';
import { FX } from './fx.js';
import { SpellAudio } from './audio.js';
import { XRInput, followPose } from './xr-input.js';
import { Anchors } from './anchors.js';
import { AimArc } from './aim-arc.js';
import { HandMask } from './hand-mask.js';
import { HandGlow } from './hand-glow.js';
import { DebugHud } from './debug-hud.js';
import { Targets } from './targets.js';
import { onSpellHit } from './spells.js';
import { ORB } from './config.js';
import { DesktopInput } from './desktop.js';
import { setupDevicePanel, getDevice } from './devices.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0); // transparent, so passthrough shows in AR
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 50);
camera.position.set(0, 1.6, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(1, 3, 2);
scene.add(sun);

// Virtual room for desktop mode only; hidden in AR so the real room shows.
const desktopRoom = new THREE.Group();
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.MeshStandardMaterial({ color: 0x1a1a2e }),
);
floor.rotation.x = -Math.PI / 2;
floor.name = 'floor';
const wall = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 6),
  new THREE.MeshStandardMaterial({ color: 0x24243e }),
);
wall.position.set(0, 3, -5);
wall.name = 'wall';
desktopRoom.add(floor, wall, new THREE.GridHelper(20, 40, 0x444477, 0x2a2a44));
scene.add(desktopRoom);

setupDevicePanel();

// Always fetch the newest app files, so a normal reload picks up updates (see sw.js).
navigator.serviceWorker?.register('sw.js').catch((err) => console.warn('[sw]', err));

const ui = {
  status: document.getElementById('status'),
  button: document.getElementById('enter-ar'),
};

setupXR(renderer, {
  button: ui.button,
  status: ui.status,
  onStart: (session) => {
    desktopRoom.visible = false;
    // Bring back device targets anchored in earlier sessions
    anchors.restoreAll((id) => {
      const device = getDevice(id);
      if (!device) return null;
      let target = null;
      return (p, q) => {
        if (!target || !targets.list.includes(target)) target = targets.placeDevice(device, p, null);
        followPose(target)(p, q);
      };
    });
    // If the headset recentres (e.g. a new boundary) before a target's anchor
    // exists, shift that target by the same amount so it keeps its real spot.
    renderer.xr.getReferenceSpace()?.addEventListener('reset', (e) => {
      if (!e.transform) return;
      const m = new THREE.Matrix4().fromArray(e.transform.inverse.matrix);
      for (const t of targets.list) {
        if (anchors.live.has(t.id)) continue;
        t.object.applyMatrix4(m);
      }
    });
    const layer = session.renderState.baseLayer;
    particles.setViewportHalfHeight(layer ? layer.framebufferHeight / 2 : 900);
  },
  onEnd: () => {
    anchors.endSession();
    desktopRoom.visible = true;
    camera.position.set(0, 1.6, 0);
    camera.rotation.set(0, 0, 0);
    setDesktopPointScale();
  },
});

function setDesktopPointScale() {
  particles.setViewportHalfHeight((window.innerHeight * renderer.getPixelRatio()) / 2);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (!renderer.xr.isPresenting) setDesktopPointScale();
});

const hands = new Hands(renderer, scene);
const particles = new Particles(scene);
setDesktopPointScale();
const fx = new FX(scene);
const audio = new SpellAudio();
const book = new Spellbook(scene, particles, fx);
const targets = new Targets(scene, particles);
book.viewer = camera;
book.targets = targets;
const anchors = new Anchors(renderer);
const aimArc = new AimArc(scene);
const handMask = new HandMask(scene, hands);
const handGlow = new HandGlow(scene, hands);
const hud = new DebugHud(scene);
const xrInput = new XRInput(hands, book, targets, camera, anchors);

const desktopInput = new DesktopInput(
  renderer.domElement, camera, book, targets, [floor, wall], () => renderer.xr.isPresenting,
);

// Spell sounds in the headset: pickup plus a loop while held, launch, impact.
book.onGrab = (orb) => {
  audio.play(orb.colour.name, 'pickup', orb.position);
  audio.startHold(orb.colour.name, () => orb.position);
};
book.onLaunch = (orb, thrown) => {
  audio.stopHold();
  if (thrown) audio.play(orb.colour.name, 'launch', orb.position);
};
book.onImpact = (orb) => audio.play(orb.colour.name, 'impact', orb.position);

// Orb-target collisions: burst in the orb's colour and call the spell hook.
book.onMove = (orb, from, to) => {
  const target = targets.hitTest(from, to, ORB.radius);
  if (!target) return false;
  book.explode(orb);
  targets.flash(target, orb.hex);
  onSpellHit(target.id, orb.colour.name);
  return true;
};

// Handy in the browser console for debugging.
window.questSpells = { THREE, scene, camera, book, targets, particles, hands, fx };

// A homing orb locks its target; otherwise light up the one the held orb is aimed at.
function updateTargetHighlight() {
  const homing = book.orbs.find((o) => o.state === 'flying' && o.homing);
  if (homing) targets.setHighlight(homing.homing, homing.hex, true);
  else if (book.selected) targets.setHighlight(book.selected, book.held.hex, false);
  else targets.setHighlight(null);
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;
  // Each step is guarded: an error shows on the in-headset panel instead of freezing everything.
  const g = (name, fn) => hud.guard(name, fn);
  if (renderer.xr.isPresenting) {
    g('hands', () => hands.update(dt, time));
    g('anchors', () => anchors.update());
    g('input', () => xrInput.update(dt));
    g('mask', () => handMask.update());
    g('glow', () => handGlow.update());
  } else {
    g('desktop', () => desktopInput.update());
  }
  g('orbs', () => book.update(dt));
  g('highlight', () => updateTargetHighlight());
  g('arc', () => aimArc.update(dt, book.selected && book.held?.position, book.selected?.object.position, book.held?.hex));
  g('targets', () => targets.update(dt));
  g('particles', () => particles.update(dt));
  g('fx', () => fx.update(dt));
  g('audio', () => {
    if (!book.held) audio.stopHold(); // e.g. the held orb faded away
    audio.update(dt, camera);
  });
  g('hud', () => hud.update(dt, {
    camera, session: renderer.xr.getSession(), hands, caster: xrInput.caster, holder: xrInput.holder,
    pinned: anchors.live.size, targetCount: targets.list.length,
  }));
  renderer.render(scene, camera);
});
