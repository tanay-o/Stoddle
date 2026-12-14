// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState, Platform } from 'react-native';
import {
  PERMISSIONS,
  RESULTS,
  checkMultiple,
  requestMultiple,
  requestNotifications,
} from 'react-native-permissions';
import type { Permission } from 'react-native-permissions';

import type { PermissionState } from '../domain/syncHealth';

const A = PERMISSIONS.ANDROID;

export interface MeshPermissionSet {
  /** Everything to ask for, before the mesh starts. */
  request: Permission[];
  /** The subset without which the app cannot sync at all. */
  bluetooth: Permission[];
}

export function meshPermissionsFor(
  os: string,
  version: number,
): MeshPermissionSet {
  // Both platforms ask for the camera here, for scanning invite codes. Refusing it never blocks sync.
  if (os === 'ios') {
    return {
      request: [PERMISSIONS.IOS.BLUETOOTH, PERMISSIONS.IOS.CAMERA],
      bluetooth: [PERMISSIONS.IOS.BLUETOOTH],
    };
  }
  const bluetooth: Permission[] =
    version >= 31
      ? [A.BLUETOOTH_SCAN, A.BLUETOOTH_ADVERTISE, A.BLUETOOTH_CONNECT]
      : [A.ACCESS_FINE_LOCATION];
  const request = [...bluetooth, A.CAMERA];
  // Android ignores a fine-location request without coarse on API 31 and 32.
  if (version >= 31 && version <= 32)
    request.push(A.ACCESS_FINE_LOCATION, A.ACCESS_COARSE_LOCATION);
  if (version >= 33) request.push(A.NEARBY_WIFI_DEVICES);
  return { request, bluetooth };
}

export type { PermissionState };

/** The permission groups Settings shows and can ask for one at a time. */
export type PermissionKind = 'bluetooth' | 'nearbyWifi' | 'camera';

const RANK: Record<PermissionState, number> = {
  allowed: 0,
  askable: 1,
  blocked: 2,
  unavailable: 3,
};

/**
 * One answer for a set of results: the worst one wins. Denied can still be asked (on iOS it means
 * not asked yet); blocked means only the phone's Settings can change it.
 */
export function permissionState(
  results: (string | undefined)[],
): PermissionState {
  let worst: PermissionState = 'allowed';
  for (const result of results) {
    const state: PermissionState =
      result === RESULTS.GRANTED || result === RESULTS.LIMITED
        ? 'allowed'
        : result === RESULTS.BLOCKED
        ? 'blocked'
        : result === RESULTS.UNAVAILABLE
        ? 'unavailable'
        : 'askable';
    if (RANK[state] > RANK[worst]) worst = state;
  }
  return worst;
}

/** Wi-Fi Direct's permission on Android 12 and later; nothing elsewhere. */
export function nearbyWifiFor(os: string, version: number): Permission[] {
  if (os !== 'android' || version < 31) return [];
  return version >= 33
    ? [A.NEARBY_WIFI_DEVICES]
    : [A.ACCESS_FINE_LOCATION, A.ACCESS_COARSE_LOCATION];
}

const cameraPermission = (os: string): Permission =>
  os === 'ios' ? PERMISSIONS.IOS.CAMERA : A.CAMERA;

/** The permissions behind one kind, on this phone. */
export function permissionsOf(
  kind: PermissionKind,
  os: string,
  version: number,
): Permission[] {
  if (kind === 'bluetooth') return meshPermissionsFor(os, version).bluetooth;
  if (kind === 'nearbyWifi') return nearbyWifiFor(os, version);
  return [cameraPermission(os)];
}

/** Asks for the mesh's permissions. Resolves with what the phone now allows for Bluetooth. */
export async function requestMeshPermissions(): Promise<PermissionState> {
  const version = Number(Platform.Version);
  const set = meshPermissionsFor(Platform.OS, version);
  // Woken by Android after a kill, there is no screen to ask on. iOS reports other states during
  // an ordinary launch, so only Android's plain "background" skips the prompt.
  if (Platform.OS === 'android' && AppState.currentState === 'background') {
    const held = await checkMultiple(set.bluetooth);
    return permissionState(set.bluetooth.map(p => held[p]));
  }
  const results = await requestMultiple(set.request);
  // The keep-alive notification. The library has a separate call for this one.
  if (Platform.OS === 'android' && version >= 33)
    await requestNotifications(['alert']);
  return permissionState(set.bluetooth.map(permission => results[permission]));
}

export interface PermissionStatus {
  bluetooth: PermissionState;
  /** Wi-Fi Direct on Android 12 and later; 'unavailable' elsewhere. */
  nearbyWifi: PermissionState;
  camera: PermissionState;
}

/** What the phone allows now, for Settings. Only looks: it never asks. */
export async function checkPermissions(): Promise<PermissionStatus> {
  const os = Platform.OS;
  const version = Number(Platform.Version);
  const bluetooth = permissionsOf('bluetooth', os, version);
  const nearbyWifi = permissionsOf('nearbyWifi', os, version);
  const camera = permissionsOf('camera', os, version);
  const results = await checkMultiple([
    ...new Set([...bluetooth, ...nearbyWifi, ...camera]),
  ]);
  const of = (list: Permission[]) =>
    list.length === 0
      ? 'unavailable'
      : permissionState(list.map(p => results[p]));
  return {
    bluetooth: of(bluetooth),
    nearbyWifi: of(nearbyWifi),
    camera: of(camera),
  };
}

/**
 * Shows the phone's own prompt for one kind, when it can still be asked. Blocked stays blocked:
 * only the phone's Settings can change it, so nothing is asked.
 */
export async function requestPermission(
  kind: PermissionKind,
): Promise<PermissionState> {
  const list = permissionsOf(kind, Platform.OS, Number(Platform.Version));
  if (list.length === 0) return 'unavailable';
  const held = await checkMultiple(list);
  const now = permissionState(list.map(p => held[p]));
  if (now !== 'askable') return now;
  const results = await requestMultiple(list);
  return permissionState(list.map(p => results[p]));
}
