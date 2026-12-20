// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  DISC,
  ROLL,
  arcDrop,
  clampStop,
  discBand,
  discGrowFrame,
  discRadius,
  discSideSlots,
  followStops,
  hapticAllowed,
  pageDialHeight,
  rimMark,
  rimStrip,
  rollTicks,
  shuttleRate,
  stepFeel,
} from '../../src/domain/disc';

describe('followStops', () => {
  test('one stop every 12 pt, up to the dead zone', () => {
    expect(followStops(11)).toBe(0);
    expect(followStops(12)).toBe(1);
    expect(followStops(500)).toBe(3);
    expect(followStops(-30)).toBe(-2);
  });
});

describe('shuttleRate', () => {
  test('nothing inside the dead zone', () => {
    expect(shuttleRate(36)).toBe(0);
    expect(shuttleRate(-20)).toBe(0);
  });
  test('eases in past it and caps at 40 a second', () => {
    const just = shuttleRate(37);
    expect(just).toBeGreaterThan(0);
    expect(just).toBeLessThan(3);
    expect(shuttleRate(196)).toBe(40);
    expect(shuttleRate(900)).toBe(40);
    expect(shuttleRate(-196)).toBe(-40);
  });
  test('grows the further out', () => {
    expect(shuttleRate(120)).toBeGreaterThan(shuttleRate(80));
  });
});

describe('clampStop', () => {
  test('clamps at both ends', () => {
    expect(clampStop(-3, 120, 310)).toBe(120);
    expect(clampStop(400, 120, 310)).toBe(310);
    expect(clampStop(200, 120, 310)).toBe(200);
  });
});

describe('stepFeel', () => {
  test('edge, ten or page', () => {
    expect(stepFeel(120, 120, 310)).toBe('edge');
    expect(stepFeel(310, 120, 310)).toBe('edge');
    expect(stepFeel(130, 120, 310)).toBe('ten');
    expect(stepFeel(131, 120, 310)).toBe('page');
  });
});

describe('hapticAllowed', () => {
  test('edge fires once even at speed', () => {
    expect(hapticAllowed('edge', 40, 0, 1)).toBe(true);
    expect(hapticAllowed('ten', 40, 0, 1)).toBe(true);
  });
  test('page ticks drop at speed and are spaced 40 ms', () => {
    expect(hapticAllowed('page', 20, 0, 100)).toBe(false);
    expect(hapticAllowed('page', 5, 0, 39)).toBe(false);
    expect(hapticAllowed('page', 5, 0, 40)).toBe(true);
  });
});

describe('discBand and discRadius', () => {
  test('about 22% of a 6.1-inch iPhone, never over a quarter', () => {
    expect(discBand(844, 34)).toBe(188);
    expect(discBand(667, 0)).toBe(162);
    expect(discBand(480, 0)).toBe(120);
  });
  test('a disc much wider than the screen', () => {
    expect(discRadius(390)).toBe(624);
  });
});

describe('the button row follows the rings\u2019 curve', () => {
  const { pages, gap, minutes, lift } = DISC.rows;
  const rings = pages + gap + minutes;

  test('no drop in the middle, more the further out', () => {
    expect(arcDrop(0, 500)).toBe(0);
    expect(arcDrop(150, 500)).toBeCloseTo(23.03, 1);
    expect(arcDrop(75, 500)).toBeLessThan(arcDrop(150, 500));
    expect(arcDrop(-150, 500)).toBe(arcDrop(150, 500));
  });

  test.each([360, 390, 411])(
    '%i wide: roomy slots, clear of the rings',
    width => {
      const edge = discRadius(width) - rings;
      const { slot, inner, outer } = discSideSlots(width);
      // At least a comfortable tap each, the middle slot included in the row.
      expect(slot).toBeGreaterThanOrEqual(56);
      expect(4 * slot + DISC.hubSlot + 2 * DISC.gemsPad).toBe(width);
      for (const dx of [inner, outer]) {
        const iconTop = rings + lift + arcDrop(dx, edge) + 10;
        const ringEdge = rings + arcDrop(dx + 12, edge);
        expect(iconTop - ringEdge).toBeGreaterThanOrEqual(8);
      }
    },
  );
});

describe('discGrowFrame', () => {
  const at = { width: 390, band: 150, dial: 64, fromBottom: 38 };

  test('closed, it is the dial: same size and place on the screen, whatever the page is doing', () => {
    const frame = discGrowFrame(0, { ...at, shift: 500, reduced: false });
    expect(frame).toMatchObject({
      left: 163,
      // The page sits 500 pt lower, so the circle rises by as much to stay on the dial.
      bottom: 538,
      width: 64,
      height: 64,
      borderRadius: 32,
      opacity: 1,
    });
    expect(frame.heldLeft).toBe(-163);
    expect(frame.heldBottom).toBe(-538);
  });

  test('open, it is the whole slice and moves with the page', () => {
    expect(discGrowFrame(1, { ...at, shift: 0, reduced: false })).toMatchObject(
      { left: 0, bottom: 0, width: 390, height: 150, borderRadius: 0 },
    );
  });

  test('with Reduce Motion it is always the whole slice, fading', () => {
    expect(discGrowFrame(0.25, { ...at, shift: 300, reduced: true })).toEqual({
      left: 0,
      bottom: 0,
      width: 390,
      height: 150,
      borderRadius: 0,
      opacity: 0.25,
      heldLeft: 0,
      heldBottom: 0,
    });
  });
});

describe('a ring’s drawn marks', () => {
  // An Android test phone upright: 360 wide, the page ring's radius 556, its row 40 tall.
  const strip = rimStrip(360, 556, 40);

  test('are drawn in a strip little wider than the screen, not the whole circle', () => {
    expect(strip.width).toBe(360 + 2 * DISC.markSpill);
    expect(strip.height).toBeLessThan(160);
  });

  test('the middle tick hangs from the top of the ring’s row', () => {
    const mark = rimMark(0, 8, 556, 40, strip);
    expect(mark.x1).toBeCloseTo(strip.width / 2);
    expect(mark.y1).toBeCloseTo(0);
    expect(mark.y2).toBeCloseTo(8);
    expect(mark.labelY).toBeCloseTo(20);
  });

  test('higher numbers sit to the left, so the rim follows the thumb', () => {
    const higher = rimMark(5, 8, 556, 40, strip);
    const lower = rimMark(-5, 8, 556, 40, strip);
    expect(higher.labelX).toBeLessThan(strip.width / 2);
    expect(higher.degrees).toBeLessThan(0);
    expect(lower.labelX).toBeGreaterThan(strip.width / 2);
  });

  test('every mark the ring draws fits inside the strip', () => {
    for (let k = -strip.reach; k <= strip.reach; k++) {
      if (Math.abs(k * DISC.stepPx) > 360 / 2) continue;
      const mark = rimMark(k, 1, 556, 40, strip);
      expect(mark.x1).toBeGreaterThanOrEqual(0);
      expect(mark.x1).toBeLessThanOrEqual(strip.width);
      expect(mark.labelY).toBeLessThanOrEqual(strip.height);
    }
  });
});

test('a rolling dial ticks closer together where it turns faster', () => {
  const gaps = (at: number[]) => at.slice(1).map((t, i) => t - at[i]);
  const coming = rollTicks(450, true);
  expect(coming).toHaveLength(ROLL.ticks);
  expect(Math.max(...coming)).toBeLessThan(450);
  expect(gaps(coming)).toEqual([...gaps(coming)].sort((a, b) => a - b));
  const going = gaps(rollTicks(360, false));
  expect(going).toEqual([...going].sort((a, b) => b - a));
});

test('the drawn marks reach past the screen while a ring is rolled', () => {
  for (const width of [320, 393, 440]) {
    const ring = discRadius(width) - DISC.rows.pages / 2;
    const half =
      ring *
      Math.sin(Math.asin(width / 2 / ring) + (ROLL.degrees * Math.PI) / 180);
    expect(half).toBeLessThan(width / 2 + DISC.markSpill);
  }
});

test('the scanner dial has room for its ring, its buttons and the home bar', () => {
  const { ring, whole } = pageDialHeight(393, 34);
  expect(ring).toBeGreaterThan(DISC.rows.pages);
  expect(whole - ring).toBeGreaterThanOrEqual(50 + 34);
});
