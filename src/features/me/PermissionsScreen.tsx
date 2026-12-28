// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Settings → Permissions & Sync: everything Stoddle needs from the phone, what it allows now, and
 * the way to change each. A row that needs something is a button: it shows the phone's prompt
 * while the phone can still ask, and otherwise the way to its Settings. Coming back from the
 * phone's Settings reads everything again, so nothing needs a tap.
 */
import React, { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { InternetChoice } from '../../domain/look';
import type { Connection } from '../../domain/lookupErrorText';
import { syncProblemText } from '../../domain/syncHealth';
import type { SyncStatus } from '../../domain/syncHealth';
import type { PermissionKind, PermissionState } from '../../mesh/permissions';
import { useAppearance } from '../../stores/appearance';
import { useIdentity } from '../../stores/identity';
import { useNearby } from '../../stores/nearby';
import { useNotifyPermission } from '../../stores/notifyPermission';
import {
  currentSyncProblem,
  useSyncHealth,
  useSyncProblem,
} from '../../stores/syncHealth';
import type { NotifyPermission } from '../../notify/Notifier';
import { Group, Row } from '../../ui/Group';
import { showSyncProblem } from '../nearbyGate';
import type { MeParams } from './MeNavigator';
import { SettingsPage } from './SettingsPage';

type Props = NativeStackScreenProps<MeParams, 'Permissions'>;

const warn = (error: unknown) => console.warn('[permissions]', error);

const ACCESS: Record<PermissionState, string> = {
  allowed: 'Allowed',
  askable: 'Not allowed',
  blocked: 'Off in Settings',
  unavailable: 'Not available',
};

const NOTIFY: Record<NotifyPermission, string> = {
  allowed: 'Allowed',
  notAsked: 'Not allowed',
  denied: 'Off in Settings',
};

const SYNC: Record<SyncStatus, string> = {
  on: 'Running',
  starting: 'Starting…',
  off: 'Off',
  failed: 'Not running',
  bluetooth_denied: 'Not running',
};

const CONNECTION: Record<Connection, string> = {
  wifi: 'Wi-Fi',
  cellular: 'Mobile data',
  other: 'Connected',
  offline: 'Offline',
  unknown: '…',
};

const INTERNET: Record<InternetChoice, string> = {
  ask: 'Ask each time',
  always: 'Always allow',
  never: 'Never',
};

const os = Platform.OS;
const version = Number(Platform.Version);

/** Before Android 12, finding phones over Bluetooth is the Location permission. */
const bluetoothTitle =
  os === 'android' && version < 31
    ? 'Location (for Bluetooth)'
    : 'Bluetooth permission';
/** Wi-Fi Direct's permission, on Android 12 and later only. */
const wifiTitle =
  os === 'android' && version >= 33
    ? 'Nearby Wi-Fi devices'
    : os === 'android' && version >= 31
    ? 'Location (for Wi-Fi)'
    : null;

/** Access the phone won't ask for again: only its Settings can give it back. */
function askForSettings(what: string, why: string) {
  Alert.alert(
    "Stoddle can't use this yet",
    `${what} is off for Stoddle. Allow it in Settings ${why}.`,
    [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Open Settings',
        isPreferred: true,
        onPress: () => {
          Linking.openSettings().catch(warn);
        },
      },
    ],
  );
}

export function PermissionsScreen({ navigation }: Props) {
  const status = useIdentity(state => state.sync);
  const access = useSyncHealth(state => state.access);
  const nearbyWifi = useSyncHealth(state => state.nearbyWifi);
  const camera = useSyncHealth(state => state.camera);
  const bluetoothOn = useSyncHealth(state => state.bluetoothOn);
  const online = useSyncHealth(state => state.connection);
  const restarting = useSyncHealth(state => state.restarting);
  const problem = useSyncProblem();
  const nearbyCount = useNearby(state => state.present.length);
  const notify = useNotifyPermission(state => state.state);
  const internet = useAppearance(state => state.internet);
  const [restartNote, setRestartNote] = useState<string | null>(null);

  useEffect(() => {
    const check = () => {
      useSyncHealth.getState().refresh().catch(warn);
      useNotifyPermission.getState().refresh().catch(warn);
    };
    check();
    // Coming back from the phone's Settings, where these are changed.
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') check();
    });
    return () => listener.remove();
  }, []);

  /** A permission row's tap: the phone's prompt while it can ask, else the way to Settings. */
  const allow = (
    kind: PermissionKind,
    state: PermissionState | null,
    what: string,
    why: string,
  ) => {
    if (state === 'askable') {
      useSyncHealth.getState().allow(kind).catch(warn);
      return;
    }
    if (state === 'blocked') askForSettings(what, why);
  };
  const needs = (state: PermissionState | null) =>
    state === 'askable' || state === 'blocked';

  const text =
    problem && problem !== 'starting' && problem !== 'sync_off'
      ? syncProblemText(problem, os)
      : null;
  const syncFooter =
    restartNote ??
    text?.message ??
    (status === 'on'
      ? 'All working. Your friends need to start sync on their phones too.'
      : status === 'off'
      ? 'Start sync to look for your friends and circles over Bluetooth. It goes on until you stop it or close Stoddle.'
      : null);

  function start() {
    setRestartNote(null);
    useIdentity
      .getState()
      .startSync()
      .then(() => useSyncHealth.getState().refresh())
      .catch(warn);
  }

  function restart() {
    setRestartNote(null);
    useSyncHealth
      .getState()
      .restart()
      .then(ok => {
        const after = currentSyncProblem();
        setRestartNote(
          ok && !after
            ? 'Sync is running again.'
            : after && after !== 'starting'
            ? syncProblemText(after, os).message
            : "That didn't work yet. Stoddle keeps trying by itself.",
        );
      })
      .catch(warn);
  }

  return (
    <SettingsPage>
      <Group header="Nearby sync" footer={syncFooter}>
        <Row title="Sync" value={SYNC[status]} />
        <Row
          title="Bluetooth"
          value={bluetoothOn === null ? '—' : bluetoothOn ? 'On' : 'Off'}
          chevron={problem === 'bluetooth_off'}
          onPress={
            problem === 'bluetooth_off'
              ? () => {
                  showSyncProblem('bluetooth_off').catch(warn);
                }
              : undefined
          }
        />
        <Row
          title={bluetoothTitle}
          value={access ? ACCESS[access] : '…'}
          chevron={needs(access)}
          onPress={
            needs(access)
              ? () =>
                  allow(
                    'bluetooth',
                    access,
                    'Bluetooth',
                    'to find readers nearby',
                  )
              : undefined
          }
        />
        {wifiTitle && (
          <Row
            title={wifiTitle}
            subtitle="Helps Android phones catch up faster"
            value={nearbyWifi ? ACCESS[nearbyWifi] : '…'}
            chevron={needs(nearbyWifi)}
            onPress={
              needs(nearbyWifi)
                ? () =>
                    allow(
                      'nearbyWifi',
                      nearbyWifi,
                      'Nearby devices',
                      'to catch up faster with other Android phones',
                    )
                : undefined
            }
          />
        )}
        <Row title="Readers nearby" value={String(nearbyCount)} />
        {status === 'off' ? (
          <Row title="Start sync" tone="accent" centered onPress={start} />
        ) : (
          <>
            <Row
              title={restarting ? 'Restarting sync…' : 'Restart sync'}
              tone="accent"
              centered
              disabled={restarting || status === 'starting'}
              onPress={restart}
            />
            <Row
              title="Stop sync"
              tone="accent"
              centered
              disabled={restarting}
              onPress={() => {
                setRestartNote(null);
                useIdentity.getState().stopSync().catch(warn);
              }}
            />
          </>
        )}
      </Group>

      <Group
        header="Internet"
        footer="Stoddle goes online only to look up books on Open Library."
      >
        <Row title="Connection" value={CONNECTION[online]} />
        <Row
          title="Internet lookups"
          value={INTERNET[internet]}
          chevron
          onPress={() => navigation.navigate('Privacy')}
        />
      </Group>

      <Group
        header="Other access"
        footer="The camera scans codes, barcodes and pages, and photographs covers. Notifications tell you about messages and meetups."
      >
        <Row
          title="Camera"
          value={camera ? ACCESS[camera] : '…'}
          chevron={needs(camera)}
          onPress={
            needs(camera)
              ? () =>
                  allow(
                    'camera',
                    camera,
                    'Camera',
                    'to scan codes and barcodes',
                  )
              : undefined
          }
        />
        <Row
          title="Notifications"
          value={notify ? NOTIFY[notify] : '…'}
          chevron={notify === 'notAsked' || notify === 'denied'}
          onPress={
            notify === 'notAsked'
              ? () => {
                  useNotifyPermission.getState().allow().catch(warn);
                }
              : notify === 'denied'
              ? () =>
                  askForSettings(
                    'Notifications',
                    'to hear about messages and meetups',
                  )
              : undefined
          }
        />
        {os === 'ios' && (
          <Row
            title="Local network"
            subtitle="Helps iPhones on the same Wi-Fi catch up faster"
            value="In Settings"
            chevron
            onPress={() => {
              Linking.openSettings().catch(warn);
            }}
          />
        )}
      </Group>

      <Group>
        <Row
          title="Open your phone's Settings"
          tone="accent"
          centered
          onPress={() => {
            Linking.openSettings().catch(warn);
          }}
        />
      </Group>
    </SettingsPage>
  );
}
