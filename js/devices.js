// Smart-home devices you can tag in the room and hit with spells.
//   speaker: an Echo. It speaks a spell line, plus an optional routine per colour.
//   light:   a lamp or bulb. It fires a routine per colour (for example, set the bulb red).
//
// The device list and Voice Monkey token are edited in the "Smart home" panel
// on the page and stored in this browser's localStorage only, never in the repo.
import { announce, trigger } from './voice-monkey.js';
import { toast } from './ui.js';

export const SPELL_COLOURS = ['red', 'blue', 'green', 'purple', 'gold'];
const STORE = 'questSpells.voiceMonkey';
const COOLDOWN_MS = 3000;
const KINDS = { speaker: 'Alexa speaker', light: 'Light' };

// Sound played on the Echo when a spell lands, before the spoken line.
// Alexa sound library IDs; each can be changed in the panel ("none" = silent).
export const DEFAULT_SOUNDS = {
  red: 'soundbank://soundlibrary/transportation/amzn_sfx_airplane_takeoff_whoosh_01', // fireball whoosh
  blue: 'soundbank://soundlibrary/doors/doors_glass/glass_02', // ice crack
  green: 'soundbank://soundlibrary/animals/amzn_sfx_bird_forest_short_01', // forest birdsong
  purple: 'soundbank://soundlibrary/alarms/chimes_and_bells/chimes_bells_04', // magical chimes
  gold: 'soundbank://soundlibrary/nature/amzn_sfx_thunder_rumble_02', // thunder
};

const SPEECH = {
  red: 'Ouch, that is hot.',
  blue: 'Brr. I am frozen solid.',
  green: 'I feel strangely leafy.',
  purple: 'Something mysterious is happening.',
  gold: 'I am fully charged.',
};

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* storage blocked */ }
  if (!Array.isArray(s.devices)) {
    // Older format (v4): one Alexa speaker with its fields at the top level
    s.devices = [{
      id: 'alexa', name: 'Alexa', kind: 'speaker',
      speaker: s.speaker || '', chime: s.chime || '', triggers: s.triggers || {},
    }];
  }
  return { token: s.token || '', devices: s.devices, sounds: s.sounds || {} };
}

let settings = load();

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function getDevice(id) {
  return settings.devices.find((d) => d.id === id) || null;
}

// The next device to tag: the first one in the list that isn't tagged yet.
export function nextDeviceToTag(taggedIds) {
  return settings.devices.find((d) => !taggedIds.includes(d.id)) || null;
}

const lastSent = {};

// A spell hit a device target. Returns true if anything was sent.
export function deviceSpell(id, colour) {
  const d = getDevice(id);
  if (!d) return false;
  if (!settings.token) {
    console.info('[devices] no Voice Monkey token: open "Smart home" on the page');
    return false;
  }
  const now = Date.now();
  if (now - (lastSent[id] || 0) < COOLDOWN_MS) return false;
  lastSent[id] = now;

  let sent = false;
  if (d.kind === 'speaker' && d.speaker) {
    announce(settings.token, d.speaker, SPEECH[colour] || 'Ouch!', spellSound(colour));
    sent = true;
  }
  const t = d.triggers?.[colour];
  if (t) {
    trigger(settings.token, t);
    sent = true;
  }
  return sent;
}

function spellSound(colour) {
  const custom = (settings.sounds?.[colour] || '').trim();
  if (custom.toLowerCase() === 'none') return '';
  return custom || DEFAULT_SOUNDS[colour] || '';
}

// ── Settings panel ──────────────────────────────────────────────────────────

function slug(name, taken) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'device';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

function cardHTML(d, i) {
  const triggers = SPELL_COLOURS.map((c) => `<label>${c} <input data-t="${c}" autocomplete="off" placeholder="routine trigger device ID"></label>`).join('');
  const speakerFields = d.kind === 'speaker'
    ? '<label>Speaker device ID <input data-f="speaker" autocomplete="off"></label>'
    : '';
  return `
    <fieldset class="device" data-i="${i}">
      <legend>${KINDS[d.kind]}</legend>
      <label>Name <input data-f="name" autocomplete="off"></label>
      ${speakerFields}
      <details ${d.kind === 'light' ? 'open' : ''}>
        <summary>Routine trigger per colour${d.kind === 'speaker' ? ' (optional)' : ''}</summary>
        ${triggers}
      </details>
      <div class="row">
        <button type="button" data-act="test">Test</button>
        <button type="button" data-act="remove">Remove</button>
      </div>
    </fieldset>`;
}

let showToken = false; // the token is hidden unless you click the eye

// Open eye while the token is hidden (click to show); crossed-out eye while it's shown.
function eyeIcon(shown) {
  const eye = '<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/>';
  const slash = shown ? '<line x1="3" y1="3" x2="21" y2="21"/>' : '';
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${eye}${slash}</svg>`;
}

export function setupDevicePanel() {
  const root = document.getElementById('device-settings');
  const status = () => root.querySelector('#vm-status');

  function render(message = '') {
    root.innerHTML = `
      <label for="vm-token">Voice Monkey API token</label>
      <div class="token-row">
        <input id="vm-token" type="${showToken ? 'text' : 'password'}" autocomplete="off" spellcheck="false">
        <button type="button" class="eye" data-act="toggle-token" aria-pressed="${showToken}"
          aria-label="${showToken ? 'Hide token' : 'Show token'}" title="${showToken ? 'Hide token' : 'Show token'}">${eyeIcon(showToken)}</button>
      </div>
      ${settings.devices.map(cardHTML).join('')}
      <details>
        <summary>Spell sounds (played on your Echo before the words)</summary>
        <p class="hint">Leave blank for the default, paste another Alexa sound ID (see the Voice Monkey playground), or type <b>none</b>.</p>
        ${SPELL_COLOURS.map((c) => `<label>${c} <input data-s="${c}" autocomplete="off"></label>`).join('')}
        <div class="row"><button type="button" data-act="test-sound">Test sounds on the first Alexa</button></div>
      </details>
      <div class="row">
        <button type="button" data-act="add-speaker">+ Alexa speaker</button>
        <button type="button" data-act="add-light">+ Light</button>
      </div>
      <div class="row"><button type="button" data-act="save">Save</button></div>
      <p id="vm-status" class="hint"></p>`;
    // Fill values via .value, so nothing typed is ever parsed as HTML
    root.querySelector('#vm-token').value = settings.token;
    root.querySelectorAll('[data-s]').forEach((el) => {
      el.value = settings.sounds[el.dataset.s] || '';
      el.placeholder = DEFAULT_SOUNDS[el.dataset.s].split('/').pop();
    });
    root.querySelectorAll('fieldset.device').forEach((fs) => {
      const d = settings.devices[fs.dataset.i];
      fs.querySelectorAll('[data-f]').forEach((el) => { el.value = d[el.dataset.f] || ''; });
      fs.querySelectorAll('[data-t]').forEach((el) => { el.value = d.triggers?.[el.dataset.t] || ''; });
    });
    status().textContent = message;
  }

  // Read the form back into settings. Ids come from names, so onSpellHit gets 'alexa', 'lamp', …
  function collect() {
    const taken = new Set();
    settings.token = root.querySelector('#vm-token').value.trim();
    settings.sounds = Object.fromEntries([...root.querySelectorAll('[data-s]')].map((el) => [el.dataset.s, el.value.trim()]));
    settings.devices = [...root.querySelectorAll('fieldset.device')].map((fs) => {
      const old = settings.devices[fs.dataset.i];
      const d = { kind: old.kind, triggers: {} };
      fs.querySelectorAll('[data-f]').forEach((el) => { d[el.dataset.f] = el.value.trim(); });
      fs.querySelectorAll('[data-t]').forEach((el) => { d.triggers[el.dataset.t] = el.value.trim(); });
      d.name ||= KINDS[d.kind];
      d.id = slug(d.name, taken);
      return d;
    });
  }

  root.addEventListener('click', (e) => {
    const act = e.target.dataset?.act;
    const eye = e.target.closest?.('[data-act="toggle-token"]');
    if (eye) {
      showToken = !showToken;
      root.querySelector('#vm-token').type = showToken ? 'text' : 'password';
      eye.innerHTML = eyeIcon(showToken);
      eye.setAttribute('aria-pressed', showToken);
      eye.title = showToken ? 'Hide token' : 'Show token';
      eye.setAttribute('aria-label', eye.title);
      return;
    }
    if (!act) return;
    collect();
    const i = e.target.closest('fieldset')?.dataset.i;
    if (act === 'add-speaker' || act === 'add-light') {
      const kind = act === 'add-light' ? 'light' : 'speaker';
      const name = kind === 'light' ? 'Lamp' : 'Alexa';
      const taken = new Set(settings.devices.map((d) => d.id));
      settings.devices.push({ kind, name, id: slug(name, taken), triggers: {} });
      render('Added. Fill it in, then press Save.');
      return;
    }
    if (act === 'remove') {
      settings.devices.splice(i, 1);
      render('Removed. Press Save to keep this.');
      return;
    }
    if (act === 'save') {
      render(save() ? 'Saved in this browser.' : 'Could not save (storage blocked).');
      return;
    }
    if (act === 'test') testDevice(settings.devices[i]);
    if (act === 'test-sound') testSounds();
  });

  // Plays each spell's sound and line on the first speaker, a few seconds apart.
  function testSounds() {
    const speaker = settings.devices.find((d) => d.kind === 'speaker' && d.speaker);
    if (!settings.token || !speaker) { status().textContent = 'Enter your token and a speaker device ID first.'; return; }
    SPELL_COLOURS.forEach((c, k) => setTimeout(() => {
      announce(settings.token, speaker.speaker, SPEECH[c], spellSound(c));
    }, k * 7000));
    status().textContent = `Playing all five spells on ${speaker.name}, about 7 seconds apart.`;
  }

  function testDevice(d) {
    if (!settings.token) { status().textContent = 'Enter your Voice Monkey token first.'; return; }
    if (d.kind === 'speaker' && d.speaker) {
      announce(settings.token, d.speaker, `${d.name} is connected to Quest Spells.`);
      status().textContent = `Test sent. ${d.name} should speak in a moment.`;
    } else {
      const [colour, id] = Object.entries(d.triggers || {}).find(([, v]) => v) || [];
      if (!id) { status().textContent = `Add a speaker ID or a routine trigger to ${d.name} first.`; return; }
      trigger(settings.token, id);
      status().textContent = `Fired ${d.name}'s ${colour} routine.`;
    }
    toast('Test sent');
  }

  render();
}
