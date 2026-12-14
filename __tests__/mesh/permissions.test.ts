// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState, Platform } from 'react-native';
import { checkMultiple, requestMultiple } from 'react-native-permissions';

import {
  checkPermissions,
  meshPermissionsFor,
  nearbyWifiFor,
  permissionState,
  requestMeshPermissions,
  requestPermission,
} from '../../src/mesh/permissions';

jest.mock('react-native-permissions', () => {
  const name = (prefix: string) =>
    new Proxy({}, { get: (_target, key) => `${prefix}.${String(key)}` });
  return {
    PERMISSIONS: { ANDROID: name('android'), IOS: name('ios') },
    RESULTS: {
      GRANTED: 'granted',
      LIMITED: 'limited',
      DENIED: 'denied',
      BLOCKED: 'blocked',
      UNAVAILABLE: 'unavailable',
    },
    requestMultiple: jest.fn(async () => ({})),
    requestNotifications: jest.fn(),
    checkMultiple: jest.fn(async () => ({})),
  };
});

const has = (list: string[], key: string) => list.includes(`android.${key}`);

describe('meshPermissionsFor', () => {
  test('iOS asks for Bluetooth and camera, but only Bluetooth gates sync', () => {
    expect(meshPermissionsFor('ios', 18)).toEqual({
      request: ['ios.BLUETOOTH', 'ios.CAMERA'],
      bluetooth: ['ios.BLUETOOTH'],
    });
  });

  test.each([30, 31, 33])(
    'Android %i asks for the camera, but it never gates sync',
    version => {
      const { request, bluetooth } = meshPermissionsFor('android', version);
      expect(has(request, 'CAMERA')).toBe(true);
      expect(has(bluetooth, 'CAMERA')).toBe(false);
    },
  );

  test('Android 11 treats location as the Bluetooth gate', () => {
    const set = meshPermissionsFor('android', 30);
    expect(set.bluetooth).toEqual(['android.ACCESS_FINE_LOCATION']);
    expect(has(set.request, 'BLUETOOTH_SCAN')).toBe(false);
  });

  test('Android 12 asks for fine and coarse location with the Bluetooth set', () => {
    const { request, bluetooth } = meshPermissionsFor('android', 31);
    expect(bluetooth).toHaveLength(3);
    expect(has(request, 'ACCESS_FINE_LOCATION')).toBe(true);
    expect(has(request, 'ACCESS_COARSE_LOCATION')).toBe(true);
    expect(has(request, 'NEARBY_WIFI_DEVICES')).toBe(false);
  });

  test('Android 13 swaps location for nearby Wi-Fi', () => {
    const { request } = meshPermissionsFor('android', 33);
    expect(has(request, 'ACCESS_FINE_LOCATION')).toBe(false);
    expect(has(request, 'NEARBY_WIFI_DEVICES')).toBe(true);
    expect(has(request, 'CAMERA')).toBe(true);
  });
});

describe('permissionState', () => {
  test('is allowed only when everything it needs is granted', () => {
    expect(permissionState(['granted', 'granted'])).toBe('allowed');
    expect(permissionState(['granted', 'limited'])).toBe('allowed');
  });

  test("denied can still be asked; blocked needs the phone's Settings", () => {
    expect(permissionState(['granted', 'denied'])).toBe('askable');
    expect(permissionState(['blocked'])).toBe('blocked');
    expect(permissionState(['denied', 'blocked', 'granted'])).toBe('blocked');
  });

  test('an answer it does not know counts as askable', () => {
    expect(permissionState([undefined])).toBe('askable');
  });

  test('is not available where the phone has none, such as a simulator', () => {
    expect(permissionState(['unavailable'])).toBe('unavailable');
    expect(permissionState(['blocked', 'unavailable'])).toBe('unavailable');
  });
});

describe('nearbyWifiFor', () => {
  test('is nothing on iOS and before Android 12', () => {
    expect(nearbyWifiFor('ios', 18)).toEqual([]);
    expect(nearbyWifiFor('android', 30)).toEqual([]);
  });

  test('is location on Android 12, nearby Wi-Fi from 13', () => {
    expect(nearbyWifiFor('android', 32)).toEqual([
      'android.ACCESS_FINE_LOCATION',
      'android.ACCESS_COARSE_LOCATION',
    ]);
    expect(nearbyWifiFor('android', 33)).toEqual([
      'android.NEARBY_WIFI_DEVICES',
    ]);
  });
});

describe('asking again', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest
      .mocked(requestMultiple)
      .mockReset()
      .mockResolvedValue({} as never);
    jest
      .mocked(checkMultiple)
      .mockReset()
      .mockResolvedValue({} as never);
  });
  afterEach(() => jest.restoreAllMocks());

  test('shows the prompt while the permission can still be asked', async () => {
    jest
      .mocked(checkMultiple)
      .mockResolvedValue({ 'ios.BLUETOOTH': 'denied' } as never);
    jest
      .mocked(requestMultiple)
      .mockResolvedValue({ 'ios.BLUETOOTH': 'granted' } as never);
    await expect(requestPermission('bluetooth')).resolves.toBe('allowed');
    expect(requestMultiple).toHaveBeenCalledWith(['ios.BLUETOOTH']);
  });

  test('asks nothing once it is blocked', async () => {
    jest
      .mocked(checkMultiple)
      .mockResolvedValue({ 'ios.CAMERA': 'blocked' } as never);
    await expect(requestPermission('camera')).resolves.toBe('blocked');
    expect(requestMultiple).not.toHaveBeenCalled();
  });

  test('nearby Wi-Fi is not available on iOS', async () => {
    await expect(requestPermission('nearbyWifi')).resolves.toBe('unavailable');
    expect(checkMultiple).not.toHaveBeenCalled();
  });

  test('checkPermissions reports each kind', async () => {
    jest.mocked(checkMultiple).mockResolvedValue({
      'ios.BLUETOOTH': 'blocked',
      'ios.CAMERA': 'granted',
    } as never);
    await expect(checkPermissions()).resolves.toEqual({
      bluetooth: 'blocked',
      nearbyWifi: 'unavailable',
      camera: 'allowed',
    });
  });

  test('requestMeshPermissions tells blocked from askable', async () => {
    jest
      .mocked(requestMultiple)
      .mockResolvedValue({ 'ios.BLUETOOTH': 'blocked' } as never);
    await expect(requestMeshPermissions()).resolves.toBe('blocked');
  });
});

describe('with no screen', () => {
  const was = { os: Platform.OS, state: AppState.currentState };
  const as = (os: string, state: string) => {
    jest.replaceProperty(Platform, 'OS', os as typeof Platform.OS);
    (AppState as { currentState: string }).currentState = state;
    jest.mocked(requestMultiple).mockClear();
    jest.mocked(checkMultiple).mockClear();
  };
  afterEach(() => {
    jest.restoreAllMocks();
    (AppState as { currentState: unknown }).currentState = was.state;
  });

  // Android woke the app: nothing can show a prompt.
  test('Android in the background checks permissions and asks for none', async () => {
    as('android', 'background');
    await requestMeshPermissions();
    expect(checkMultiple).toHaveBeenCalled();
    expect(requestMultiple).not.toHaveBeenCalled();
  });

  test.each([
    ['android', 'active'],
    ['ios', 'unknown'],
    ['ios', 'inactive'],
    ['ios', 'background'],
  ])('%s while %s still asks', async (os, state) => {
    as(os, state);
    await requestMeshPermissions();
    expect(requestMultiple).toHaveBeenCalled();
  });
});
