// SPDX-License-Identifier: AGPL-3.0-or-later
import { DEFAULT_SHARES } from '../../src/domain/profiles';
import type { ReaderProfile } from '../../src/domain/profiles';
import {
  cardToFields,
  docToCard,
  fieldsToCard,
  inCommon,
  shareCard,
} from '../../src/domain/shareCard';

const profile = (patch: Partial<ReaderProfile> = {}): ReaderProfile => ({
  id: 'p1',
  label: 'Personal',
  name: 'Ana',
  handle: 'ana',
  about: 'Slow reader',
  picture: 'symbol',
  symbol: 'moon',
  colour: 'plum',
  genres: ['Fantasy', 'Poetry'],
  formats: ['print', 'audio'],
  pace: 'monthly',
  languages: ['English'],
  interests: ['Climbing'],
  favourites: [{ title: 'Piranesi', author: 'Susanna Clarke' }],
  shares: { ...DEFAULT_SHARES },
  createdAt: 1,
  ...patch,
});

test('hidden fields are empty on the card', () => {
  const card = shareCard(
    profile({ shares: { ...DEFAULT_SHARES, genres: false, about: false } }),
    [],
  );
  expect(card.genres).toEqual([]);
  expect(card.about).toBeNull();
  expect(card.formats).toEqual(['print', 'audio']);
  expect(card.name).toBe('Ana');
  expect(card.handle).toBe('ana');
});

test('the symbol goes out even with a photo, which never leaves the phone', () => {
  expect(shareCard(profile({ picture: 'photo' }), []).symbol).toBe('moon');
  expect(shareCard(profile({ symbol: null }), []).symbol).toBeNull();
});

test('past names show only when shared, and only the ones marked shown', () => {
  const versions = [
    { name: 'Annie', colour: 'moss' as const, until: 10, shown: false },
    { name: 'A.', colour: 'ochre' as const, until: 20, shown: true },
  ];
  expect(shareCard(profile(), versions).pastNames).toEqual([]);
  const shared = shareCard(
    profile({ shares: { ...DEFAULT_SHARES, pastVersions: true } }),
    versions,
  );
  expect(shared.pastNames).toEqual([{ name: 'A.', until: 20 }]);
});

test('round trip through member doc fields', () => {
  const card = shareCard(
    profile({ shares: { ...DEFAULT_SHARES, pastVersions: true } }),
    [{ name: 'A.', colour: 'ochre', until: 20, shown: true }],
  );
  expect(fieldsToCard(cardToFields(card))).toEqual(card);
});

test('garbage fields read as empty, without throwing', () => {
  const card = fieldsToCard({
    name: 'A',
    genres: 'not json',
    symbol: 'dragon',
    formats: '["print","floppy"]',
    pace: 'weekly',
    favourites: JSON.stringify([
      { title: 'x'.repeat(200), author: 'Y' },
      { title: 2 },
      { title: 'B', author: 'C' },
      { title: 'D', author: 'E' },
      { title: 'F', author: 'G' },
    ]),
  });
  expect(card.genres).toEqual([]);
  expect(card.symbol).toBeNull();
  expect(card.formats).toEqual(['print']);
  expect(card.pace).toBeNull();
  expect(card.favourites).toHaveLength(3);
  expect(card.favourites[0].title).toHaveLength(120);
});

test('fields from an older phone leave the new parts empty', () => {
  const card = fieldsToCard({ name: 'Old', about: 'hi', symbol: 'moon', colour: 'plum' });
  expect(card).toEqual({
    name: 'Old',
    handle: '',
    symbol: 'moon',
    colour: 'plum',
    about: 'hi',
    genres: [],
    formats: [],
    pace: null,
    languages: [],
    interests: [],
    favourites: [],
    pastNames: [],
  });
});

test('inCommon lists shared genres then interests, at most three', () => {
  const theirs = fieldsToCard({
    name: 'B',
    genres: '["Fantasy","Horror"]',
    interests: '["Climbing","Gym"]',
  });
  expect(inCommon(profile(), theirs)).toEqual(['Fantasy', 'Climbing']);
  const many = fieldsToCard({
    name: 'B',
    genres: '["Fantasy","Poetry"]',
    interests: '["Climbing"]',
  });
  expect(inCommon(profile({ genres: ['Fantasy', 'Poetry'] }), many)).toHaveLength(3);
});

test('docToCard reads typed or plain profile collections from docJson', () => {
  const card = shareCard(profile(), []);
  const fields = cardToFields(card);
  const typedDoc = {
    collections: {
      profile: Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [k, { kind: 'text', value: v }]),
      ),
    },
  };
  const flatDoc = { profile: fields };
  expect(docToCard(typedDoc)).toEqual(card);
  expect(docToCard(flatDoc)).toEqual(card);
});
