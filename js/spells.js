// ─────────────────────────────────────────────────────────────────────────────
//  SPELL HOOK: smart-home actions go here.
//
//  onSpellHit(targetId, colour) runs every time an orb hits a target.
//    targetId: a smart device's id ('alexa', 'lamp', … from its name in the
//              Smart home panel), or 'target-1', 'target-2', … for plain targets
//    colour:   'red' | 'blue' | 'green' | 'purple' | 'gold'
//
//  • Smart devices (Echo speakers, lights): handled by devices.js through
//    Voice Monkey. Speakers announce a spell line; any device can fire an
//    Alexa routine per colour (e.g. set a bulb red). Set up in "Smart home".
//
//  • Sky box (later): Sky Q / Sky Stream control goes over the local network,
//    and a browser page can't open raw TCP sockets. An HTTPS page also can't
//    call plain-HTTP LAN addresses. Run a small bridge on your network (Home
//    Assistant, Node-RED, or a tiny Node server with HTTPS) and fetch() that.
// ─────────────────────────────────────────────────────────────────────────────
import { toast } from './ui.js';
import { getDevice, deviceSpell } from './devices.js';

// Actions for ordinary targets, to fill in later:
// const ACTIONS = {
//   'target-1': { gold: () => skyBridge('play') },
// };

export function onSpellHit(targetId, colour) {
  console.log(`[spell] ${colour} hit ${targetId}`);

  const device = getDevice(targetId);
  if (device) {
    const sent = deviceSpell(targetId, colour);
    toast(sent ? `${colour} spell → ${device.name}` : `${colour} spell hit ${device.name}`);
    return;
  }

  toast(`${colour} spell hit ${targetId}`);
  // TODO: ACTIONS[targetId]?.[colour]?.();
}
