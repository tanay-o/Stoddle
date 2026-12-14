// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  MAX_SESSION_MINUTES,
  minuteOptions,
  minutesLabel,
} from '../../src/domain/minuteOptions';

describe('minute options', () => {
  it('runs from 5 minutes to 24 hours', () => {
    const options = minuteOptions();
    expect(options[0]).toBe(5);
    expect(options.at(-1)).toBe(MAX_SESSION_MINUTES);
    expect(MAX_SESSION_MINUTES).toBe(1440);
  });

  it('goes by 5 minutes up to 90, then wider', () => {
    const options = minuteOptions();
    expect(options.slice(0, 3)).toEqual([5, 10, 15]);
    expect(options).toContain(90);
    expect(options).not.toContain(95);
    expect(options).toEqual(expect.arrayContaining([105, 120, 150, 240, 300]));
    expect(options).not.toContain(270);
  });

  it('keeps a timer’s exact minutes as a stop of its own', () => {
    const options = minuteOptions(37);
    expect(options).toContain(37);
    expect(options.indexOf(37)).toBe(options.indexOf(35) + 1);
    expect(minuteOptions(2)[0]).toBe(2);
    expect(minuteOptions(2000)).toEqual(minuteOptions());
  });

  it('labels minutes, then hours', () => {
    expect(minutesLabel(45)).toBe('45 min');
    expect(minutesLabel(90)).toBe('90 min');
    expect(minutesLabel(105)).toBe('1 h 45');
    expect(minutesLabel(180)).toBe('3 h');
    expect(minutesLabel(1440)).toBe('24 h');
  });
});
