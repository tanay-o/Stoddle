// SPDX-License-Identifier: AGPL-3.0-or-later
// No Node types in this project, so the file system comes in untyped.
const files_ = require('fs');
const paths_ = require('path');

interface Entry {
  name: string;
  isDirectory(): boolean;
}

function sourceFiles(dir: string): string[] {
  return files_
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry: Entry) =>
      entry.isDirectory()
        ? sourceFiles(paths_.join(dir, entry.name))
        : [paths_.join(dir, entry.name)],
    );
}

// React Native has no crypto source, so ulid's default random number generator throws on phones
// ("Failed to find a reliable PRNG") while Jest, on Node, has one. Every call passes its own.
test('every ulid() call passes a random source', () => {
  const bare = sourceFiles('src')
    .filter(file => /\.tsx?$/.test(file))
    .filter(file => /\bulid\(\s*\)/.test(files_.readFileSync(file, 'utf8')));
  expect(bare).toEqual([]);
});

export {};
