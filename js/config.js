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
  radius: 0.035,
  arcRadius: 0.09, // spread of the orb arc above the palm
  hoverHeight: 0.08, // height above the palm
  grabDistance: 0.08, // how close a grabbing hand must be to an orb
  lifetime: 6, // seconds a thrown orb lives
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
  pinchOn: 0.025, // thumb-index tip distance
  pinchOff: 0.045,
  fistOn: 0.075, // mean fingertip-to-palm distance
  fistOff: 0.1,
  pointHold: 1.0,
  pointWobble: 0.15, // max reticle drift (m) at targetDistance while holding
  targetDistance: 2.5,
};
