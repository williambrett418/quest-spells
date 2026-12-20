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

const SPEECH = {
  red: 'Fire spell! Ouch, that is hot.',
  blue: 'Frost spell! Brr. I am frozen solid.',
  green: 'Nature spell! I feel strangely leafy.',
  purple: 'Arcane spell! Something mysterious is happening.',
  gold: 'Lightning spell! I am fully charged.',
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
  return { token: s.token || '', devices: s.devices };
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
    announce(settings.token, d.speaker, SPEECH[colour] || `${colour} spell!`, d.chime);
    sent = true;
  }
  const t = d.triggers?.[colour];
  if (t) {
    trigger(settings.token, t);
    sent = true;
  }
  return sent;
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
    ? `<label>Speaker device ID <input data-f="speaker" autocomplete="off"></label>
       <label>Chime (optional) <input data-f="chime" autocomplete="off" placeholder="soundbank://…"></label>`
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

export function setupDevicePanel() {
  const root = document.getElementById('device-settings');
  const status = () => root.querySelector('#vm-status');

  function render(message = '') {
    root.innerHTML = `
      <label>Voice Monkey API token <input id="vm-token" type="password" autocomplete="off"></label>
      ${settings.devices.map(cardHTML).join('')}
      <div class="row">
        <button type="button" data-act="add-speaker">+ Alexa speaker</button>
        <button type="button" data-act="add-light">+ Light</button>
      </div>
      <div class="row"><button type="button" data-act="save">Save</button></div>
      <p id="vm-status" class="hint"></p>`;
    // Fill values via .value, so nothing typed is ever parsed as HTML
    root.querySelector('#vm-token').value = settings.token;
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
  });

  function testDevice(d) {
    if (!settings.token) { status().textContent = 'Enter your Voice Monkey token first.'; return; }
    if (d.kind === 'speaker' && d.speaker) {
      announce(settings.token, d.speaker, `${d.name} is connected to Quest Spells.`, d.chime);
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
