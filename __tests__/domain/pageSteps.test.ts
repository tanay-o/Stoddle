// SPDX-License-Identifier: AGPL-3.0-or-later
import { backFrom, firstStep, nextStep } from '../../src/domain/pageSteps';

test('writing and drawing both lead to adding, then to the whole page', () => {
  expect(firstStep(false)).toBe('write');
  expect(nextStep('write')).toBe('add');
  expect(nextStep('draw')).toBe('add');
  expect(nextStep('add')).toBe('whole');
});

test('Back goes a step back, and leaves from the first', () => {
  expect(backFrom('whole', false)).toBe('add');
  expect(backFrom('add', false)).toBe('write');
  expect(backFrom('draw', false)).toBe('write');
  expect(backFrom('write', false)).toBeNull();
});

test('a photo starts with adding things, and is left from there', () => {
  expect(firstStep(true)).toBe('add');
  expect(backFrom('add', true)).toBeNull();
  expect(backFrom('draw', true)).toBe('add');
});
