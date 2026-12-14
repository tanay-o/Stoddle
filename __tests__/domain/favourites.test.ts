// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  favouriteFromBook,
  matchFavourites,
  toggleFavourite,
} from '../../src/domain/favourites';

const book = (id: string, title: string, author = 'A. Writer') => ({
  id,
  title,
  author,
});

test('favourites find their books in the library by title and author, in their order', () => {
  const books = [
    book('b1', 'Dune', 'Frank Herbert'),
    book('b2', 'Piranesi', 'Susanna Clarke'),
  ];
  const matched = matchFavourites(
    [
      { title: 'piranesi', author: 'Susanna Clarke' },
      { title: 'The Hobbit', author: 'J. R. R. Tolkien' },
      { title: 'Dune', author: 'Frank Herbert' },
    ],
    books,
  );
  expect(matched.map(m => m.book?.id ?? null)).toEqual(['b2', null, 'b1']);
});

test('choosing a book adds it at the end, choosing it again takes it off, and three is the most', () => {
  const a = book('a', 'A');
  const b = book('b', 'B');
  const c = book('c', 'C');
  const d = book('d', 'D');
  let favs = toggleFavourite([], a);
  favs = toggleFavourite(favs, b);
  expect(favs).toEqual([favouriteFromBook(a), favouriteFromBook(b)]);
  favs = toggleFavourite(favs, a);
  expect(favs).toEqual([favouriteFromBook(b)]);
  favs = toggleFavourite(toggleFavourite(toggleFavourite(favs, a), c), d);
  expect(favs.map(f => f.title)).toEqual(['B', 'A', 'C']);
});
