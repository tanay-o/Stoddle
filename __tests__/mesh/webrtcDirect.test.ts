// SPDX-License-Identifier: AGPL-3.0-or-later
const fs = require('fs') as {
  readdirSync(dir: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(path: string, encoding: 'utf8'): string;
};

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

test("never opens the SDK's WebRTC listener, which lets a browser connect to the phone", () => {
  const files = sources('src');
  expect(files).toContain('src/mesh/OfflineMeshService.ts');
  expect(files.filter(path => fs.readFileSync(path, 'utf8').includes('openWebrtcDirect'))).toEqual([]);
});

export {};
