// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { pickImportText } from '../../src/data/pickCsv';
import type { RestorePlan } from '../../src/domain/exportData';
import { RESTORE_ERRORS } from '../../src/features/log/RestorePreview';
import { RestoreScreen } from '../../src/features/onboarding/RestoreScreen';
import { ThemeScreen } from '../../src/features/onboarding/ThemeScreen';
import { planRestoreFrom, restore } from '../../src/stores/exportData';
import { useOnboardingDraft } from '../../src/stores/onboardingDraft';
import { useProfiles } from '../../src/stores/profiles';

jest.mock('../../src/data/pickCsv', () => ({ pickImportText: jest.fn() }));
jest.mock('../../src/stores/exportData', () => ({
  planRestoreFrom: jest.fn(),
  restore: jest.fn(async () => {}),
}));

const EXPORT = '{"app":"stoddle"}';
const plan = {
  newBooks: [{ id: 'b' }],
  profiles: [{ id: 'p' }],
  mainId: 'p',
  mainChoices: [],
  counts: {
    newBooks: 1,
    alreadyHere: 0,
    sessions: 0,
    reads: 0,
    words: 0,
    quotes: 0,
    lists: 0,
    profiles: 1,
    profilesSkipped: 0,
  },
} as unknown as RestorePlan;

const navigate = jest.fn();
const replace = jest.fn();
const goBack = jest.fn();
const navigation = { navigate, replace, goBack } as never;
const picked = pickImportText as jest.Mock;

jest.mock('../../src/domain/exportData', () => ({
  ...jest.requireActual('../../src/domain/exportData'),
  looksLikeAppExport: (text: string) => text.includes('stoddle'),
}));

beforeEach(() => {
  jest.clearAllMocks();
  useOnboardingDraft.getState().reset();
});

async function press(text: string) {
  await act(async () => {
    fireEvent.press(screen.getByText(text));
  });
}

test('restores an export, keeps its main profile name, then goes to the theme step', async () => {
  picked.mockResolvedValue(EXPORT);
  (planRestoreFrom as jest.Mock).mockResolvedValue({ ok: true, plan });
  useProfiles.setState({ active: () => ({ name: 'Ada' }) } as never);
  await render(<RestoreScreen navigation={navigation} route={{} as never} />);
  await press('Choose a file');
  await press('Restore');
  expect(restore).toHaveBeenCalledWith(plan);
  expect(useOnboardingDraft.getState().draft.name).toBe('Ada');
  expect(navigate).toHaveBeenCalledWith('Theme', { restored: true });
});

test('a file that is not a Stoddle export says so and stays', async () => {
  picked.mockResolvedValue('Title,Author');
  await render(<RestoreScreen navigation={navigation} route={{} as never} />);
  await press('Choose a file');
  expect(screen.getByText(RESTORE_ERRORS.NOT_STODDLE)).toBeTruthy();
  expect(navigate).not.toHaveBeenCalled();
});

test('start fresh goes to the profile builder', async () => {
  await render(<RestoreScreen navigation={navigation} route={{} as never} />);
  await press('Start fresh instead');
  expect(replace).toHaveBeenCalledWith('Name');
});

test('the theme step goes on to genres, or to the internet question after a restore', async () => {
  await render(<ThemeScreen navigation={navigation} route={{ params: {} } as never} />);
  await press('Continue');
  expect(navigate).toHaveBeenLastCalledWith('Genres');
  await render(
    <ThemeScreen navigation={navigation} route={{ params: { restored: true } } as never} />,
  );
  await press('Continue');
  expect(navigate).toHaveBeenLastCalledWith('Internet');
});

test('Back returns to Welcome, and waits while a file is read', async () => {
  let done: (plan: object) => void = () => {};
  picked.mockResolvedValue(EXPORT);
  (planRestoreFrom as jest.Mock).mockReturnValue(
    new Promise(resolve => {
      done = resolve;
    }),
  );
  await render(<RestoreScreen navigation={navigation} route={{} as never} />);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  });
  expect(goBack).toHaveBeenCalledTimes(1);
  await press('Choose a file');
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  await act(async () => done({ ok: true, plan }));
  expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
});
