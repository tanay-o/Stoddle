// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  CARD_GAP,
  CARD_MAX_SHARE,
  CARD_MAX_WIDTH,
  CARD_MIN_HEIGHT,
  cardPlace,
  clipHole,
} from '../../src/features/walkthrough/cardPlace';
import { radius, spacing } from '../../src/ui/theme';

const WINDOW = { width: 390, height: 844 };
const INSETS = { top: 47, bottom: 34 };

test('no hole: no place, the card is centred', () => {
  expect(cardPlace(null, WINDOW, INSETS)).toBeNull();
});

test('a hole at the bottom puts the card just above it', () => {
  const hole = { x: 88, y: 652, width: 141, height: 110 };
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.side).toBe('above');
  expect(place?.bottom).toBe(WINDOW.height - hole.y + CARD_GAP);
  expect(place?.top).toBeUndefined();
  expect(place?.maxHeight).toBe(
    Math.min(
      WINDOW.height * CARD_MAX_SHARE,
      hole.y - CARD_GAP - INSETS.top - spacing.md,
    ),
  );
});

test('a hole near the top puts the card just below it', () => {
  const hole = { x: 8, y: 150, width: 374, height: 76 };
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.side).toBe('below');
  expect(place?.top).toBe(226 + CARD_GAP);
  expect(place?.bottom).toBeUndefined();
});

test('a hole in the middle goes below while a card fits there', () => {
  const hole = { x: 8, y: 422, width: 374, height: 52 };
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.side).toBe('below');
  expect(place?.top).toBe(474 + CARD_GAP);
});

test('the card is centred on the hole and the tail points at its centre', () => {
  const hole = { x: 155, y: 730, width: 80, height: 80 };
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.width).toBe(CARD_MAX_WIDTH);
  expect(place?.left).toBe((WINDOW.width - CARD_MAX_WIDTH) / 2);
  expect((place?.left ?? 0) + (place?.tailX ?? 0)).toBe(195);
});

test('a hole by the edge keeps the card in the gutter and the tail off its corner', () => {
  const hole = { x: 0, y: 700, width: 40, height: 40 };
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.left).toBe(spacing.md);
  expect(place?.tailX).toBe(radius.lg);
  const right = cardPlace({ ...hole, x: 350 }, WINDOW, INSETS);
  expect((right?.left ?? 0) + (right?.width ?? 0)).toBe(
    WINDOW.width - spacing.md,
  );
  expect(right?.tailX).toBe((right?.width ?? 0) - radius.lg);
});

test('a narrow window narrows the card to the gutters', () => {
  const place = cardPlace(
    { x: 100, y: 100, width: 40, height: 40 },
    { width: 320, height: 568 },
    { top: 20, bottom: 0 },
  );
  expect(place?.width).toBe(320 - 2 * spacing.md);
});

test('a tall window caps the card at its share of the height', () => {
  const place = cardPlace(
    { x: 100, y: 40, width: 40, height: 40 },
    { width: 390, height: 2000 },
    INSETS,
  );
  expect(place?.side).toBe('below');
  expect(place?.maxHeight).toBe(2000 * CARD_MAX_SHARE);
});

test('a hole round the whole screen centres the card (empty Events froze the app)', () => {
  // The empty Events screen is the step's target, padded past the window's edges.
  const hole = {
    x: -spacing.sm,
    y: -spacing.sm,
    width: WINDOW.width + 2 * spacing.sm,
    height: WINDOW.height + 2 * spacing.sm,
  };
  expect(cardPlace(hole, WINDOW, INSETS)).toBeNull();
});

test('no room for a card on either side centres it', () => {
  // About 100 pt above and below: neither fits a card.
  const hole = { x: 8, y: 175, width: 374, height: 540 };
  expect(cardPlace(hole, WINDOW, INSETS)).toBeNull();
});

test('little room on both sides picks the roomier one', () => {
  const window = { width: 390, height: 400 };
  const above = cardPlace(
    { x: 100, y: 250, width: 40, height: 60 },
    window,
    INSETS,
  );
  expect(above?.side).toBe('above');
  const below = cardPlace(
    { x: 100, y: 80, width: 40, height: 60 },
    window,
    INSETS,
  );
  expect(below?.side).toBe('below');
});

test('a hole below the window centres the card (the demo froze the app)', () => {
  // Log reading's disc, on the page the demo puts away: slid a window's height down.
  const hole = { x: 40, y: 400 + WINDOW.height, width: 310, height: 310 };
  expect(clipHole(hole, WINDOW)).toBeNull();
  expect(cardPlace(hole, WINDOW, INSETS)).toBeNull();
});

test('a hole above the window, or off its side, centres the card', () => {
  expect(cardPlace({ x: 8, y: -900, width: 374, height: 200 }, WINDOW, INSETS)).toBeNull();
  expect(cardPlace({ x: 400, y: 200, width: 300, height: 100 }, WINDOW, INSETS)).toBeNull();
});

test('a hole partly off screen is clipped to the window', () => {
  // A row whose bottom half is below the fold.
  const hole = { x: 8, y: 700, width: 374, height: 300 };
  expect(clipHole(hole, WINDOW)).toEqual({ x: 8, y: 700, width: 374, height: 144 });
  const place = cardPlace(hole, WINDOW, INSETS);
  expect(place?.side).toBe('above');
  expect(place?.bottom).toBe(WINDOW.height - 700 + CARD_GAP);
});

test('wherever the hole is, a placed card is inside the window', () => {
  for (const window of [WINDOW, { width: 375, height: 667 }]) {
    for (let y = -1200; y <= 1600; y += 37) {
      for (const height of [20, 120, 400, 900]) {
        for (const x of [-500, -8, 40, 200, 380, 700]) {
          const place = cardPlace({ x, y, width: 120, height }, window, INSETS);
          if (!place) continue;
          const top =
            place.side === 'below'
              ? place.top!
              : window.height - place.bottom! - place.maxHeight;
          const bottom =
            place.side === 'below'
              ? place.top! + place.maxHeight
              : window.height - place.bottom!;
          expect(top).toBeGreaterThanOrEqual(0);
          expect(bottom).toBeLessThanOrEqual(window.height);
          expect(place.maxHeight).toBeGreaterThanOrEqual(CARD_MIN_HEIGHT);
          expect(place.left).toBeGreaterThanOrEqual(0);
          expect(place.left + place.width).toBeLessThanOrEqual(window.width);
        }
      }
    }
  }
});
