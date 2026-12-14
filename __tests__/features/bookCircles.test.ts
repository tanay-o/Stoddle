// SPDX-License-Identifier: AGPL-3.0-or-later
import { circlesOfBook } from '../../src/features/log/bookCircles';

const circle = (id: string, background: number | null) => ({
  id,
  name: id,
  unread: 0,
  bookTitle: null,
  binding: 'plum' as const,
  books: [],
  background,
});
const link = (circleId: string) => ({
  bookId: 'b1',
  circleId,
  circleBookId: 'main',
});

test("a book's circles carry their paintings, in the order it joined them", () => {
  const circles = [circle('c1', null), circle('c2', 5)];
  expect(
    circlesOfBook([link('c1'), link('c2')] as any, circles, 'b1').map(
      c => c.background,
    ),
  ).toEqual([null, 5]);
});
