// SPDX-License-Identifier: AGPL-3.0-or-later
const fs = require('fs');

export {};

// Jest runs from the repo root.
const manifest: string = fs.readFileSync(
  'android/app/src/main/AndroidManifest.xml',
  'utf8',
);
const plist: string = fs.readFileSync('ios/Stoddle/Info.plist', 'utf8');

const activity = (name: string): string =>
  manifest.match(
    new RegExp(`<activity\\s[^>]*android:name="${name}"[^>]*>`),
  )?.[0] ?? '';

test.each(['.MainActivity', 'com.yalantis.ucrop.UCropActivity'])(
  'Android keeps %s upright',
  name => {
    expect(activity(name)).toContain('android:screenOrientation="portrait"');
  },
);

test('Android 16 keeps the lock on large screens too', () => {
  expect(manifest).toContain(
    'android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY',
  );
});

// iPhone only, portrait only (user, 2026-12-03): no iPad key, no landscape anywhere.
test('iPhone stays upright', () => {
  expect(plist).toContain('UIInterfaceOrientationPortrait');
  expect(plist).not.toContain('UIInterfaceOrientationLandscape');
  expect(plist).not.toContain('~ipad');
});

test('the app is for iPhone only', () => {
  const project: string = fs.readFileSync(
    'ios/Stoddle.xcodeproj/project.pbxproj',
    'utf8',
  );
  const families = [...project.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)];
  expect(families.length).toBeGreaterThan(0);
  for (const [, family] of families) expect(family.replace(/"/g, '')).toBe('1');
});
