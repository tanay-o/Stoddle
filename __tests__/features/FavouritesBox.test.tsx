// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { FavouritesBox } from '../../src/features/me/FavouritesBox';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const candidate = (id: string, finished = true) => ({
  id,
  title: `Book ${id}`,
  author: 'Someone',
  binding: 'plum' as const,
  finished,
});
const books = [
  candidate('a', false),
  candidate('b'),
  candidate('c'),
  candidate('d'),
];

test('your three favourites show in the box, from your profile', async () => {
  await render(
    <FavouritesBox
      favourites={[{ title: 'Book b', author: 'Someone' }]}
      books={books}
      suggested={[]}
      onChange={() => {}}
    />,
  );
  expect(screen.getByText('Book b')).toBeTruthy();
});

test('Edit adds a book you tap, and a full three refuses a fourth', async () => {
  const onChange = jest.fn();
  await render(
    <FavouritesBox
      favourites={[
        { title: 'Book b', author: 'Someone' },
        { title: 'Book c', author: 'Someone' },
        { title: 'Book d', author: 'Someone' },
      ]}
      books={books}
      suggested={[]}
      onChange={onChange}
    />,
  );
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Edit favourites' })),
  );
  const a = screen.getByRole('checkbox', { name: 'Book a' });
  expect(a.props.accessibilityState).toMatchObject({
    checked: false,
    disabled: true,
  });
  await act(() =>
    fireEvent.press(screen.getByRole('checkbox', { name: 'Book c' })),
  );
  expect(onChange).toHaveBeenCalledWith([
    { title: 'Book b', author: 'Someone' },
    { title: 'Book d', author: 'Someone' },
  ]);
});

test('with none chosen, it offers your top rated', async () => {
  const onChange = jest.fn();
  await render(
    <FavouritesBox
      favourites={[]}
      books={books}
      suggested={[books[2]!, books[1]!]}
      onChange={onChange}
    />,
  );
  await act(() => fireEvent.press(screen.getByText('Use my top rated')));
  expect(onChange).toHaveBeenCalledWith([
    { title: 'Book c', author: 'Someone' },
    { title: 'Book b', author: 'Someone' },
  ]);
});
