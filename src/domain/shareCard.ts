// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The card someone else sees of one of your profiles: in a circle's member doc, or sent to a
 * friend. Fields you switch off are empty. Reading is tolerant: an older phone's doc, or one from
 * a newer app, gives empty parts instead of an error.
 */
import type { BindingName } from './bindings';
import { collection, isObject, unwrap } from './docJson';
import { PROFILE_COLLECTION } from './docs';
import type { SymbolName } from './profile';
import { cleanAbout, parseLook } from './profile';
import type { FavouriteBook, Format, Pace, ReaderProfile } from './profiles';
import { FAVOURITES_MAX, FORMATS, GENRES, PACES } from './profiles';

export interface PastVersion {
  name: string;
  colour: BindingName;
  until: number;
  shown: boolean;
}

export interface ShareCard {
  name: string;
  handle: string;
  symbol: SymbolName | null;
  colour: BindingName | null;
  about: string | null;
  genres: string[];
  formats: Format[];
  pace: Pace | null;
  languages: string[];
  interests: string[];
  favourites: FavouriteBook[];
  pastNames: Array<{ name: string; until: number }>;
}

const TEXT_MAX = 120;
const TAG_MAX = 30;
const TAGS_MAX = 20;

export function shareCard(p: ReaderProfile, versions: PastVersion[]): ShareCard {
  const on = p.shares;
  return {
    name: p.name,
    handle: p.handle,
    // As before 0.10.0: the photo stays here, so others see the symbol (or initials).
    symbol: p.symbol,
    colour: p.colour,
    about: on.about && p.about !== '' ? p.about : null,
    genres: on.genres ? [...p.genres] : [],
    formats: on.formats ? [...p.formats] : [],
    pace: on.pace ? p.pace : null,
    languages: on.languages ? [...p.languages] : [],
    interests: on.interests ? [...p.interests] : [],
    favourites: on.favourites ? p.favourites.slice(0, FAVOURITES_MAX) : [],
    pastNames: on.pastVersions
      ? versions
          .filter(v => v.shown)
          .map(v => ({ name: v.name, until: v.until }))
      : [],
  };
}

/** Text values for the member doc's profile collection. Lists go as JSON text. */
export function cardToFields(card: ShareCard): Record<string, string> {
  return {
    name: card.name,
    handle: card.handle,
    about: card.about ?? '',
    symbol: card.symbol ?? '',
    colour: card.colour ?? '',
    genres: JSON.stringify(card.genres),
    formats: JSON.stringify(card.formats),
    pace: card.pace ?? '',
    languages: JSON.stringify(card.languages),
    interests: JSON.stringify(card.interests),
    favourites: JSON.stringify(card.favourites),
    past: JSON.stringify(card.pastNames),
  };
}

function parseList(value: unknown): unknown[] {
  if (typeof value !== 'string' || value === '') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function cut(text: string, max: number): string {
  return Array.from(text.trim()).slice(0, max).join('');
}

function tags(value: unknown): string[] {
  const out: string[] = [];
  for (const item of parseList(value)) {
    if (typeof item !== 'string') continue;
    const tag = cut(item, TAG_MAX);
    if (tag !== '' && !out.includes(tag)) out.push(tag);
  }
  return out.slice(0, TAGS_MAX);
}

function known<T extends string>(value: unknown, allowed: readonly T[]): T[] {
  return tags(value).filter((tag): tag is T =>
    (allowed as readonly string[]).includes(tag),
  );
}

export function fieldsToCard(fields: Record<string, unknown>): ShareCard {
  const look = parseLook(fields.symbol, fields.colour);
  const about = cleanAbout(fields.about);
  const pace = fields.pace;
  const favourites: FavouriteBook[] = [];
  for (const item of parseList(fields.favourites)) {
    const book = item as { title?: unknown; author?: unknown } | null;
    if (typeof book?.title !== 'string' || typeof book.author !== 'string')
      continue;
    favourites.push({
      title: cut(book.title, TEXT_MAX),
      author: cut(book.author, TEXT_MAX),
    });
  }
  const pastNames: ShareCard['pastNames'] = [];
  for (const item of parseList(fields.past)) {
    const past = item as { name?: unknown; until?: unknown } | null;
    if (typeof past?.name === 'string' && typeof past.until === 'number')
      pastNames.push({ name: cut(past.name, 32), until: past.until });
  }
  return {
    name: typeof fields.name === 'string' ? fields.name : '',
    handle: typeof fields.handle === 'string' ? fields.handle : '',
    symbol: look.symbol,
    colour: look.colour,
    about: about === '' ? null : about,
    genres: known(fields.genres, GENRES),
    formats: known(fields.formats, FORMATS),
    pace: (PACES as readonly unknown[]).includes(pace) ? (pace as Pace) : null,
    languages: tags(fields.languages),
    interests: tags(fields.interests),
    favourites: favourites.slice(0, FAVOURITES_MAX),
    pastNames,
  };
}

/** A member's `p.<address>` doc from `docJson` turned into a ShareCard. */
export function docToCard(doc: unknown): ShareCard {
  const raw = collection(doc, PROFILE_COLLECTION);
  if (!isObject(raw)) return fieldsToCard({});
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) fields[key] = unwrap(value);
  return fieldsToCard(fields);
}

/** What you share with them: genres first, then interests, at most three. */
export function inCommon(mine: ReaderProfile, theirs: ShareCard): string[] {
  const genres = mine.genres.filter(g => theirs.genres.includes(g));
  const interests = mine.interests.filter(i => theirs.interests.includes(i));
  return [...genres, ...interests].slice(0, 3);
}
