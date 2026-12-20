// Voice Monkey (https://voicemonkey.io) API v3 calls.
// Fire-and-forget GETs: no-cors means the browser won't let us read the
// response, but the request still reaches Voice Monkey.

const API = 'https://api-v3.voicemonkey.io';

function send(endpoint, params) {
  return fetch(`${API}/${endpoint}?${new URLSearchParams(params)}`, { mode: 'no-cors' })
    .catch((err) => console.warn(`[voice monkey] ${endpoint} failed`, err));
}

// Make an Echo (a Voice Monkey "Speaker" device) say something.
export function announce(token, speaker, speech, chime) {
  const params = { token, device: speaker, speech };
  if (chime) params.chime = chime;
  return send('announce', params);
}

// Fire a Voice Monkey "Routine Trigger" device, which runs an Alexa routine
// (for example, set a smart bulb's colour).
export function trigger(token, device) {
  return send('trigger', { token, device });
}
