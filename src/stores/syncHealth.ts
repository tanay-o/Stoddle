// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The sync check: keeps nearby sync up while the app is open, and knows what stands in its way.
 *
 * While the app is in front it reads Bluetooth access and the radio (on return, every 10 s, the radio
 * alone every 2 s, and when iOS reports a change), starts sync by itself once access is allowed, retries a failed start
 * with a growing wait, and restarts a mesh that stopped without being asked to. It never acts on
 * an idle mesh (the reader paused it) or in the background. The words and the order of problems
 * live in `domain/syncHealth.ts`.
 */
import { AppState, Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { connection, watchConnection } from '../data/bookLookup';
import type { Connection } from '../domain/lookupErrorText';
import { retryDelay, syncProblem, syncProblemText } from '../domain/syncHealth';
import type { SyncProblem } from '../domain/syncHealth';
import { checkPermissions, requestPermission } from '../mesh/permissions';
import type { PermissionKind, PermissionState } from '../mesh/permissions';
import { useIdentity } from './identity';
import { services } from './services';

const warn = (error: unknown) => console.warn('[syncHealth]', error);

/** How often the radio and the mesh are looked at while the app is in front. */
export const CHECK_MS = 10_000;
/** Sync that ran this long since it last stopped counts as steady again. */
const STEADY_MS = 5 * 60_000;
/** How often the radio alone is: Android never says when Bluetooth goes off or on (1.2). */
export const RADIO_MS = 2_000;

interface SyncHealthState {
  /** Bluetooth access; null before the first check. */
  access: PermissionState | null;
  nearbyWifi: PermissionState | null;
  camera: PermissionState | null;
  /** The radio; null when the phone can't say. */
  bluetoothOn: boolean | null;
  /** How the phone is online, for Settings and lookup errors. Read from the phone; nothing is sent. */
  connection: Connection;
  /** Automatic tries since sync last ran. */
  attempt: number;
  /** Restart Sync in Settings is under way. */
  restarting: boolean;
  /** Reads permissions and the radio. Never asks for anything. */
  refresh(): Promise<void>;
  /** Shows the phone's prompt for one kind when it can still be asked; returns what it allows now. */
  allow(kind: PermissionKind): Promise<PermissionState>;
  /** Does what the current problem's dialog button does. */
  fix(): Promise<void>;
  /** Stops sync and starts it again. Resolves true when it runs. */
  restart(): Promise<boolean>;
  reset(): void;
}

const INITIAL = {
  access: null,
  nearbyWifi: null,
  camera: null,
  bluetoothOn: null,
  connection: 'unknown' as Connection,
  attempt: 0,
  restarting: false,
};

export const useSyncHealth = create<SyncHealthState>()((set, get) => ({
  ...INITIAL,

  async refresh() {
    const [permissions, bluetoothOn, online] = await Promise.all([
      checkPermissions().catch(() => null),
      services()
        .mesh.bluetoothOn()
        .catch(() => null),
      connection().catch(() => 'unknown' as const),
    ]);
    set({
      connection: online,
      ...(permissions && {
        access: permissions.bluetooth,
        nearbyWifi: permissions.nearbyWifi,
        camera: permissions.camera,
      }),
      bluetoothOn,
    });
  },

  async allow(kind) {
    const state = await requestPermission(kind);
    await get().refresh();
    if (kind === 'bluetooth' && state === 'allowed') await startIfWanted();
    return state;
  },

  async fix() {
    const problem = currentSyncProblem();
    if (!problem) return;
    switch (syncProblemText(problem, Platform.OS).action) {
      case 'ask':
        await get().allow('bluetooth');
        return;
      case 'settings':
        await Linking.openSettings();
        return;
      case 'turnOn':
        await services().mesh.turnOnBluetooth();
        await get().refresh();
        return;
      case 'retry':
        await useIdentity.getState().retryMesh();
        return;
      default:
        return;
    }
  },

  async restart() {
    if (get().restarting) return false;
    set({ restarting: true });
    try {
      // Idle first, so the check never takes this stop for a mesh that died.
      useIdentity.setState({ meshStatus: 'idle' });
      await services().mesh.stop();
      const ok = await useIdentity.getState().startMesh();
      await get().refresh();
      return ok;
    } finally {
      set({ restarting: false });
    }
  },

  reset() {
    set(INITIAL);
  },
}));

/** The one problem to show now, or null. */
export function currentSyncProblem(): SyncProblem | null {
  const { access, bluetoothOn } = useSyncHealth.getState();
  return syncProblem({
    status: useIdentity.getState().meshStatus,
    access,
    bluetoothOn,
  });
}

/** The one problem to show, kept current. */
export function useSyncProblem(): SyncProblem | null {
  const status = useIdentity(state => state.meshStatus);
  const access = useSyncHealth(state => state.access);
  const bluetoothOn = useSyncHealth(state => state.bluetoothOn);
  return syncProblem({ status, access, bluetoothOn });
}

/** Starts sync when the reader has a profile and it is down for want of access or a failure. */
async function startIfWanted(): Promise<void> {
  const identity = useIdentity.getState();
  if (identity.phase !== 'ready') return;
  if (
    identity.meshStatus !== 'bluetooth_denied' &&
    identity.meshStatus !== 'failed'
  )
    return;
  await identity.startMesh();
}

/** Call once. Returns a function that stops the check. */
export function attachSyncHealth(): () => void {
  const { mesh } = services();
  let inFront = AppState.currentState === 'active';
  let poll: ReturnType<typeof setInterval> | null = null;
  let radio: ReturnType<typeof setInterval> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let checking = false;
  /** How often sync has lately stopped by itself, and when last: each time it waits longer. */
  let stops = 0;
  let stoppedAt = 0;

  const clearRetry = () => {
    if (retry) clearTimeout(retry);
    retry = null;
  };

  const scheduleRetry = () => {
    if (retry || !inFront) return;
    const identity = useIdentity.getState();
    if (identity.phase !== 'ready' || identity.meshStatus !== 'failed') return;
    const { attempt } = useSyncHealth.getState();
    retry = setTimeout(() => {
      retry = null;
      if (!inFront || useIdentity.getState().meshStatus !== 'failed') return;
      useSyncHealth.setState({ attempt: attempt + 1 });
      useIdentity.getState().startMesh().catch(warn);
    }, retryDelay(Math.max(attempt, stops - 1)));
  };

  const check = async () => {
    if (checking || !inFront) return;
    checking = true;
    try {
      await useSyncHealth.getState().refresh();
      const identity = useIdentity.getState();
      if (identity.phase !== 'ready') return;
      const { access } = useSyncHealth.getState();
      if (identity.meshStatus === 'bluetooth_denied' && access === 'allowed') {
        // Allowed in the phone's Settings, or at its prompt: start without a tap.
        await identity.startMesh();
      } else if (
        identity.meshStatus === 'running' &&
        !(await mesh.isRunning())
      ) {
        // A pause or a restart may have begun meanwhile; those set the status first.
        if (!inFront || useIdentity.getState().meshStatus !== 'running') return;
        // Stopped without anyone asking (the phone, the SDK): say so, and start again, at once the
        // first time and then as `retryDelay` says, so it never restarts at every check.
        const now = Date.now();
        stops = now - stoppedAt > STEADY_MS ? 1 : stops + 1;
        stoppedAt = now;
        useIdentity.setState({ meshStatus: 'failed' });
        if (stops === 1) await useIdentity.getState().startMesh();
      } else if (identity.meshStatus === 'failed') {
        scheduleRetry();
      }
    } catch (error) {
      warn(error);
    } finally {
      checking = false;
    }
  };

  /** One cheap question; only a changed answer sets off the whole check. */
  const checkRadio = async () => {
    if (checking || !inFront) return;
    const now = await mesh.bluetoothOn();
    if (now !== null && now !== useSyncHealth.getState().bluetoothOn)
      await check();
  };

  const startPolling = () => {
    if (poll) return;
    radio = setInterval(() => {
      checkRadio().catch(warn);
    }, RADIO_MS);
    poll = setInterval(() => {
      check().catch(warn);
    }, CHECK_MS);
  };
  const stopPolling = () => {
    if (poll) clearInterval(poll);
    if (radio) clearInterval(radio);
    poll = null;
    radio = null;
  };

  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') {
      inFront = true;
      startPolling();
      check().catch(warn);
    } else if (state === 'background') {
      inFront = false;
      stopPolling();
      clearRetry();
    }
  });
  const stopConnection = watchConnection(now =>
    useSyncHealth.setState({ connection: now }),
  );
  const stopHearing = mesh.on('bluetooth_changed', () => {
    check().catch(warn);
  });
  const stopWatching = useIdentity.subscribe((state, previous) => {
    if (state.meshStatus === previous.meshStatus) return;
    if (state.meshStatus === 'running') {
      clearRetry();
      useSyncHealth.setState({ attempt: 0 });
    } else if (state.meshStatus === 'failed') {
      scheduleRetry();
    }
    // A start that ended (either way) may have changed what the phone allows or reports.
    if (previous.meshStatus === 'starting')
      useSyncHealth.getState().refresh().catch(warn);
  });

  if (inFront) {
    startPolling();
    check().catch(warn);
  }

  return () => {
    appState.remove();
    stopConnection();
    stopHearing();
    stopWatching();
    stopPolling();
    clearRetry();
  };
}
