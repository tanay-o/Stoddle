// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  FLICK_DX,
  FLICK_VX,
  flickStep,
  flickTilt,
  optionAngles,
  optionOffset,
  optionTravel,
  pick,
  pointerRotation,
  rotationFor,
  spreadFor,
  thumbAngle,
  INTRO,
  SCROLL_START,
  SCROLL_STEP,
  scrollGemsStep,
  OUTER,
  REST_MS,
  REST_RADIUS,
  pickRings,
  ringAngles,
  ringEdge,
  spreadAt,
  trackArc,
  litDashOffset,
} from '../../src/domain/dial';

const ANGLES = optionAngles(5, 150);
const DEAD = 28;

/** Where a thumb sits at `deg` (0 right, 90 straight up) and `r` points from the centre, in screen terms. */
function at(deg: number, r = 80) {
  const rad = (deg * Math.PI) / 180;
  return { dx: r * Math.cos(rad), dy: -r * Math.sin(rad) };
}

test('five options spread over 150 degrees, centred straight up, left to right', () => {
  expect(ANGLES).toEqual([165, 127.5, 90, 52.5, 15]);
});

test('one option sits straight up', () => {
  expect(optionAngles(1, 150)).toEqual([90]);
});

test('the thumb angle reads 0 to the right, 90 up and 180 to the left', () => {
  expect(thumbAngle(10, 0)).toBeCloseTo(0);
  expect(thumbAngle(0, -10)).toBeCloseTo(90);
  expect(thumbAngle(-10, 0)).toBeCloseTo(180);
});

test('pointing at each option picks it', () => {
  ANGLES.forEach((deg, index) => {
    const { dx, dy } = at(deg);
    expect(pick(dx, dy, DEAD, ANGLES)).toBe(index);
  });
});

test('each option owns the slice up to halfway to its neighbours', () => {
  // Halfway between Circle (127.5) and Log (90) is 108.75.
  const nearCircle = at(109);
  const nearLog = at(108.5);
  expect(pick(nearCircle.dx, nearCircle.dy, DEAD, ANGLES)).toBe(1);
  expect(pick(nearLog.dx, nearLog.dy, DEAD, ANGLES)).toBe(2);
});

test('a thumb inside the dead zone picks nothing, so lifting there cancels', () => {
  const { dx, dy } = at(90, DEAD - 1);
  expect(pick(dx, dy, DEAD, ANGLES)).toBe(-1);
  expect(pick(0, 0, DEAD, ANGLES)).toBe(-1);
});

test('a thumb below the button clamps to the nearest end', () => {
  const lowLeft = at(200);
  const lowRight = at(-20);
  const straightDown = at(-90);
  expect(pick(lowLeft.dx, lowLeft.dy, DEAD, ANGLES)).toBe(0);
  expect(pick(lowRight.dx, lowRight.dy, DEAD, ANGLES)).toBe(4);
  // Straight down leans right by a hair of floating point; either end is fine, never the middle.
  expect([0, 4]).toContain(
    pick(straightDown.dx, straightDown.dy, DEAD, ANGLES),
  );
});

test('the pointer turns clockwise from straight up, and stays on the top half', () => {
  const up = at(90);
  const left = at(180);
  const right = at(0);
  const below = at(-45);
  expect(pointerRotation(up.dx, up.dy)).toBeCloseTo(0);
  expect(pointerRotation(left.dx, left.dy)).toBeCloseTo(-90);
  expect(pointerRotation(right.dx, right.dy)).toBeCloseTo(90);
  expect(pointerRotation(below.dx, below.dy)).toBeCloseTo(90);
});

test('an option angle maps to the pointer rotation that faces it', () => {
  expect(rotationFor(90)).toBe(0);
  expect(rotationFor(165)).toBe(-75);
  expect(rotationFor(15)).toBe(75);
});

test('an option sits on the arc at its angle, above the centre', () => {
  const top = optionOffset(90, 112);
  expect(top.x).toBeCloseTo(0);
  expect(top.y).toBeCloseTo(-112);
  const left = optionOffset(165, 112);
  expect(left.x).toBeCloseTo(-108.18, 1);
  expect(left.y).toBeCloseTo(-28.99, 1);
});

test('every option lands on its place when the fan is fully open', () => {
  for (let index = 0; index < 5; index++) {
    expect(optionTravel(1, index, 0.06)).toBeCloseTo(1);
    expect(optionTravel(0, index, 0.06)).toBe(0);
  }
});

test('later options leave later, and a spring past open carries them past their place', () => {
  expect(optionTravel(0.5, 0, 0.06)).toBeGreaterThan(
    optionTravel(0.5, 4, 0.06),
  );
  expect(optionTravel(0.1, 4, 0.06)).toBe(0);
  expect(optionTravel(1.1, 2, 0.06)).toBeGreaterThan(1);
});

describe('the launch intro', () => {
  test('the gems fan out at once, then all fold back', () => {
    expect(INTRO.fanAt).toBe(0);
    expect(INTRO.fanAt).toBeLessThan(INTRO.foldAt);
    expect(INTRO.doneAt).toBe(INTRO.foldAt + INTRO.foldFor);
  });

  test('it is quick: about a second and a quarter in all', () => {
    expect(INTRO.foldAt - INTRO.fanAt).toBeGreaterThanOrEqual(800);
    expect(INTRO.doneAt).toBeLessThanOrEqual(1300);
    expect(INTRO.fadeFor).toBeLessThanOrEqual(200);
  });
});

describe('fewer gems', () => {
  it('keeps the five-tab spread and narrows it for fewer', () => {
    expect(spreadFor(5)).toBe(150);
    expect(spreadFor(4)).toBe(112.5);
    expect(spreadFor(3)).toBe(75);
    expect(spreadFor(1)).toBe(0);
  });
});

describe('flick', () => {
  it('steps right or left on a quick sideways flick', () => {
    expect(flickStep(40, 4, 600)).toBe(1);
    expect(flickStep(-40, -4, -600)).toBe(-1);
  });

  it('ignores a flick that is too short, too slow, too vertical, or slowing back', () => {
    expect(flickStep(FLICK_DX - 1, 0, 900)).toBe(0);
    expect(flickStep(40, 0, FLICK_VX - 1)).toBe(0);
    expect(flickStep(40, 30, 900)).toBe(0);
    expect(flickStep(40, 0, -400)).toBe(0);
  });

  it('leans with the thumb, up to the limit', () => {
    expect(flickTilt(0, 6)).toBe(0);
    expect(flickTilt(FLICK_DX, 6)).toBe(3);
    expect(flickTilt(500, 6)).toBe(6);
    expect(flickTilt(-500, 6)).toBe(-6);
  });
});

describe('the secondary ring', () => {
  test('rest gems sit nearer the dial than the tabs, and hide after five seconds', () => {
    expect(REST_RADIUS).toBeLessThan(112);
    // Still clear of the 64 pt dial with 52 pt gems.
    expect(REST_RADIUS).toBeGreaterThan(32 + 26);
    expect(REST_MS).toBe(5000);
  });

  test('a ring keeps the tabs’ gap between gems along the arc, so a wider ring spreads less', () => {
    expect(spreadAt(5, 112)).toBeCloseTo(spreadFor(5));
    expect(spreadAt(3, 172)).toBeCloseTo((2 * 37.5 * 112) / 172);
    expect(spreadAt(1, 172)).toBe(0);
    // A close ring never wraps below the dial.
    expect(spreadAt(5, 88)).toBe(150);
  });

  test('a ring sits round a centre, kept inside the screen edges', () => {
    expect(ringAngles(2, 20, 90, 30)).toEqual([100, 80]);
    expect(ringAngles(2, 20, 160, 30)).toEqual([150, 130]);
    expect(ringAngles(2, 20, 10, 30)).toEqual([50, 30]);
    // Too wide to move: it stays straight up.
    expect(ringAngles(3, 140, 160, 30)).toEqual([160, 90, 20]);
    expect(ringAngles(0, 0, 90, 30)).toEqual([]);
  });

  test('the edge angle is where a gem would reach the side of the screen', () => {
    expect(ringEdge(172, 172)).toBe(0);
    expect(ringEdge(172, 86)).toBeCloseTo(60);
    expect(ringEdge(100, 200)).toBe(0);
  });

  test('a thumb near the tabs picks a tab, and further out picks from the secondary ring', () => {
    const inner = optionAngles(4, spreadFor(4));
    const outer = [100, 80];
    const split = 142;
    const near = at(inner[1], 112);
    expect(pickRings(near.dx, near.dy, DEAD, split, inner, outer)).toBe(1);
    const far = at(80, 172);
    expect(pickRings(far.dx, far.dy, DEAD, split, inner, outer)).toBe(
      OUTER + 1,
    );
    const centre = at(90, 10);
    expect(pickRings(centre.dx, centre.dy, DEAD, split, inner, outer)).toBe(-1);
    // With nothing on the outer ring, far out still picks a tab.
    expect(pickRings(far.dx, far.dy, DEAD, split, inner, [])).toBe(
      pick(far.dx, far.dy, DEAD, inner),
    );
  });
});

describe('the track', () => {
  const rad = (deg: number) => (deg * Math.PI) / 180;

  test('runs flat to the outer edge of each end gem, then a short tail', () => {
    const arc = trackArc(150, 112, 26, 14);
    // 75 degrees of gems each way, then the gem's disc and the tail.
    expect(arc.length).toBeCloseTo(112 * rad(75) + 26 + 14);
    expect(rad(arc.half) * 112).toBeCloseTo(arc.length);
  });

  test('a ring of one gem still reaches past both sides of it', () => {
    expect(trackArc(0, 172, 26, 14).length).toBeCloseTo(40);
  });

  test('the fade starts exactly at the end gem’s disc edge', () => {
    for (const [spread, radius] of [
      [150, 112],
      [150, 106],
      [0, 172],
      [90, 172],
    ]) {
      const arc = trackArc(spread, radius, 26, 14);
      // A gradient runs along the chord from the arc's middle to its tip, so the stop is where
      // the disc's edge falls when dropped onto that chord.
      const point = (angle: number) => ({
        x: radius * Math.sin(angle),
        y: radius * (1 - Math.cos(angle)),
      });
      const tip = point(rad(arc.half));
      const edge = point(rad(spread / 2) + 26 / radius);
      const along =
        (edge.x * tip.x + edge.y * tip.y) / (tip.x ** 2 + tip.y ** 2);
      expect(arc.solid).toBeCloseTo(along);
      expect(arc.solid).toBeGreaterThan(0);
      expect(arc.solid).toBeLessThan(1);
    }
  });

  test('the lit stretch’s dash starts half its length before the gem', () => {
    // The tip is at 175 degrees, so a gem at 165 is 10 degrees along.
    const offset = litDashOffset(175, 165, 112, 60, 300);
    const start = 112 * rad(10) - 30;
    // The dash repeats every 60 + 2 * 300, so a positive offset puts its start there.
    expect(offset).toBeCloseTo(660 - start);
  });
});

describe('scrollGemsStep', () => {
  const run = (ys: number[]) => {
    let state = SCROLL_START;
    const signals: (string | null)[] = [];
    for (const y of ys) {
      const next = scrollGemsStep(state, y);
      state = next.state;
      signals.push(next.signal);
    }
    return signals.filter(Boolean);
  };

  test('scrolling down hides the gems once', () => {
    expect(run([0, 10, 30, 60, 200, 400])).toEqual(['hide']);
  });

  test('scrolling back up shows them again', () => {
    expect(run([0, 100, 300, 290, 270])).toEqual(['hide', 'show']);
  });

  test('small jitters give nothing', () => {
    expect(run([0, 100, 110, 95, 105, 90])).toEqual(['hide']);
  });

  test('a turn is measured from the far point of the run', () => {
    // Down to 500, then up 30: shows, though 470 is still far below where it hid.
    expect(run([0, 100, 500, 470])).toEqual(['hide', 'show']);
  });

  test('reaching the top always shows them', () => {
    expect(run([0, 100, 0])).toEqual(['hide', 'show']);
    expect(run([0, 5, 0])).toEqual([]);
  });

  test('each further step up shows them again', () => {
    expect(run([0, 300, 270, 240, 230])).toEqual(['hide', 'show', 'show']);
  });

  test('back down after showing hides again', () => {
    expect(run([0, 100, 60, 100])).toEqual(['hide', 'show', 'hide']);
  });

  test('the bounce past the top counts as the top', () => {
    expect(run([0, 100, -40])).toEqual(['hide', 'show']);
  });

  test('a long way down the first time hides at the step', () => {
    expect(scrollGemsStep(SCROLL_START, SCROLL_STEP).signal).toBe('hide');
    expect(scrollGemsStep(SCROLL_START, SCROLL_STEP - 1).signal).toBeNull();
  });
});
