// Tunables in one place. Distances in metres, times in seconds.

export const COLOURS = [
  { name: 'red', hex: 0xff3344 },
  { name: 'blue', hex: 0x3388ff },
  { name: 'green', hex: 0x33ff88 },
  { name: 'purple', hex: 0xaa44ff },
  { name: 'gold', hex: 0xffcc33 },
];

export const ORB = {
  count: 5,
  radius: 0.03,
  spacing: 0.075, // distance between orb centres in the arc
  hoverHeight: 0.08, // height above the palm
  grabDistance: 0.08, // how close a grabbing hand must be to an orb
  lifetime: 6, // seconds a thrown orb lives
};

export const AIM = {
  selectDegrees: 18, // hold the orb out (and look) within this angle of a target to select it
  stickyFactor: 1.6, // a selected target stays selected out to selectDegrees × this
  graceSeconds: 0.2, // …and for this long after aim slips off it
  reachWeight: 0.65, // selection blend: reaching towards it vs looking at it
  minLook: 0.45, // targets must be roughly in view (cosine of the angle from your gaze)
  releaseDegrees: 75, // a selected target is hit by any throw within this angle of it
  coneDegrees: 35, // with nothing selected, throws this close (left/right) to a target lock on
  minSpeed: 4, // homing orbs fly at least this fast
  turnRate: 5, // how hard a homing orb steers towards its target
};

export const PHYSICS = {
  gravity: -9.8,
  drag: 0.15, // proportion of velocity lost per second
  restitution: 0.45, // floor bounce
  throwBoost: 1.4, // throws feel weak without some boost
  minThrowSpeed: 0.8, // slower releases just drop the orb
};

export const GESTURE = {
  palmUpDot: 0.65, // palm normal · world up
  palmUpHold: 0.4,
  palmDownDot: -0.3, // orbs go away when the palm faces this far down…
  palmDownHold: 0.25, // …for this long
  lostHold: 1.5, // or when the caster hand is untracked this long
  pinchOn: 0.025, // thumb-index tip distance
  pinchOff: 0.045,
  fistOn: 0.075, // mean fingertip-to-palm distance
  fistOff: 0.1,
  pointHold: 1.0,
  tagHold: 1.5, // pinch and hold this long on your Echo to tag it as Alexa
  pointWobble: 0.15, // max reticle drift (m) at targetDistance while holding
  targetDistance: 2.5,
};
