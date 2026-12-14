// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  GEM_HOLD_DAYS,
  NEW_MEMORY,
  TAB_ROOT_SCREENS,
  WALKTHROUGHS,
  countDay,
  dueWalkthrough,
  parseMemory,
  walkthroughById,
} from '../../src/domain/walkthroughs';
import type { WalkthroughMemory } from '../../src/domain/walkthroughs';

const memory = (over: Partial<WalkthroughMemory> = {}): WalkthroughMemory => ({
  ...NEW_MEMORY,
  ...over,
});

describe('the walkthrough catalogue', () => {
  it('ids are unique and every walkthrough has 1 to 5 steps', () => {
    const ids = WALKTHROUGHS.map(w => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(12);
    for (const w of WALKTHROUGHS) {
      expect(w.steps.length).toBeGreaterThanOrEqual(1);
      expect(w.steps.length).toBeLessThanOrEqual(5);
      expect(walkthroughById(w.id)).toBe(w);
    }
  });

  it("every step's text is under 20 words", () => {
    for (const w of WALKTHROUGHS) {
      for (const step of w.steps) {
        expect(step.text.split(/\s+/).filter(Boolean).length).toBeLessThan(20);
        expect(step.title.length).toBeGreaterThan(0);
      }
    }
  });

  it('basics is first and has the fan step', () => {
    const basics = WALKTHROUGHS[0];
    expect(basics?.id).toBe('basics');
    expect(basics?.steps).toHaveLength(5);
    expect(basics?.steps[1]?.fan).toBe(true);
    expect(basics?.steps[4]?.target).toBeNull();
  });
});

describe('dueWalkthrough', () => {
  it('basics comes first', () => {
    const m = memory();
    expect(dueWalkthrough(m, 'LogHome', false)).toBe('basics');
    expect(dueWalkthrough(m, 'CirclesList', false)).toBeNull();
    expect(dueWalkthrough(m, 'Book', false)).toBeNull();
  });

  it('first visit after basics', () => {
    expect(dueWalkthrough(memory({ seen: ['basics'] }), 'CirclesList', false)).toBe(
      'circles',
    );
    expect(
      dueWalkthrough(memory({ seen: ['basics', 'circles'] }), 'CirclesList', false),
    ).toBeNull();
  });

  it('blocked waits', () => {
    expect(dueWalkthrough(memory(), 'LogHome', true)).toBeNull();
  });

  it('tips off shows nothing', () => {
    const off = memory({ showTips: false, reached: ['firstBloom'] });
    for (const screen of [...TAB_ROOT_SCREENS, 'Book', 'CircleHome', 'LogPage'] as const) {
      expect(dueWalkthrough(off, screen, false)).toBeNull();
    }
    expect(
      dueWalkthrough(memory({ showTips: false, seen: ['basics'] }), 'MeHome', false),
    ).toBeNull();
  });

  it('a milestone shows only once reached and on its screen', () => {
    const seenAll = memory({
      seen: ['basics', 'circles', 'messages', 'events', 'me'],
    });
    expect(dueWalkthrough({ ...seenAll, reached: ['firstBook'] }, 'LogHome', false)).toBe(
      'firstBook',
    );
    expect(
      dueWalkthrough({ ...seenAll, reached: ['firstBook'] }, 'MeHome', false),
    ).toBeNull();
    for (const screen of TAB_ROOT_SCREENS) {
      expect(dueWalkthrough({ ...seenAll, reached: ['firstBloom'] }, screen, false)).toBe(
        'firstBloom',
      );
    }
    expect(dueWalkthrough(seenAll, 'LogHome', false)).toBeNull();
  });

  it('a milestone waits for basics', () => {
    expect(dueWalkthrough(memory({ reached: ['firstBloom'] }), 'MeHome', false)).toBeNull();
  });

  it('one at a time, catalogue order', () => {
    expect(
      dueWalkthrough(memory({ seen: ['basics'], reached: ['firstBook'] }), 'LogHome', false),
    ).toBe('firstBook');
    // On Me, the first visit comes before a reached Bloom milestone.
    expect(
      dueWalkthrough(memory({ seen: ['basics'], reached: ['firstBloom'] }), 'MeHome', false),
    ).toBe('me');
  });
});

describe('countDay', () => {
  const tz = 'Asia/Kolkata';
  // 2026-12-03 23:00 IST is 17:30 UTC.
  const lateNight = Date.UTC(2026, 11, 3, 17, 30);

  it('the same local day twice keeps one entry', () => {
    const once = countDay([], lateNight, tz);
    expect(once).toEqual(['2026-12-03']);
    expect(countDay(once, lateNight + 30 * 60_000, tz)).toEqual(['2026-12-03']);
  });

  it('across midnight in Asia/Kolkata it adds one', () => {
    const once = countDay([], lateNight, tz);
    // 01:00 IST on the 4th.
    expect(countDay(once, lateNight + 2 * 3_600_000, tz)).toEqual([
      '2026-12-03',
      '2026-12-04',
    ]);
  });

  it(`never keeps more than ${GEM_HOLD_DAYS}`, () => {
    let days: string[] = [];
    for (let i = 0; i < 6; i++) {
      days = countDay(days, lateNight + i * 86_400_000, tz);
    }
    expect(days).toHaveLength(GEM_HOLD_DAYS);
  });
});

describe('parseMemory', () => {
  it('missing or bad JSON gives NEW_MEMORY', () => {
    expect(parseMemory(null)).toEqual(NEW_MEMORY);
    expect(parseMemory('{')).toEqual(NEW_MEMORY);
    expect(parseMemory('42')).toEqual(NEW_MEMORY);
  });

  it('keeps known ids and drops unknown ones', () => {
    const raw = JSON.stringify({
      seen: ['basics', 'nope', 3],
      reached: ['firstBook', 'other'],
      showTips: false,
      days: ['2026-12-01', 7],
    });
    expect(parseMemory(raw)).toEqual({
      seen: ['basics'],
      reached: ['firstBook'],
      showTips: false,
      days: ['2026-12-01'],
    });
  });
});
