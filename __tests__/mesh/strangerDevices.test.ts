// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The SDK connects to unknown Bluetooth devices nearby to see whether they are mesh phones, and a
 * watch or earbuds may answer with a pairing request (2026-12-28). It has no setting for it, so
 * `patches/` sets its limit to none a minute. This fails when an SDK update drops that.
 */
const fs = require('fs') as {
  readFileSync(path: string, encoding: 'utf8'): string;
};

const sdk = 'node_modules/@offline-protocol/mesh-sdk';

test.each([
  [
    'Android',
    'android/src/main/java/com/offlineprotocol/ble/BleTransportFacade.kt',
  ],
  ['iPhone', 'ios/BleManager.swift'],
])('%s never connects to a device that is not a mesh phone', (_, file) => {
  const source = fs.readFileSync(`${sdk}/${file}`, 'utf8');
  expect(source).toMatch(/MAX_UNKNOWN_BOOTSTRAP_ATTEMPTS_PER_MINUTE = 0\b/);
  // The limit is still what decides.
  expect(source).toMatch(
    /maxBootstrapAttemptsPerMinute\s*[=:]\s*MAX_UNKNOWN_BOOTSTRAP_ATTEMPTS_PER_MINUTE/,
  );
});

test.each([
  ['Android', 'android/src/main/java/com/offlineprotocol/OfflineProtocolModule.kt', /val radiosAtStart = false/],
  ['iPhone', 'ios/OfflineProtocolModule.swift', /let radiosAtStart = false/],
  ['Wi-Fi Direct', 'src/index.ts', /const radiosAtStart: boolean = false/],
])('opening the mesh leaves the radios off: %s', (_, file, gate) => {
  expect(fs.readFileSync(`${sdk}/${file}`, 'utf8')).toMatch(gate);
});

export {};
