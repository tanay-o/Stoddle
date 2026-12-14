// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  MARQUEE_SPEED,
  marqueeMs,
  marqueeTravel,
} from '../../src/domain/marquee';

describe('marquee', () => {
  it('does not move a title that fits', () => {
    expect(marqueeTravel(200, 300)).toBe(0);
    expect(marqueeTravel(300.5, 300)).toBe(0);
  });

  it('moves a long title by its overflow', () => {
    expect(marqueeTravel(420.2, 300)).toBe(121);
  });

  it('moves at a steady speed, never too fast', () => {
    expect(marqueeMs(MARQUEE_SPEED * 3)).toBe(3000);
    expect(marqueeMs(4)).toBe(500);
  });
});
