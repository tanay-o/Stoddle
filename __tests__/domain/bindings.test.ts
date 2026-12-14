// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  BINDING_NAMES,
  bindingForSeed,
  bindingForTitle,
  isBindingName,
  resolveBinding,
} from '../../src/domain/bindings';

test('there are eight bindings in the order the spec lists them', () => {
  expect(BINDING_NAMES).toEqual([
    'oxblood',
    'bottleGreen',
    'buckram',
    'ochre',
    'plum',
    'marbledTeal',
    'madder',
    'moss',
  ]);
});

test('a title always picks the same binding, whatever its case or padding', () => {
  const picked = bindingForTitle('Middlemarch');
  expect(BINDING_NAMES).toContain(picked);
  expect(bindingForTitle('  middlemarch ')).toBe(picked);
  expect(bindingForTitle('MIDDLEMARCH')).toBe(picked);
});

test('different titles spread over the bindings', () => {
  const titles = [
    'Middlemarch',
    'Piranesi',
    'Dune',
    'Emma',
    'Ulysses',
    'Beloved',
    'Persuasion',
    'Kindred',
  ];
  expect(new Set(titles.map(bindingForTitle)).size).toBeGreaterThan(3);
});

test('an empty seed and one with emoji still pick a binding', () => {
  expect(BINDING_NAMES).toContain(bindingForSeed(''));
  expect(BINDING_NAMES).toContain(bindingForSeed('📚📚'));
});

test('the admin pick wins; a missing or unknown name falls back to the title', () => {
  expect(resolveBinding('plum', 'Dune')).toBe('plum');
  expect(resolveBinding(undefined, 'Dune')).toBe(bindingForTitle('Dune'));
  expect(resolveBinding('neon', 'Dune')).toBe(bindingForTitle('Dune'));
  expect(resolveBinding(7, null)).toBe(bindingForTitle(''));
});

test('isBindingName only accepts the eight names', () => {
  expect(isBindingName('moss')).toBe(true);
  expect(isBindingName('Moss')).toBe(false);
  expect(isBindingName(null)).toBe(false);
});
