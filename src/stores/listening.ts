// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Sync while the app is off screen. Sync the reader started goes on by default (on Android the SDK's
 * foreground service holds it); with "Listen for messages in the background" off, it pauses on
 * leaving and goes on again on coming back. Sync that is off stays off (2026-12-28).
 */
import { AppState } from 'react-native';

import { useIdentity } from './identity';
import { useNotificationPrefs } from './notificationPrefs';
import { services } from './services';

const warn = (error: unknown) => console.warn('[listening]', error);

/** Call once. Returns a function that stops listening. */
export function attachListening(): () => void {
  const { mesh } = services();
  let paused = false;
  // One at a time: a quick leave and return must not start before the stop has finished.
  let queue: Promise<unknown> = Promise.resolve();
  const next = (step: () => Promise<unknown>) => {
    queue = queue.then(step).catch(warn);
  };

  const pause = async () => {
    if (useIdentity.getState().sync === 'off') return;
    paused = true;
    await useIdentity.getState().stopSync();
  };
  const resume = async () => {
    if (!paused) return;
    paused = false;
    await useIdentity.getState().startSync();
  };

  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') next(resume);
    else if (
      state === 'background' &&
      !useNotificationPrefs.getState().choices.listenInBackground
    )
      next(pause);
  });
  // Stop in Android's notification is Stop sync. The SDK closes the whole mesh for it, so it is
  // opened again with its radios off: circles and waiting messages need it.
  const stopHearing = mesh.on('mesh_stopped', event => {
    if (!event.byReader) return;
    paused = false;
    useIdentity.setState({ meshStatus: 'idle', sync: 'off' });
    useIdentity.getState().startMesh().catch(warn);
  });

  return () => {
    appState.remove();
    stopHearing();
  };
}
