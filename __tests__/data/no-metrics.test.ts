// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * ML Kit, Android's barcode reader, brings a part that sends usage metrics to Google. Nothing may
 * leave the phone, so the app's manifest takes it out, and the build checks the finished manifest.
 */
const fs = require('fs');

export {};

// Jest runs from the repo root.
const read = (path: string): string =>
  fs.readFileSync(`android/app/${path}`, 'utf8');

const PART = 'com.google.android.datatransport.runtime';

/** The manifest's own entry for a class, or undefined. */
const entry = (name: string) =>
  read('src/main/AndroidManifest.xml')
    .split('<')
    .find(tag => tag.includes(`"${name}"`));

test("the Android app takes out Google's metrics sender", () => {
  expect(entry(`${PART}.backends.TransportBackendDiscovery`)).toContain(
    'tools:node="remove"',
  );
});

test('its job service stays, as it is what deletes metrics already waiting on a phone', () => {
  expect(
    entry(`${PART}.scheduling.jobscheduling.JobInfoSchedulerService`),
  ).toBeUndefined();
});

test('the build stops if the sender comes back', () => {
  expect(read('build.gradle')).toContain(
    'com.google.android.datatransport.cct.CctBackendFactory',
  );
});
