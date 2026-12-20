# Quest Spells

WebXR mixed-reality spell-throwing for Meta Quest, with hand tracking and passthrough.
Plain HTML and JavaScript, with three.js r170 from jsDelivr. There is no build step.

**Live:** https://williambrett418.github.io/quest-spells/

## In the headset (Quest Browser)

1. In Quest Settings, turn on **hand tracking**. Do a Space Setup if you haven't, so the floor height is right.
2. Open the live URL in the Quest Browser, tap **Enter mixed reality**, then put the controllers down.

| Gesture | Effect |
|---|---|
| Palm up (hold briefly) | 5 orbs appear above your palm |
| Pinch thumb and index on that hand | Cycles colour: red → blue → green → purple → gold |
| Pinch or make a fist near an orb with the other hand | Grabs it. The others vanish |
| Throw and open your hand | The orb flies with gravity, bounces and leaves a trail. A slow release just drops it |
| Point (index out, others curled) and hold ~1 s | Places a numbered target 2.5 m along your finger |
| Orb hits a target | Burst in the orb's colour, and `onSpellHit(targetId, colour)` fires |

## Desktop testing

Open the same URL in any browser.
<kbd>Space</kbd> conjures orbs. <kbd>C</kbd> or the mouse wheel cycles the colour. Drag an orb and flick to throw it.
<kbd>Shift</kbd>+click places a target, and right-drag looks around.
`window.questSpells` exposes the scene, the spellbook and the targets in the console.

Run it locally with any static server (WebXR needs HTTPS or localhost):

```sh
python -m http.server 8000
```

## Smart-home hook

All actions go in [`js/spells.js`](js/spells.js):

```js
export function onSpellHit(targetId, colour) { /* 'target-1', 'red' … */ }
```

It's a stub for now that logs the hit and shows a toast. The comments there explain how to wire up
Alexa (via Voice Monkey) and a Sky box (through a local bridge). Don't commit API tokens: this repo and page are public.

## Code layout

| File | Purpose |
|---|---|
| `js/main.js` | Renderer, scene, loop and wiring |
| `js/xr.js` | Starts the immersive-AR session |
| `js/hands.js` | Joint data → palm-up, pinch, fist, point, velocity |
| `js/xr-input.js` | Gestures → spell actions |
| `js/desktop.js` | Mouse and keyboard → the same spell actions |
| `js/orbs.js` | Spellbook: conjure, colour, grab, throw, physics |
| `js/particles.js` | Pooled particles for trails and bursts |
| `js/targets.js` | Targets, hit testing and the placement reticle |
| `js/spells.js` | `onSpellHit` hook |
| `js/config.js` | Colours, gesture thresholds and physics tunables |

## Known limits

- Targets sit at a fixed 2.5 m along your finger rather than snapping to real walls. They aren't saved between sessions.
- Floor bounces assume `y = 0` is the floor (`local-floor`). There's no collision with walls or furniture.
