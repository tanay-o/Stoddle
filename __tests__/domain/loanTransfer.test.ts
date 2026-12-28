// SPDX-License-Identifier: AGPL-3.0-or-later
/** How far a lent book's files are, on both phones (1.2). */
import {
  BYTES_A_SECOND,
  comingOf,
  movedLabel,
  readComing,
  sizeLabel,
  speedOf,
  timeLabel,
  transferOf,
} from '../../src/domain/loanTransfer';
import type { SizedFile } from '../../src/domain/loanTransfer';
import type { Loan } from '../../src/domain/loans';

const file = (
  name: string,
  size: number,
  done = false,
  way: 'in' | 'out' = 'out',
): SizedFile => ({ name, label: name, size, done, way });
const loan = (over: Partial<Loan>) =>
  ({
    role: 'lender',
    state: 'active',
    peerFiles: true,
    restored: false,
    ...over,
  } as Loan);

test('the lender sees each part, and the sum of them', () => {
  const now = transferOf(
    loan({}),
    [file('Front', 94_000, true), file('Spine', 12_000), file('Back', 90_000)],
    { name: 'Spine', percentage: 50 },
    0,
  );
  expect(now).toMatchObject({
    way: 'out',
    bytes: 196_000,
    moved: 100_000,
    there: false,
    agreed: false,
  });
  expect(now!.parts.map(p => p.state)).toEqual(['there', 'going', 'next']);
});

test('the borrower goes by what is saved here and what the other phone said', () => {
  const taking = loan({
    role: 'borrower',
    coming: { files: 2, bytes: 100_000 },
  });
  expect(transferOf(taking, [], undefined, 0)).toMatchObject({
    way: 'in',
    moved: 0,
    there: false,
  });
  expect(transferOf(taking, [], undefined, 40_000)!.moved).toBe(40_000);
  const one = [file('a', 60_000, true, 'in')];
  expect(transferOf(taking, one, undefined, 40_000)!.moved).toBe(60_000);
  const both = [...one, file('b', 40_000, true, 'in')];
  // Here, but the lender's phone hasn't said that it knows.
  expect(transferOf(taking, both, undefined, 0)).toMatchObject({
    there: true,
    agreed: false,
    moved: 100_000,
  });
  const known = loan({
    role: 'borrower',
    coming: { files: 2, bytes: 100_000, all: true },
  });
  expect(transferOf(known, both, undefined, 0)!.agreed).toBe(true);
});

test('on the way back it is the borrower who sends', () => {
  const back = { state: 'giving_back' as const };
  expect(
    transferOf(
      loan({ ...back, role: 'borrower' }),
      [file('p', 10)],
      undefined,
      0,
    ),
  ).toMatchObject({ way: 'out', back: true });
  expect(
    transferOf(
      loan({ ...back, coming: { files: 1, bytes: 10 } }),
      [file('Front', 5)],
      undefined,
      0,
    ),
  ).toMatchObject({ way: 'in', back: true });
});

test('nothing goes across for a phone on 1.1, a refused offer, or a restored loan', () => {
  const files = [file('Front', 5)];
  expect(
    transferOf(loan({ peerFiles: false }), files, undefined, 0),
  ).toBeNull();
  expect(
    transferOf(loan({ state: 'declined' }), files, undefined, 0),
  ).toBeNull();
  expect(transferOf(loan({ restored: true }), files, undefined, 0)).toBeNull();
  expect(transferOf(loan({ role: 'borrower' }), [], undefined, 0)).toBeNull();
});

test('what a phone says is coming is checked', () => {
  expect(comingOf([file('a', 5, true), file('b', 6)])).toEqual({
    files: 2,
    bytes: 11,
  });
  expect(comingOf([file('a', 5, true)])).toEqual({
    files: 1,
    bytes: 5,
    all: true,
  });
  expect(comingOf([file('a', 5, true, 'in')])).toBeNull();
  for (const bad of [
    null,
    'x',
    { files: 0, bytes: 5 },
    { files: 99, bytes: 5 },
    { files: 1, bytes: -1 },
    { files: 1, bytes: 1.5 },
    { files: 1, bytes: 1e12 },
  ])
    expect(readComing(bad)).toBeNull();
  expect(readComing({ files: 1, bytes: 5, all: 'yes' })).toEqual({
    files: 1,
    bytes: 5,
  });
});

test('sizes and times in plain words', () => {
  expect(sizeLabel(40)).toBe('1 KB');
  expect(sizeLabel(196_000)).toBe('196 KB');
  expect(sizeLabel(1_400_000)).toBe('1.4 MB');
  expect(movedLabel(160_000, 285_000)).toBe('160 of 285 KB');
  expect(movedLabel(160_000, 1_400_000)).toBe('160 KB of 1.4 MB');
  expect(movedLabel(0, 285_000)).toBe('0 of 285 KB');
  expect(timeLabel(285_000)).toBe('about 5 minutes');
  expect(timeLabel(54_000)).toBe('about a minute');
  expect(timeLabel(1000)).toBe('less than a minute');
});

test('the speed is the measured one until this transfer has shown its own', () => {
  expect(speedOf(5000, 60_000)).toBe(BYTES_A_SECOND);
  expect(speedOf(50_000, 2000)).toBe(BYTES_A_SECOND);
  expect(speedOf(200_000, 20_000)).toBe(10_000);
});
