// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { StoredMessage } from '../../src/data/messages';
import { ChatMessage } from '../../src/features/chat/ChatMessage';

const message: StoredMessage = {
  id: 'm1',
  circleId: 'r1',
  sender: 'off1peer',
  text: 'The butler did it',
  page: 200,
  chapter: 'Part Two',
  replyTo: null,
  quote: null,
  ts: 1_700_000_000_000,
  status: 'delivered',
  bookId: null,
  spoiler: false,
};

function show(
  overrides: Partial<React.ComponentProps<typeof ChatMessage>> = {},
) {
  return render(
    <ChatMessage
      message={message}
      mine={false}
      senderName="Bo"
      quoteSenderName={null}
      readerPage={100}
      onReply={jest.fn()}
      {...overrides}
    />,
  );
}

test('a message from beyond your page is hidden until tapped', async () => {
  await show();
  expect(screen.queryByText('The butler did it')).toBeNull();
  expect(screen.queryByText('Part Two')).toBeNull();

  await fireEvent.press(screen.getByText('From page 200. Tap to reveal'));

  expect(screen.getByText('The butler did it')).toBeTruthy();
});

test('a message at or before your page is shown', async () => {
  await show({ readerPage: 200 });
  expect(screen.getByText('The butler did it')).toBeTruthy();
});

test('your own messages are never hidden and show their status', async () => {
  await show({ mine: true, readerPage: 0 });
  expect(screen.getByText('The butler did it')).toBeTruthy();
  expect(screen.getByText('Delivered')).toBeTruthy();
});

test('a quote inside a hidden message stays hidden', async () => {
  await show({
    message: { ...message, quote: { sender: 'off1x', text: 'secret' } },
    quoteSenderName: 'Cy',
  });
  expect(screen.queryByText('secret')).toBeNull();
});

test('reply passes the message up', async () => {
  const onReply = jest.fn();
  await show({ readerPage: 500, onReply });
  await fireEvent.press(screen.getByText('Reply'));
  expect(onReply).toHaveBeenCalledWith(message);
});

test('a message its sender flagged as a spoiler is hidden even before your page, until tapped', async () => {
  await show({ message: { ...message, page: 10, spoiler: true } });
  expect(screen.queryByText('The butler did it')).toBeNull();
  await fireEvent.press(screen.getByText('Spoiler. Tap to reveal'));
  expect(screen.getByText('The butler did it')).toBeTruthy();
});

test('your own spoiler is never hidden from you', async () => {
  await show({ mine: true, message: { ...message, spoiler: true } });
  expect(screen.getByText('The butler did it')).toBeTruthy();
});

describe('who reads what', () => {
  const book = (id: string, title: string) => ({
    id,
    title,
    cover: null,
    binding: 'moss' as const,
  });
  const five = [
    book('main', 'War and Peace'),
    book('b2', 'Middlemarch'),
    book('b3', 'Emma'),
    book('b4', 'Dune'),
    book('b5', 'Ulysses'),
  ];
  const shown = { readerPage: 300 };

  test('the circle chat shows at most 3 book badges, then +2', async () => {
    await show({ ...shown, senderName: 'Anna Petrova', senderBooks: five });
    expect(screen.getAllByTestId('reader-badge')).toHaveLength(3);
    expect(screen.getByText('+2')).toBeTruthy();
    expect(
      screen.getByLabelText(
        'Anna Petrova, reading War and Peace, Middlemarch, Emma, Dune and Ulysses',
      ),
    ).toBeTruthy();
  });

  test('a book with no cover shows its first letter', async () => {
    await show({ ...shown, senderBooks: [book('b2', 'Middlemarch')] });
    expect(screen.getByText('M')).toBeTruthy();
  });

  test('a book chat shows their page, or Not reading', async () => {
    await show({ ...shown, senderPage: 120 });
    expect(screen.getByText('p. 120')).toBeTruthy();
    await show({ ...shown, senderPage: 'not-reading' });
    expect(screen.getByText('Not reading')).toBeTruthy();
  });

  test('no badges on a follow-on message or my own', async () => {
    await show({ ...shown, senderBooks: five, showSender: false });
    expect(screen.queryAllByTestId('reader-badge')).toHaveLength(0);
    await show({ ...shown, senderBooks: five, mine: true });
    expect(screen.queryAllByTestId('reader-badge')).toHaveLength(0);
  });

  test('tapping the name opens their profile', async () => {
    const onOpenSender = jest.fn();
    await show({ ...shown, senderName: 'Bo', onOpenSender });
    await fireEvent.press(screen.getByText('Bo'));
    expect(onOpenSender).toHaveBeenCalledWith('off1peer');
  });
});
