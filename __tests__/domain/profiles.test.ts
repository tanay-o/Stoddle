// SPDX-License-Identifier: AGPL-3.0-or-later
import { BINDING_NAMES } from '../../src/domain/bindings';
import {
  DEFAULT_SHARES,
  GENRES,
  INTERESTS,
  LANGUAGES,
  MAIN_LANGUAGES,
  MORE_LANGUAGES,
  languageForLocale,
  MAX_PROFILES,
  canAddProfile,
  emptyDraft,
  profileFromDraft,
  cleanHandle,
  freeColour,
  handleProblem,
  profileSuggestions,
  suggestHandle,
  suggestLooks,
  freeLabel,
  MIN_GENRES,
  toggleGenre,
} from '../../src/domain/profiles';

test('lists have the planned sizes', () => {
  expect(GENRES).toHaveLength(20);
  expect(INTERESTS).toHaveLength(18);
  expect(MAX_PROFILES).toBe(5);
});

test('English and 13 Indian languages show first, the other 15 after them', () => {
  expect(MAIN_LANGUAGES).toEqual([
    'English',
    'हिन्दी',
    'বাংলা',
    'मराठी',
    'தமிழ்',
    'తెలుగు',
    'മലയാളം',
    'ગુજરાતી',
    'ಕನ್ನಡ',
    'اردو',
    'ਪੰਜਾਬੀ',
    'ଓଡ଼ିଆ',
    'অসমীয়া',
    'मैथिली',
  ]);
  expect(MORE_LANGUAGES).toEqual([
    'संस्कृतम्',
    'नेपाली',
    'कोंकणी',
    'डोगरी',
    'बर’',
    'Español',
    'Français',
    'Deutsch',
    'Italiano',
    'Português',
    'Nederlands',
    '中文',
    '日本語',
    '한국어',
    'العربية',
  ]);
  expect(LANGUAGES).toEqual([...MAIN_LANGUAGES, ...MORE_LANGUAGES]);
  expect(new Set(LANGUAGES).size).toBe(29);
});

test('languageForLocale reads two and three letter codes', () => {
  expect(languageForLocale('ta-IN')).toBe('தமிழ்');
  expect(languageForLocale('kok-IN')).toBe('कोंकणी');
  expect(languageForLocale('brx_IN')).toBe('बर’');
  expect(languageForLocale('mai')).toBe('मैथिली');
  expect(languageForLocale('EN-GB')).toBe('English');
  expect(languageForLocale('fi-FI')).toBeNull();
  // Not Santali: only whole codes count.
  expect(languageForLocale('sat-IN')).toBeNull();
});

test('cleanHandle lowercases, turns spaces to _ and drops the rest', () => {
  expect(cleanHandle('Ana María!')).toBe('ana_mara');
  expect(cleanHandle('A'.repeat(30))).toHaveLength(20);
});

test('suggestHandle pads, numbers and falls back', () => {
  expect(suggestHandle('Jo', [])).toBe('jo_');
  expect(suggestHandle('Ana', ['ana'])).toBe('ana_2');
  expect(suggestHandle('Ana', ['ana', 'ana_2'])).toBe('ana_3');
  expect(suggestHandle('!!', [])).toBe('reader');
});

test('handleProblem', () => {
  expect(handleProblem('ab', [])).toBe(
    'A handle has 3 to 20 letters, numbers or _.',
  );
  expect(handleProblem('Ana', [])).toBe(
    'A handle has 3 to 20 letters, numbers or _.',
  );
  expect(handleProblem('ana', ['ana'])).toBe(
    'Another of your profiles has this handle.',
  );
  expect(handleProblem('ana_lee', ['ana'])).toBeNull();
});

test('freeColour skips used', () => {
  const used = BINDING_NAMES.slice(0, 7);
  expect(freeColour([...used], 'x')).toBe(BINDING_NAMES[7]);
  expect(freeColour([...BINDING_NAMES], 'x')).toBeNull();
  expect(freeColour([], 'x')).not.toBeNull();
});

test('canAddProfile stops at five', () => {
  expect(canAddProfile(4)).toBe(true);
  expect(canAddProfile(5)).toBe(false);
});

test('suggestLooks gives initials first, a symbol from interests, and three colours', () => {
  const looks = suggestLooks('Ana', ['Climbing'], 0);
  expect(looks).toHaveLength(3);
  expect(looks[0].symbol).toBeNull();
  expect(looks.some(l => l.symbol === 'rocket')).toBe(true);
  expect(new Set(looks.map(l => l.colour)).size).toBe(3);
  expect(suggestLooks('Ana', ['Climbing'], 0)).toEqual(looks);
  expect(suggestLooks('Ana', ['Climbing'], 1)).not.toEqual(looks);
});

test('profileSuggestions skips existing labels, at most two', () => {
  expect(
    profileSuggestions(['Climbing', 'Gym', 'Music'], ['Personal', 'Gym']),
  ).toEqual(['Climbing', 'Music']);
});

test('past versions are hidden by default', () => {
  expect(DEFAULT_SHARES.pastVersions).toBe(false);
  expect(DEFAULT_SHARES.genres).toBe(true);
});

test('profileFromDraft makes Personal and cleans the handle', () => {
  const draft = {
    ...emptyDraft(' Ana '),
    handle: 'Ana!!',
    favourites: [1, 2, 3, 4].map(n => ({ title: `${n}`, author: 'A' })),
  };
  const p = profileFromDraft(draft, 'id1', 7);
  expect(p).toMatchObject({
    id: 'id1',
    label: 'Personal',
    name: 'Ana',
    handle: 'ana',
    createdAt: 7,
  });
  expect(p.favourites).toHaveLength(3);
  expect('photo' in p).toBe(false);
});

test('freeLabel keeps a free name and numbers a taken one, ignoring case', () => {
  expect(freeLabel('Personal', ['Work'])).toBe('Personal');
  expect(freeLabel('Personal', ['personal'])).toBe('Personal 2');
  expect(freeLabel('Personal', ['Personal', 'PERSONAL 2'])).toBe('Personal 3');
  // A long name makes room for its number within 20 characters.
  expect(freeLabel('Wednesday book crowd', ['Wednesday book crowd'])).toBe(
    'Wednesday book cro 2',
  );
});

test('a profile keeps at least two genres (2026-12-16)', () => {
  expect(MIN_GENRES).toBe(2);
  expect(toggleGenre([], 'Fantasy')).toEqual(['Fantasy']);
  expect(toggleGenre(['Fantasy', 'Horror', 'Poetry'], 'Fantasy')).toEqual([
    'Horror',
    'Poetry',
  ]);
  expect(toggleGenre(['Fantasy', 'Horror'], 'Fantasy')).toEqual([
    'Fantasy',
    'Horror',
  ]);
  expect(toggleGenre(['Fantasy'], 'Fantasy')).toEqual(['Fantasy']);
});
