// SPDX-License-Identifier: AGPL-3.0-or-later
import { coverTitleScale } from '../../src/ui/coverTitle';

describe('coverTitleScale', () => {
  it('leaves a title whose words fit alone', () => {
    expect(coverTitleScale('Dune', 52, 12)).toBe(1);
    expect(coverTitleScale('The Count of Monte Cristo', 52, 12)).toBe(1);
  });

  it('shrinks a title so its longest word fits on one line', () => {
    const scale = coverTitleScale('Great Expectations', 52, 12);
    expect(scale).toBeLessThan(1);
    expect(12 * 0.58 * 12 * scale).toBeLessThanOrEqual(52.0001);
  });

  it('never shrinks below 60%', () => {
    expect(coverTitleScale('Supercalifragilisticexpialidocious', 52, 12)).toBe(
      0.6,
    );
  });

  it('leaves an empty title alone', () => {
    expect(coverTitleScale('', 52, 12)).toBe(1);
    expect(coverTitleScale('   ', 52, 12)).toBe(1);
  });
});
