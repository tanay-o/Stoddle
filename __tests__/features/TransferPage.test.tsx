// SPDX-License-Identifier: AGPL-3.0-or-later
/** The waiting screen, the small ring, and an offer with its size (1.2). */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Loan } from '../../src/domain/loans';
import { OfferSheet } from '../../src/features/loans/OfferSheet';
import { TransferPage } from '../../src/features/loans/TransferPage';
import { TransferSign } from '../../src/features/loans/TransferSign';
import { goTo } from '../../src/features/navigationRef';
import { useCatchingUp } from '../../src/stores/catchingUp';
import { useCircles } from '../../src/stores/circles';
import { useEvents } from '../../src/stores/events';
import { useLibrary } from '../../src/stores/library';
import { useLoanFiles } from '../../src/stores/loanFiles';
import { useLoans } from '../../src/stores/loans';
import { useNearby } from '../../src/stores/nearby';
import { useTransferPage } from '../../src/stores/transferPage';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/features/navigationRef', () => ({ goTo: jest.fn() }));

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'lender',
  peer: { address: 'off1jonah', name: 'Jonah', emoji: '', colour: '' },
  profileId: 'p1',
  edition: {
    isbn: '9780441172719',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    published: null,
    publisher: null,
    coverId: null,
  },
  state: 'active',
  peerFiles: true,
  returnBy: null,
  progress: null,
  progressAt: null,
  extras: null,
  coverFileId: null,
  restored: false,
  createdAt: Date.now(),
  closedAt: null,
  ...over,
});
const file = (name: string, size: number, done: boolean) => ({
  loanId: 'L1',
  name,
  way: 'out' as const,
  kind: 'front' as const,
  label: name,
  place: 0,
  done,
  size,
});
const show = (one: Loan) => {
  useLoans.setState({ loans: [one] });
  useTransferPage.getState().show(one.id);
  return render(<TransferPage />);
};
const near = (...present: string[]) => useNearby.setState({ present });
const press = (name: string) =>
  act(async () => {
    fireEvent.press(screen.getByRole('button', { name }));
  });

beforeEach(() => {
  jest.clearAllMocks();
  near('off1jonah');
  useLibrary.setState({ books: [], covers: {} });
  useLoanFiles.getState().reset();
  useLoanFiles.setState({
    files: {
      L1: [
        file('Front', 94_000, true),
        file('Spine', 12_000, true),
        file('Back', 90_000, false),
      ],
    },
    going: { L1: { name: 'Back', percentage: 60 } },
  });
  useTransferPage.getState().close();
  useCatchingUp.setState({ circleId: null });
});

test('going across: stay near, how much, how long, and each part', async () => {
  await show(loan());
  expect(screen.getByText('Stay near Jonah')).toBeTruthy();
  expect(screen.getByText('160 of 196 KB')).toBeTruthy();
  expect(screen.getByText('About a minute left')).toBeTruthy();
  expect(screen.getByText('54 KB of 90 KB')).toBeTruthy();
  await press('Carry on reading');
  expect(screen.queryByTestId('transfer-page')).toBeNull();
});

test('out of reach it waits, and says nothing is lost', async () => {
  near();
  await show(loan());
  expect(screen.getByText('Jonah is out of reach')).toBeTruthy();
  expect(screen.getByText('Waiting')).toBeTruthy();
});

test('it is done only once their phone has said it has all of it', async () => {
  await show(loan());
  await act(() =>
    useLoanFiles.setState({
      files: { L1: [file('Front', 94_000, true)] },
      going: {},
    }),
  );
  expect(screen.getByText('Jonah has it')).toBeTruthy();
  expect(screen.getByText("Jonah's phone has all of it")).toBeTruthy();
  await press('Done');
  expect(screen.queryByTestId('transfer-page')).toBeNull();
});

test('before their yes, and after a no', async () => {
  await show(loan({ state: 'offered' }));
  expect(screen.getByText('Waiting for Jonah')).toBeTruthy();
  await act(() => useLoans.setState({ loans: [loan({ state: 'declined' })] }));
  expect(screen.getByText('Jonah said no thanks')).toBeTruthy();
  // A friend on 1.1 says yes, and nothing about what arrived.
  await act(() => useLoans.setState({ loans: [loan({ peerFiles: false })] }));
  expect(screen.getByText('Jonah said yes')).toBeTruthy();
});

test('on the borrower’s phone: yours to read, and whether the lender knows', async () => {
  const mine = {
    role: 'borrower' as const,
    coming: { files: 1, bytes: 94_000 },
  };
  useLoanFiles.setState({
    files: { L1: [{ ...file('Front', 94_000, true), way: 'in' as const }] },
    going: {},
  });
  await show(loan(mine));
  expect(screen.getByText('Dune is yours to read')).toBeTruthy();
  expect(
    screen.getByText("Jonah's phone hears of it when you're near"),
  ).toBeTruthy();
  await act(() =>
    useLoans.setState({
      loans: [loan({ ...mine, coming: { ...mine.coming, all: true } })],
    }),
  );
  expect(screen.getByText("Jonah's phone knows you have it")).toBeTruthy();
  await press('See the book');
  expect(goTo).toHaveBeenCalledWith('Log', 'Book', { id: 'b1' });
});

test('elsewhere a small ring says so, and opens the waiting screen', async () => {
  useLoans.setState({ loans: [loan()] });
  await render(<TransferSign />);
  expect(screen.getByText('Dune to Jonah')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByTestId('transfer-sign')));
  expect(useTransferPage.getState().loanId).toBe('L1');
  expect(screen.queryByTestId('transfer-sign')).toBeNull();
});

test('no ring when they are apart, or nothing is left to go', async () => {
  near();
  useLoans.setState({ loans: [loan()] });
  await render(<TransferSign />);
  expect(screen.queryByTestId('transfer-sign')).toBeNull();
  await act(() => {
    near('off1jonah');
    useLoanFiles.setState({ files: { L1: [file('Front', 5, true)] } });
  });
  expect(screen.queryByTestId('transfer-sign')).toBeNull();
});

test('a circle catching up says with whom, and no amount', async () => {
  useLoans.setState({ loans: [] });
  useCircles.setState({
    circles: [{ id: 'c1', name: 'Sunday readers' }],
  } as never);
  useEvents.setState({
    byCircle: {
      c1: { members: [{ address: 'off1jonah', name: 'Jonah' }] },
    },
  } as never);
  await render(<TransferSign />);
  expect(screen.queryByTestId('transfer-sign')).toBeNull();
  await act(() => useCatchingUp.setState({ circleId: 'c1' }));
  expect(screen.getByText('Sunday readers')).toBeTruthy();
  expect(screen.getByText("Catching up with Jonah's phone")).toBeTruthy();
});

test('an offer: its size before the yes; closing it answers nothing', async () => {
  const accept = jest.fn(async () => {
    useLoans.setState({
      loans: [loan({ role: 'borrower', coming: { files: 1, bytes: 5 } })],
    });
  });
  const decline = jest.fn(async () => {});
  useLoans.setState({ accept, decline });
  const offer = loan({
    role: 'borrower',
    state: 'offered',
    coming: { files: 4, bytes: 285_000 },
  });
  await render(<OfferSheet loan={offer} onClose={jest.fn()} />);
  expect(screen.getByText('285 KB comes with it')).toBeTruthy();
  expect(screen.getByText('About 5 minutes. Stay near Jonah.')).toBeTruthy();
  await act(() => fireEvent.press(screen.getByLabelText('Close')));
  expect(decline).not.toHaveBeenCalled();
  await press('Accept');
  expect(accept).toHaveBeenCalledWith('L1');
  // The waiting screen opens on the borrower's phone too.
  expect(useTransferPage.getState().loanId).toBe('L1');
});
