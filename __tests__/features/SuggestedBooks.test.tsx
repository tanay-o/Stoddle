// SPDX-License-Identifier: AGPL-3.0-or-later
/** Suggest a book (F18): what the circle's page shows, and the form's three ways. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { BookSuggestion } from '../../src/domain/bookSuggestions';
import { AddCircleBookScreen } from '../../src/features/circle/AddCircleBookScreen';
import { SuggestedBooks } from '../../src/features/circle/SuggestedBooks';
import { useCircle } from '../../src/stores/circle';
import { useCirclePhotos } from '../../src/stores/circlePhotos';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import * as suggestions from '../../src/stores/suggestions';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/stores/suggestions', () => ({
  addSuggestion: jest.fn(async () => ({ ok: true, id: 's' })),
  declineSuggestion: jest.fn(async () => {}),
  suggestBook: jest.fn(async () => ({ ok: true, id: 's' })),
  takeSuggestionBack: jest.fn(async () => {}),
}));
jest.mock('../../src/ui/Book3D', () => {
  const { View } = require('react-native');
  return { Book3D: () => <View testID="book-3d" /> };
});
const mockCopy = jest.fn(async (): Promise<unknown> => null);
jest.mock('../../src/data/bookCopies', () => ({ getCopy: () => mockCopy() }));
jest.mock('../../src/stores/services', () => ({
  services: () => ({ db: Promise.resolve({}), mesh: {} }),
}));

const suggestion = (
  id: string,
  by: string,
  over: Partial<BookSuggestion> = {},
): BookSuggestion => ({
  id,
  by,
  name: by === 'off1me' ? 'Ro' : 'Jonah',
  at: 1,
  state: 'waiting',
  book: {
    title: `Book ${id}`,
    author: 'Someone',
    totalPages: 127,
    wordsPerPage: 275,
    startDate: '2027-01-18',
    targetFinish: '2027-01-31',
  },
  ...over,
});
const circleOf = (
  myRole: 'admin' | 'member',
  waiting: BookSuggestion[],
): void => {
  useCircle.setState({
    circleId: 'c1',
    name: 'Sunday Classics',
    books: [],
    suggestions: waiting,
    covers: {},
    members: [],
    myRole,
  } as any);
};
const navigation = () =>
  ({
    setOptions: jest.fn(),
    navigate: jest.fn(),
    goBack: jest.fn(),
    setParams: jest.fn(),
  } as any);
const press = (label: string) =>
  act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockCopy.mockResolvedValue(null);
  useIdentity.setState({ address: 'off1me' } as any);
  useCirclePhotos.setState({ circle: 'c1', copies: {}, kept: {} });
  useLibrary.setState({ books: [], links: [], covers: {} } as any);
});

describe("on the circle's page", () => {
  const show = async () => {
    const onChange = jest.fn();
    const onCopy = jest.fn();
    await render(<SuggestedBooks onChange={onChange} onCopy={onCopy} />);
    return { onChange, onCopy };
  };

  test('nothing shows when nobody suggested anything', async () => {
    circleOf('member', []);
    await show();
    expect(screen.queryByText('Suggested books')).toBeNull();
  });

  test('a member sees what waits, and can withdraw only their own', async () => {
    circleOf('member', [suggestion('a', 'off1jo'), suggestion('b', 'off1me')]);
    await show();
    expect(screen.getByText('Suggested by Jonah')).toBeTruthy();
    expect(screen.getByText('Suggested by you')).toBeTruthy();
    expect(screen.queryByLabelText('Add, Book a')).toBeNull();
    expect(screen.queryByLabelText('Withdraw, Book a')).toBeNull();
    await press('Withdraw, Book b');
    expect(suggestions.takeSuggestionBack).toHaveBeenCalledWith('c1', 'b');
  });

  test('an admin adds, changes first or declines', async () => {
    circleOf('admin', [suggestion('a', 'off1jo')]);
    const { onChange } = await show();
    await press('Add, Book a');
    expect(suggestions.addSuggestion).toHaveBeenCalledWith('c1', 'a');
    await press('Decline, Book a');
    expect(suggestions.declineSuggestion).toHaveBeenCalledWith('c1', 'a');
    await press('Change first, Book a');
    expect(onChange).toHaveBeenCalledWith('a');
  });

  test('a failure is said, and the answers come back', async () => {
    jest
      .mocked(suggestions.addSuggestion)
      .mockRejectedValueOnce(new Error('no'));
    circleOf('admin', [suggestion('a', 'off1jo')]);
    await show();
    await press('Add, Book a');
    expect(screen.getByLabelText('Add, Book a')).toBeEnabled();
  });

  test('a declined one can be cleared', async () => {
    circleOf('member', [suggestion('b', 'off1me', { state: 'declined' })]);
    await show();
    expect(screen.getByText('Not added this time')).toBeTruthy();
    await press('Remove, Book b');
    expect(suggestions.takeSuggestionBack).toHaveBeenCalledWith('c1', 'b');
  });

  test("the suggester's own copy opens in 3D", async () => {
    useCirclePhotos.setState({
      copies: { a: { by: 'off1jo', at: 1, of: 'x', sides: {} } },
    });
    circleOf('member', [suggestion('a', 'off1jo')]);
    const { onCopy } = await show();
    await act(async () => {
      fireEvent.press(screen.getByText("See Jonah's copy in 3D"));
    });
    expect(onCopy).toHaveBeenCalledWith('a');
  });
});

describe('the form', () => {
  const show = async (params: object) => {
    const nav = navigation();
    const view = await render(
      <AddCircleBookScreen navigation={nav} route={{ params } as any} />,
    );
    return { nav, view };
  };
  const shelfBook = {
    id: 'dune',
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '9780441172719',
    totalPages: 432,
    owned: true,
    status: 'reading',
  };

  test('a member suggests a typed book, with no binding to pick', async () => {
    circleOf('member', []);
    const { nav } = await show({ suggest: true });
    expect(nav.setOptions).toHaveBeenCalledWith({ title: 'Suggest a book' });
    expect(screen.queryByText('Binding')).toBeNull();
    expect(screen.queryByText('Add book')).toBeNull();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Title'), 'Emma');
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Suggest'));
    });
    expect(suggestions.suggestBook).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ title: 'Emma', libraryBookId: null }),
    );
    expect(nav.goBack).toHaveBeenCalled();
  });

  test('a book you own is there in 3D, and says its photos go too', async () => {
    circleOf('member', []);
    useLibrary.setState({ books: [shelfBook] } as any);
    mockCopy.mockResolvedValue({
      bookId: 'dune',
      front: 'data:image/jpeg;base64,/9j/AAAA',
      frontSource: 'photo',
      spine: 'data:image/jpeg;base64,/9j/BBBB',
      back: null,
      condition: null,
    });
    await show({ suggest: true, shelfBookId: 'dune' });
    expect(screen.getByTestId('book-3d')).toBeTruthy();
    expect(screen.getByText(/Your photos go with it: front and spine/)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Suggest'));
    });
    expect(suggestions.suggestBook).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ libraryBookId: 'dune' }),
    );
  });

  test("a book you don't own is flat, and no photos go", async () => {
    circleOf('member', []);
    useLibrary.setState({ books: [{ ...shelfBook, owned: false }] } as any);
    await show({ suggest: true, shelfBookId: 'dune' });
    expect(screen.queryByTestId('book-3d')).toBeNull();
    expect(screen.queryByText(/Your photos go with it/)).toBeNull();
    expect(screen.getByText('Choose another from your shelf')).toBeTruthy();
  });

  test('with three waiting it says so instead', async () => {
    circleOf(
      'member',
      ['a', 'b', 'c'].map(id => suggestion(id, 'off1me')),
    );
    await show({ suggest: true });
    expect(screen.getByText('You have three books waiting')).toBeTruthy();
    expect(screen.queryByText('Suggest')).toBeNull();
  });

  test('a refusal is said in the form', async () => {
    jest
      .mocked(suggestions.suggestBook)
      .mockResolvedValueOnce({ ok: false, errors: ['ALREADY_HERE'] });
    circleOf('member', []);
    const { nav } = await show({ suggest: true });
    await act(async () => {
      fireEvent.press(screen.getByText('Suggest'));
    });
    expect(screen.getByText('The circle has this book already.')).toBeTruthy();
    expect(nav.goBack).not.toHaveBeenCalled();
  });

  test('an admin changes a suggestion, then adds it under its own id', async () => {
    circleOf('admin', [suggestion('a', 'off1jo')]);
    await show({ suggestionId: 'a' });
    expect(screen.getByDisplayValue('Book a')).toBeTruthy();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Total pages'), '140');
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Add book'));
    });
    expect(suggestions.addSuggestion).toHaveBeenCalledWith(
      'c1',
      'a',
      expect.objectContaining({ title: 'Book a', totalPages: 140 }),
      'off1jo',
    );
  });
});
