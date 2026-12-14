// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Listening for messages while the app is off screen. The mesh stays up by default (on Android the
 * SDK's foreground service holds it); with the switch off it stops on leaving and starts on coming
 * back, so circle sync pauses too. After Android kills the app, `wakeMesh` brings it back.
 */
import { AppState } from 'react-native';

import { onMeshWake } from '../mesh/wake';
import { meshReady, useIdentity } from './identity';
import { useNotificationPrefs } from './notificationPrefs';
import { services } from './services';

const warn = (error: unknown) => console.warn('[listening]', error);

export async function wakeMesh(): Promise<void> {
  // Read from the phone: nothing else may have loaded the choices yet.
  await useNotificationPrefs.getState().load();
  if (!useNotificationPrefs.getState().choices.listenInBackground) return;
  const identity = useIdentity.getState();
  if (
    identity.meshStatus === 'running' ||
    identity.meshStatus === 'starting'
  )
    return;
  // App.tsx attached every store on import, so what arrives is saved from the start.
  if (identity.phase === 'ready') await identity.startMesh();
  else await identity.bootstrap();
  await meshReady();
}

export function registerWake(): void {
  onMeshWake(() => wakeMesh().catch(warn));
}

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
    await meshReady();
    if (useIdentity.getState().meshStatus !== 'running') return;
    paused = true;
    await services().mesh.stop();
    useIdentity.setState({ meshStatus: 'idle' });
  };
  const resume = async () => {
    if (!paused) return;
    paused = false;
    await useIdentity.getState().startMesh();
  };

  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') next(resume);
    else if (
      state === 'background' &&
      !useNotificationPrefs.getState().choices.listenInBackground
    )
      next(pause);
  });
  // Stop in Android's notification pauses listening until the app is next opened (2026-12-05);
  // the switch stays as the reader set it.
  const stopHearing = mesh.on('mesh_stopped', event => {
    if (!event.byReader) return;
    paused = true;
    useIdentity.setState({ meshStatus: 'idle' });
  });

  return () => {
    appState.remove();
    stopHearing();
  };
}
