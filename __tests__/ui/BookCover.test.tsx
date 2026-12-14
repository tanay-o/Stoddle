// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { BookCover } from '../../src/ui/BookCover';

test('a cloth cover with no picture counts as drawn at once', async () => {
  const onLoad = jest.fn();
  await render(<BookCover binding="buckram" title="Dune" onLoad={onLoad} />);
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a cover with a picture counts as drawn once the picture loads', async () => {
  const onLoad = jest.fn();
  await render(
    <BookCover
      binding="buckram"
      image="data:image/png;base64,AA"
      onLoad={onLoad}
    />,
  );
  expect(onLoad).not.toHaveBeenCalled();
  await fireEvent(
    screen.getByTestId('cover-image', { includeHiddenElements: true }),
    'load',
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
});

test('a picture that fails still counts, so it never holds the launch', async () => {
  const onLoad = jest.fn();
  await render(
    <BookCover
      binding="buckram"
      image="data:image/png;base64,AA"
      onLoad={onLoad}
    />,
  );
  await fireEvent(
    screen.getByTestId('cover-image', { includeHiddenElements: true }),
    'error',
  );
  expect(onLoad).toHaveBeenCalledTimes(1);
});
