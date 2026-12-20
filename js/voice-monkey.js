// Alexa via Voice Monkey (https://voicemonkey.io), API v3.
// When a spell hits the Alexa marker, the Echo speaks a line for that colour.
// Optionally, a Voice Monkey routine trigger per colour fires too, which can
// run any Alexa routine (lights, plugs, music…).
//
// Settings (token, device IDs) are typed into the page and kept in this
// browser's localStorage only. They are never in the repo.
import { toast } from './ui.js';

const API = 'https://api-v3.voicemonkey.io';
const STORE = 'questSpells.voiceMonkey';
const COOLDOWN_MS = 3000;
export const SPELL_COLOURS = ['red', 'blue', 'green', 'purple', 'gold'];

const SPEECH = {
  red: 'Fire spell! Ouch, that is hot.',
  blue: 'Frost spell! Brr. I am frozen solid.',
  green: 'Nature spell! I feel strangely leafy.',
  purple: 'Arcane spell! Something mysterious is happening.',
  gold: 'Lightning spell! I am fully charged.',
};

export function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) || {};
  } catch {
    return {};
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(STORE, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

// Fire-and-forget GET. no-cors means the browser won't let us read the
// response, but the request still reaches Voice Monkey.
function send(endpoint, params) {
  return fetch(`${API}/${endpoint}?${new URLSearchParams(params)}`, { mode: 'no-cors' })
    .catch((err) => console.warn(`[voice monkey] ${endpoint} failed`, err));
}

let lastSent = 0;

export function alexaSpell(colour) {
  const s = loadSettings();
  if (!s.token || !s.speaker) {
    console.info('[voice monkey] not set up: open "Alexa (Voice Monkey)" on the page');
    return false;
  }
  const now = Date.now();
  if (now - lastSent < COOLDOWN_MS) return false;
  lastSent = now;

  const announce = { token: s.token, device: s.speaker, speech: SPEECH[colour] || `${colour} spell!` };
  if (s.chime) announce.chime = s.chime;
  send('announce', announce);

  const trigger = s.triggers?.[colour];
  if (trigger) send('trigger', { token: s.token, device: trigger });
  return true;
}

// Wire up the settings form in index.html.
export function setupVoiceMonkeyPanel() {
  const $ = (id) => document.getElementById(id);
  const status = $('vm-status');
  const s = loadSettings();
  $('vm-token').value = s.token || '';
  $('vm-speaker').value = s.speaker || '';
  $('vm-chime').value = s.chime || '';
  for (const c of SPELL_COLOURS) $(`vm-trigger-${c}`).value = s.triggers?.[c] || '';

  const read = () => ({
    token: $('vm-token').value.trim(),
    speaker: $('vm-speaker').value.trim(),
    chime: $('vm-chime').value.trim(),
    triggers: Object.fromEntries(SPELL_COLOURS.map((c) => [c, $(`vm-trigger-${c}`).value.trim()])),
  });

  $('vm-save').addEventListener('click', () => {
    status.textContent = saveSettings(read()) ? 'Saved in this browser.' : 'Could not save (storage blocked).';
  });

  $('vm-test').addEventListener('click', () => {
    const v = read();
    if (!v.token || !v.speaker) { status.textContent = 'Enter a token and speaker device ID first.'; return; }
    const params = { token: v.token, device: v.speaker, speech: 'Quest Spells is connected.' };
    if (v.chime) params.chime = v.chime;
    send('announce', params);
    status.textContent = 'Test sent. Your Echo should speak in a moment.';
    toast('Test announcement sent');
  });
}
