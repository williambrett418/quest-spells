// ─────────────────────────────────────────────────────────────────────────────
//  SPELL HOOK: smart-home actions go here.
//
//  onSpellHit(targetId, colour) runs every time an orb hits a target.
//    targetId: 'target-1', 'target-2', … in the order you placed them
//    colour:   'red' | 'blue' | 'green' | 'purple' | 'gold'
//
//  Ideas for later:
//
//  • Alexa via Voice Monkey: each Voice Monkey "device" can trigger an Alexa
//    routine. Call its trigger URL with fetch(); check Voice Monkey's docs for
//    the current endpoint. Its token would be visible to anyone who opens this
//    public page, so keep the token out of the repo (for example, prompt for it
//    once and save it in localStorage) or call through your own small proxy.
//
//  • Sky box: Sky Q / Sky Stream control goes over the local network, and a
//    browser page can't open raw TCP sockets. An HTTPS page also can't call
//    plain-HTTP LAN addresses. Run a small bridge on your network (Home
//    Assistant, Node-RED, or a tiny Node server with HTTPS) and fetch() that.
// ─────────────────────────────────────────────────────────────────────────────
import { toast } from './ui.js';

// Example mapping, to fill in later:
// const ACTIONS = {
//   'target-1': { red: () => voiceMonkey('lights-red'), blue: () => voiceMonkey('lights-blue') },
//   'target-2': { gold: () => skyBridge('play') },
// };

export function onSpellHit(targetId, colour) {
  console.log(`[spell] ${colour} hit ${targetId}`);
  toast(`${colour} spell hit ${targetId}`);

  // TODO: ACTIONS[targetId]?.[colour]?.();
}
