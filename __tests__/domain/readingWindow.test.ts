// SPDX-License-Identifier: AGPL-3.0-or-later
import { readingWindow } from '../../src/domain/readingWindow';

describe('readingWindow', () => {
  test('counts both ends of the schedule', () => {
    expect(readingWindow('2026-11-01', '2026-11-30', '2026-11-01')).toEqual({
      phase: 'during',
      day: 1,
      totalDays: 30,
      elapsed: 1 / 30,
    });
    expect(readingWindow('2026-11-01', '2026-11-30', '2026-11-30').day).toBe(
      30,
    );
  });

  test('before the start', () => {
    expect(
      readingWindow('2026-11-10', '2026-11-20', '2026-11-05'),
    ).toMatchObject({ phase: 'before', day: 1, elapsed: 0 });
  });

  test('after the finish', () => {
    expect(
      readingWindow('2026-11-10', '2026-11-20', '2026-12-01'),
    ).toMatchObject({ phase: 'after', day: 11, elapsed: 1 });
  });

  test('a one-day schedule', () => {
    expect(
      readingWindow('2026-11-10', '2026-11-10', '2026-11-10'),
    ).toMatchObject({ phase: 'during', day: 1, totalDays: 1 });
  });

  test('crosses a month and a daylight-saving change', () => {
    expect(
      readingWindow('2026-10-20', '2026-11-10', '2026-11-02'),
    ).toMatchObject({ day: 14, totalDays: 22 });
  });
});
