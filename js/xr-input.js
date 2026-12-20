// Turns hand gestures into spell actions.
//   caster: the palm-up hand with the orbs hovering above it
//   holder: the other hand, once it has grabbed an orb

const DISMISS_AFTER = 1.2; // seconds the caster's palm can be turned away before the orbs vanish

export class XRInput {
  constructor(hands, book) {
    this.hands = hands;
    this.book = book;
    this.caster = null;
    this.holder = null;
    this.awayTimer = 0;
  }

  update(dt) {
    const { hands, book } = this;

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

    if (caster.palmUp && caster.pinchStarted) book.cycleColour();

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

  updateHolder() {
    const { holder, book } = this;
    if (!book.held) { this.holder = null; return; }
    if (holder.tracked) book.hold(holder.grabPoint);
    if (holder.grabEnded || !holder.tracked) {
      book.release?.(holder.velocity);
      this.holder = null;
    }
  }
}
