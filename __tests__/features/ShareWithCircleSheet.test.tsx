// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ShareWithCircleSheet } from '../../src/features/log/ShareWithCircleSheet';

test('a shared cover is kept per circle book, so another book’s cover never replaces it', async () => {
  const onShare = jest.fn(async () => {});
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <ShareWithCircleSheet
        visible
        targets={[{ circleId: 'c1', name: 'Sunday', circleBookId: 'b2' }]}
        choices={[
          {
            key: 'cover',
            label: 'The cover you wear',
            item: { kind: 'cover', coverId: 42 },
          },
          {
            key: 'quote.s1',
            label: '“Hi”',
            item: { kind: 'quote', text: 'Hi' },
          },
        ]}
        onShare={onShare}
        onClose={() => {}}
      />
    </SafeAreaProvider>,
  );
  await act(() => fireEvent.press(screen.getByLabelText('The cover you wear')));
  await act(() => fireEvent.press(screen.getByLabelText('“Hi”')));
  await act(async () => fireEvent.press(screen.getByText('Share with Sunday')));
  expect(onShare).toHaveBeenCalledWith(
    expect.objectContaining({ circleBookId: 'b2' }),
    [
      {
        key: 'cover.b2',
        item: expect.objectContaining({
          kind: 'cover',
          coverId: 42,
          book: 'b2',
        }),
      },
      {
        key: 'quote.s1',
        item: expect.objectContaining({ kind: 'quote', book: 'b2' }),
      },
    ],
  );
});
