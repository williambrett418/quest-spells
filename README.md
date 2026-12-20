# Quest Spells

WebXR mixed-reality spell-throwing for Meta Quest, with hand tracking and passthrough.
Plain HTML and JavaScript, with three.js r170 from jsDelivr. There is no build step.

**Live:** https://williambrett418.github.io/quest-spells/

## In the headset (Quest Browser)

1. In Quest Settings, turn on **hand tracking**. Do a Space Setup if you haven't, so the floor height is right.
2. Open the live URL in the Quest Browser, tap **Enter mixed reality**, then put the controllers down.

| Gesture | Effect |
|---|---|
| Palm up (hold briefly) | 5 spell orbs (red, blue, green, purple, gold) appear in an arc above your palm |
| Pinch or make a fist near an orb with the other hand | Grabs it. The others vanish |
| Hold the orb out towards a target | That target lights up in the orb's colour (spinning runes, swirling sparkles) to show it's selected |
| Throw and open your hand | A throw roughly towards the selected target homes in on it. With nothing selected, a throw within 35° of a target still homes in. Other throws fly with gravity and bounces. A slow release just drops it |
| Point (index out, others curled) and hold ~1 s | Places a numbered target 2.5 m along your finger |
| Pinch on top of your Echo, hold ~1.5 s | Tags it as the **Alexa** target: a rune circle framing the device. Tag again to move it |
| Orb hits a target | Burst in the orb's colour, and `onSpellHit(targetId, colour)` fires |
| Orb hits the Alexa target | Shockwave rings and a sparkle column, and your Echo speaks a spell line (see below) |

## Desktop testing

Open the same URL in any browser.
<kbd>Space</kbd> conjures orbs. Drag an orb over a target to select it, then flick to throw.
<kbd>Shift</kbd>+click places a target, <kbd>Alt</kbd>+click places the Alexa target, and right-drag looks around.
`window.questSpells` exposes the scene, the spellbook and the targets in the console.

Run it locally with any static server (WebXR needs HTTPS or localhost):

```sh
python -m http.server 8000
```

## Alexa (Voice Monkey)

1. Make a free account at voicemonkey.io, link it to your Alexa account, and note your **API token**
   and the **Speaker** device ID for your Echo.
2. On the page (on the Quest, before entering mixed reality), open **Alexa (Voice Monkey)**,
   fill them in, then press **Save** and **Test announcement**.
3. Optional: for each colour, add a Voice Monkey **Routine Trigger** device ID. Then in the Alexa app,
   make a routine that runs when that trigger fires (for example, set the lights red).

When an orb hits the Alexa target, the Echo says a line for that colour ("Fire spell! Ouch, that is hot.")
and the colour's routine fires, if you set one. There's a 3-second cooldown.
Settings are stored in that browser's localStorage only, never in this repo.

The Echo has to be tagged again each session, because WebXR room coordinates reset when you enter.

## Smart-home hook

All actions go in [`js/spells.js`](js/spells.js):

```js
export function onSpellHit(targetId, colour) { /* 'target-1', 'red' … */ }
```

`'alexa'` hits go to [`js/voice-monkey.js`](js/voice-monkey.js). Other targets are still a stub. The comments explain
how a Sky box could be wired in later (through a local bridge). Don't commit API tokens: this repo and page are public.

## Code layout

| File | Purpose |
|---|---|
| `js/main.js` | Renderer, scene, loop and wiring |
| `js/xr.js` | Starts the immersive-AR session |
| `js/hands.js` | Joint data → palm-up, pinch, fist, point, velocity |
| `js/xr-input.js` | Gestures → spell actions |
| `js/desktop.js` | Mouse and keyboard → the same spell actions |
| `js/orbs.js` | Spellbook: conjure, grab, throw, aim assist, physics |
| `js/orb-visual.js` | Spell-orb look: energy shell shader, core and halos |
| `js/particles.js` | Pooled particles for trails and bursts |
| `js/targets.js` | Targets (rune circle, sparkles, selected glow), hit testing, placement reticle |
| `js/spells.js` | `onSpellHit` hook |
| `js/voice-monkey.js` | Alexa announcements and routine triggers, plus the settings panel |
| `js/alexa-effect.js` | Shockwave and sparkle-column hit effect for the Alexa target |
| `js/config.js` | Colours, gesture thresholds, aim assist and physics tunables |

## Known limits

- Targets sit at a fixed 2.5 m along your finger rather than snapping to real walls. They aren't saved between sessions.
- Floor bounces assume `y = 0` is the floor (`local-floor`). There's no collision with walls or furniture.
