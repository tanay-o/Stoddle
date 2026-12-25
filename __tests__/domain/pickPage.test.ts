// SPDX-License-Identifier: AGPL-3.0-or-later
import { LEAF } from '../../src/domain/book3d';
import {
  WORDS_BOX,
  pickPage,
  pickTabs,
  stuckBox,
} from '../../src/domain/pickPage';
import { QUOTED_PICKS } from '../../src/domain/quotedPicks';

const apart = (
  a: ReturnType<typeof stuckBox>,
  b: ReturnType<typeof stuckBox>,
) =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe.each(QUOTED_PICKS.map(pick => [pick.title, pick] as const))(
  '%s',
  (_, pick) => {
    const page = pickPage(pick);
    const stuck = page.own!.stuck;
    const boxes = stuck.map(stuckBox);

    it('has its line and where it is, and can not be edited', () => {
      expect(page.text).toContain(pick.quote);
      expect(page).toMatchObject({
        kind: 'pick',
        who: pick.author,
        sub: pick.where,
        locked: true,
      });
    });

    it('has things stuck on every side, none over the words or each other', () => {
      expect(stuck.length).toBeGreaterThanOrEqual(4);
      boxes.forEach((box, i) => {
        expect(apart(box, WORDS_BOX)).toBe(true);
        boxes
          .slice(i + 1)
          .forEach(other => expect(apart(box, other)).toBe(true));
      });
      const past = {
        right: boxes.some(b => b.x + b.w > LEAF.width),
        top: boxes.some(b => b.y < 0),
        bottom: boxes.some(b => b.y + b.h > LEAF.height),
      };
      expect(past).toEqual({ right: true, top: true, bottom: true });
      expect(new Set(stuck.map(one => one.item.kind)).size).toBe(3);
    });

    it('sticks out of the closed book, the same each time', () => {
      expect(pickTabs(pick).length).toBeGreaterThanOrEqual(3);
      expect(pickTabs(pick)).toBe(pickTabs(pick));
      expect(pickPage(pick)).toEqual(page);
    });
  },
);
