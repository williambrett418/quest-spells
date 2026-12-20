// ─────────────────────────────────────────────────────────────────────────────
//  SPELL HOOK: smart-home actions go here.
//
//  onSpellHit(targetId, colour) runs every time an orb hits a target.
//    targetId: 'alexa' for the Alexa marker on your Echo, otherwise
//              'target-1', 'target-2', … in the order you placed them
//    colour:   'red' | 'blue' | 'green' | 'purple' | 'gold'
//
//  • Alexa: handled by voice-monkey.js (announcement plus optional routine
//    per colour). Set it up in the "Alexa (Voice Monkey)" panel on the page.
//
//  • Sky box (later): Sky Q / Sky Stream control goes over the local network,
//    and a browser page can't open raw TCP sockets. An HTTPS page also can't
//    call plain-HTTP LAN addresses. Run a small bridge on your network (Home
//    Assistant, Node-RED, or a tiny Node server with HTTPS) and fetch() that.
// ─────────────────────────────────────────────────────────────────────────────
import { toast } from './ui.js';
import { alexaSpell } from './voice-monkey.js';

// Actions for ordinary targets, to fill in later:
// const ACTIONS = {
//   'target-1': { gold: () => skyBridge('play') },
// };

export function onSpellHit(targetId, colour) {
  console.log(`[spell] ${colour} hit ${targetId}`);

  if (targetId === 'alexa') {
    const sent = alexaSpell(colour);
    toast(sent ? `${colour} spell → Alexa` : `${colour} spell hit Alexa`);
    return;
  }

  toast(`${colour} spell hit ${targetId}`);
  // TODO: ACTIONS[targetId]?.[colour]?.();
}
