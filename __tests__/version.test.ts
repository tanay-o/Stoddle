// SPDX-License-Identifier: AGPL-3.0-or-later
const fs = require('fs');

const read = (path: string): string => fs.readFileSync(path, 'utf8');
const all = (text: string, pattern: RegExp): string[] => [...text.matchAll(pattern)].map(match => match[1]);

test('iOS and Android carry the same version as package.json', () => {
  const { version } = JSON.parse(read('package.json'));
  const gradle = read('android/app/build.gradle');
  const xcode = read('ios/Stoddle.xcodeproj/project.pbxproj');

  expect(all(gradle, /versionName "([^"]+)"/g)).toEqual([version]);
  expect(new Set(all(xcode, /MARKETING_VERSION = ([^;]+);/g))).toEqual(new Set([version]));

  const [androidBuild] = all(gradle, /versionCode (\d+)/g);
  expect(new Set(all(xcode, /CURRENT_PROJECT_VERSION = (\d+);/g))).toEqual(new Set([androidBuild]));
});
