// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Nothing may leave the phone. ML Kit, Android's barcode reader up to 1.0.0, brought a part that
 * sends usage metrics to Google; ZXing reads codes now (1.1). These keep ML Kit from coming back,
 * on its own or inside another package.
 */
const fs = require('fs');

export {};

// Jest runs from the repo root.
const read = (path: string): string => fs.readFileSync(path, 'utf8');

/** Every package the app has, the ones its packages bring included. */
const packages = (): string[] =>
  Object.keys(JSON.parse(read('package-lock.json')).packages)
    .filter(path => path !== '')
    .map(path => path.slice(path.lastIndexOf('node_modules/') + 13));

const gradleFiles = (): string[] =>
  packages()
    .map(name => `node_modules/${name}/android/build.gradle`)
    .concat('modules/barcode/android/build.gradle', 'android/app/build.gradle')
    .filter(path => fs.existsSync(path));

test('no package brings ML Kit to Android', () => {
  expect(gradleFiles().length).toBeGreaterThan(5);
  expect(
    gradleFiles().filter(path =>
      /com\.google\.mlkit:|play-services-mlkit/.test(read(path)),
    ),
  ).toEqual([]);
});

test('codes are read on Android by ZXing', () => {
  expect(read('modules/barcode/android/build.gradle')).toContain(
    'io.github.zxing-cpp:android:',
  );
});

test("the build stops if Google's metrics sender comes back", () => {
  expect(read('android/app/build.gradle')).toContain(
    'com.google.android.datatransport.cct.CctBackendFactory',
  );
});

/** ONNX Runtime reads pages on Android (1.1). Later versions send telemetry to Microsoft. */
test('the page reader stays on the version without telemetry', () => {
  const gradle = read('modules/page-text/android/build.gradle');
  expect(
    gradle.match(/com\.microsoft\.onnxruntime:onnxruntime-android:[\w.]+/g),
  ).toEqual(['com.microsoft.onnxruntime:onnxruntime-android:1.23.2']);
  expect(read('android/app/build.gradle')).toContain(
    'ai.onnxruntime.TelemetryInitializer',
  );
});
