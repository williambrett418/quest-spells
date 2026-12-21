// Persistent spatial anchors, so tagged devices stay put between sessions.
// When you tag a device, we anchor it to the room and ask the headset for a
// persistent handle (a UUID), which we save in localStorage. Next time you
// enter mixed reality, the headset restores the anchor from your room's
// Space Setup and the target reappears in the same place.
// WebXR Anchors module: frame.createAnchor, anchor.requestPersistentHandle,
// session.restorePersistentAnchor / deletePersistentAnchor.

const STORE = 'questSpells.anchors'; // { [targetId]: uuid }
const RESTORE_TRIES = 4;

function loadMap() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}

export class Anchors {
  constructor(renderer) {
    this.renderer = renderer;
    this.saved = loadMap();
    this.live = new Map(); // id -> { anchor, onPose }
    this.pending = []; // anchors to create on the next XR frame
  }

  get session() { return this.renderer.xr.getSession(); }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.saved)); } catch { /* storage blocked */ }
  }

  // Anchor something at a pose. onPose(position, orientation) is called whenever
  // the headset reports where the anchor is, so it stays fixed to the real room
  // even if the boundary is redrawn or the view recentred. Replaces any earlier
  // anchor for id. persist: also keep it for next session (Quest allows only 8).
  place(id, position, quaternion, onPose, { persist = true } = {}) {
    this.forget(id);
    this.pending.push({ id, position: position.clone(), quaternion: quaternion.clone(), onPose, persist });
  }

  forget(id) {
    const rec = this.live.get(id);
    if (rec) { rec.anchor.delete?.(); this.live.delete(id); }
    this.pending = this.pending.filter((p) => p.id !== id);
    const uuid = this.saved[id];
    if (uuid) {
      this.session?.deletePersistentAnchor?.(uuid).catch(() => {});
      delete this.saved[id];
      this.save();
    }
  }

  // On entering XR: bring back saved anchors. makeOnPose(id) returns the
  // callback for that id, or null if the thing no longer exists.
  async restoreAll(makeOnPose) {
    const session = this.session;
    if (!session?.restorePersistentAnchor) return;
    for (const [id, uuid] of Object.entries(this.saved)) {
      const onPose = makeOnPose(id);
      if (!onPose) { this.forget(id); continue; }
      const anchor = await this.restore(session, uuid);
      if (anchor && this.session === session && !this.live.has(id)) this.live.set(id, { anchor, onPose });
    }
  }

  // The room map can take a moment to load, so retry a few times.
  async restore(session, uuid) {
    for (let i = 0; i < RESTORE_TRIES; i++) {
      try {
        return await session.restorePersistentAnchor(uuid);
      } catch (err) {
        if (i === RESTORE_TRIES - 1) console.warn('[anchors] could not restore', uuid, err);
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    return null;
  }

  // Call every frame while in XR.
  update() {
    const frame = this.renderer.xr.getFrame();
    const ref = this.renderer.xr.getReferenceSpace();
    if (!frame || !ref) return;

    if (this.pending.length && frame.createAnchor) {
      for (const req of this.pending.splice(0)) this.create(frame, ref, req);
    }

    for (const { anchor, onPose } of this.live.values()) {
      if (frame.trackedAnchors && !frame.trackedAnchors.has(anchor)) continue;
      const pose = frame.getPose(anchor.anchorSpace, ref);
      if (pose) onPose(pose.transform.position, pose.transform.orientation);
    }
  }

  async create(frame, ref, { id, position: p, quaternion: q, onPose, persist }) {
    try {
      const pose = new XRRigidTransform({ x: p.x, y: p.y, z: p.z }, { x: q.x, y: q.y, z: q.z, w: q.w });
      const anchor = await frame.createAnchor(pose, ref);
      this.live.set(id, { anchor, onPose });
      if (persist && anchor.requestPersistentHandle) {
        this.saved[id] = await anchor.requestPersistentHandle();
        this.save();
      }
    } catch (err) {
      console.warn('[anchors] could not anchor', id, err);
    }
  }

  // On leaving XR: anchors belong to the session that made them.
  endSession() {
    this.live.clear();
    this.pending = [];
  }
}
