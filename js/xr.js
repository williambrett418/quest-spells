// Entering immersive AR: passthrough plus hand tracking on Quest Browser.

const SESSION_INIT = {
  requiredFeatures: ['local-floor'],
  optionalFeatures: ['hand-tracking', 'anchors'],
};

export async function setupXR(renderer, { button, status, onStart, onEnd }) {
  if (!navigator.xr) {
    status.textContent = 'No WebXR here. Desktop mode is active.';
    return false;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-ar').catch(() => false);
  if (!supported) {
    status.textContent = 'Immersive AR is not supported. Desktop mode is active.';
    return false;
  }

  status.textContent = 'Ready. Put the controllers down and use your hands.';
  button.hidden = false;
  renderer.xr.setReferenceSpaceType('local-floor');

  button.addEventListener('click', async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-ar', SESSION_INIT);
      session.addEventListener('end', () => {
        button.hidden = false;
        onEnd?.();
      });
      await renderer.xr.setSession(session);
      button.hidden = true;
      onStart?.(session);
    } catch (err) {
      status.textContent = `Couldn't start AR: ${err.message}`;
    }
  });
  return true;
}
