# Quest Spells

WebXR mixed-reality spell-throwing for Meta Quest, with hand tracking and passthrough.
Plain HTML and JavaScript, with three.js r170 from jsDelivr. There is no build step.

**Live:** https://williambrett418.github.io/quest-spells/

## In the headset (Quest Browser)

1. In Quest Settings, turn on **hand tracking**. Do a Space Setup if you haven't, so the floor height is right.
2. Open the live URL in the Quest Browser, tap **Enter mixed reality**, then put the controllers down.

| Gesture | Effect |
|---|---|
| Palm up (hold briefly) | 5 spell orbs (red, blue, green, purple, gold) appear in an arc above your palm and follow it |
| Turn that palm down | The orbs go away |
| Pinch or make a fist near an orb with the other hand | Grabs it. The others vanish |
| Hold the orb out towards a target and look at it | That target lights up in the orb's colour, and a glowing arc links the orb to it |
| Throw and open your hand | A throw roughly towards the selected target homes in on it. With nothing selected, a throw within 35° of a target still homes in. Other throws fly with gravity and bounces. A slow release just drops it |
| Point (index out, others curled) and hold ~1 s | Places a numbered target 2.5 m along your finger |
| Point at an existing target and hold ~1 s | Removes it (the circle turns red). Works on tagged devices too, which also forgets their saved position |
| Pinch on top of a device, hold ~1.5 s | Tags the next smart device (Echo, lamp…) as a target: a named rune circle framing it |
| Orb hits a target | Burst in the orb's colour, and `onSpellHit(targetId, colour)` fires |
| Orb hits a device | Shockwave rings and a sparkle column. The Echo speaks a spell line, or the light changes colour (see below) |

## The five spells

| Orb | Element | Around the orb | Thrown | Impact | Echo sound |
|---|---|---|---|---|---|
| Red | Fire | Flames and embers | Fire streak | Rising fireball | Whoosh |
| Blue | Frost | Orbiting ice crystals, sinking mist | Snow and ice shards | Shattering shards | Glass crack |
| Green | Nature | Fluttering leaves, pollen | Trail of leaves | Leaves scatter and drift down | Birdsong |
| Purple | Arcane | Spinning rune rings, twinkling stars | Lingering starlight | Expanding rune ring | Chimes |
| Gold | Lightning | Crackling electric arcs, sparks | Bolts and sparks | Forking lightning strike | Thunder |

In the headset, each spell has its own sounds, coming from the orb: a pickup sound and a quiet loop while you hold it
(crackling fire, icy hiss, rustling leaves, magical hum, electric buzz), a launch sound, and an impact sound.
These are generated in the browser with Web Audio ([`js/audio.js`](js/audio.js)).

On an Alexa speaker, the sound plays first, then the spell line. Change the sounds under
**Smart home → Spell sounds** (any Alexa sound library ID, or `none`).

## Desktop testing

Open the same URL in any browser.
<kbd>Space</kbd> conjures orbs. Drag an orb over a target to select it, then flick to throw.
<kbd>Shift</kbd>+click places a target, <kbd>Alt</kbd>+click tags the next smart device, <kbd>Ctrl</kbd>+click removes a target, and right-drag looks around.
`window.questSpells` exposes the scene, the spellbook and the targets in the console.

Run it locally with any static server (WebXR needs HTTPS or localhost):

```sh
python -m http.server 8000
```

## Smart home: Alexa and lights (Voice Monkey)

Tag real devices in your room, then hit them with spells.

1. Make a free account at voicemonkey.io and link it to your Alexa account. Note your **API token**.
2. On the page (on the Quest, before entering mixed reality), open **Smart home (Voice Monkey)**.
   Enter the token and set up your devices:
   - **Alexa speaker:** the Voice Monkey **Speaker** device ID for your Echo. When hit, it speaks a line for
     that colour ("Ouch, that is hot.").
   - **Light** (lamp, bulb…): one Voice Monkey **Routine Trigger** device ID per colour. In the Alexa app,
     make a routine for each that sets the bulb to that colour.
   - Speakers can have per-colour routines too. Each device has a **Test** button. Press **Save** when done.
3. In the headset, pinch on top of each device and hold for about 1.5 s. Devices are tagged in the order of the
   list: first the Alexa, then the lamp, and so on. Each gets a rune circle with its name, framing it.
   Pinch near a device you've already tagged to move its circle.

There's a 3-second cooldown per device. Settings live in that browser's localStorage only, never in this repo.
Tagged devices are saved as **persistent anchors** in your room (from Quest Space Setup), so they reappear in the same
place next session. Tag a device again to move it. Removing a device from the list forgets its anchor.

## Smart-home hook

All actions go in [`js/spells.js`](js/spells.js):

```js
export function onSpellHit(targetId, colour) { /* 'target-1', 'red' … */ }
```

Device hits (`'alexa'`, `'bedside-lamp'`…, from each device's name) go to [`js/devices.js`](js/devices.js). Plain targets are still a stub. The comments explain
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
| `js/elements.js` | Per-colour elemental effects: fire, frost, nature, arcane, lightning |
| `js/audio.js` | Synthesised spatial spell sounds in the headset |
| `js/fx.js` | Tumbling shards, falling leaves and short-lived effect objects |
| `js/orb-visual.js` | Spell-orb look: energy shell shader, core and halos |
| `js/particles.js` | Pooled particles for trails and bursts |
| `js/anchors.js` | Persistent spatial anchors, so tagged devices are remembered between sessions |
| `js/aim-arc.js` | Glowing arc from the held orb to the selected target |
| `js/hand-mask.js` | Depth-only hand shapes so effects hide behind your real hands |
| `js/targets.js` | Targets (rune circle, sparkles, selected glow), hit testing, placement reticle |
| `js/spells.js` | `onSpellHit` hook |
| `js/devices.js` | Smart devices (speakers, lights), what a hit does, and the settings panel |
| `js/voice-monkey.js` | Voice Monkey API calls (announce, trigger) |
| `js/device-effect.js` | Shockwave and sparkle-column hit effect for device targets |
| `js/config.js` | Colours, gesture thresholds, aim assist and physics tunables |

## Credits

The aim arc, the hand mask (effects hide behind your real hands) and the sticky
look-and-reach target selection are adapted from ideas in
[Lumos AR](https://github.com/ardov/lumos-ar) by ardov (MIT License).

## Known limits

- Plain targets sit at a fixed 2.5 m along your finger rather than snapping to real walls. Unlike devices, they aren't saved between sessions.
- Floor bounces assume `y = 0` is the floor (`local-floor`). There's no collision with walls or furniture.
- Every target is pinned to the room with a WebXR anchor, so redrawing the boundary or recentring doesn't move it. Plain targets are pinned for the session only, because Quest allows a site just 8 saved anchors and those are kept for devices.
- A web page can't turn the Quest boundary off. A **roomscale** boundary (drawn around the room) is remembered between sessions, whereas a stationary one is recreated each time and asks again.
- The page uses a small service worker (`sw.js`) that always checks GitHub Pages for newer files, so a normal reload picks up updates. You don't need to clear browser data. To survive a data wipe anyway, use **Smart home → Backup: setup link** and bookmark the result.
