// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reader profiles (0.10.0): up to five faces of one reader, such as Personal, Work or Climbing.
 * They all share this phone's one address and one library; a profile only decides what a circle
 * or a friend sees. The @handle follows Offline ID's username rules, so it can be claimed later.
 */
import type { BindingName } from './bindings';
import { BINDING_NAMES, bindingForSeed } from './bindings';
import type { PictureKind, ProfileSymbol, SymbolName } from './profile';
import { SYMBOLS } from './profile';

export const MAX_PROFILES = 5;
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const FAVOURITES_MAX = 3;
export const FIRST_PROFILE_LABEL = 'Personal';
export const LABEL_MAX = 20;

export const GENRES = [
  'Literary',
  'Fantasy',
  'Sci-fi',
  'Mystery',
  'Thriller',
  'Romance',
  'Historical',
  'Horror',
  'Classics',
  'Poetry',
  'Graphic novels',
  'Young adult',
  'Biography',
  'Memoir',
  'History',
  'Science',
  'Philosophy',
  'Self-help',
  'Business',
  'Travel',
] as const;

/**
 * The fewest genres a profile picks (user's decision 2026-12-16): its genres choose the Stoddle
 * picks, and some genres have only a few, so two make a fuller starting library.
 */
export const MIN_GENRES = 2;

/** Toggles a genre, but never takes one away from a profile at `MIN_GENRES` or fewer. */
export function toggleGenre(
  genres: readonly string[],
  genre: string,
): string[] {
  if (!genres.includes(genre)) return [...genres, genre];
  return genres.length <= MIN_GENRES
    ? [...genres]
    : genres.filter(g => g !== genre);
}

export const FORMATS = ['print', 'ebook', 'audio'] as const;
export const PACES = ['few', 'monthly', 'many'] as const;
export type Format = (typeof FORMATS)[number];
export type Pace = (typeof PACES)[number];

export const FORMAT_LABELS: Record<Format, string> = {
  print: 'Print',
  ebook: 'E-book',
  audio: 'Audio',
};
export const PACE_LABELS: Record<Pace, string> = {
  few: 'A few a year',
  monthly: 'About one a month',
  many: 'Several a month',
};

export const INTERESTS = [
  'Climbing',
  'Gym',
  'Running',
  'Cycling',
  'Yoga',
  'Hiking',
  'Music',
  'Film',
  'Art',
  'Photography',
  'Cooking',
  'Coffee',
  'Travel',
  'Gaming',
  'Tech',
  'Gardening',
  'Writing',
  'Languages',
] as const;

/**
 * Each language in its own words. These show first: English, then the most spoken and most
 * published Indian languages.
 */
export const MAIN_LANGUAGES = [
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
] as const;

/** These wait behind the arrow. */
export const MORE_LANGUAGES = [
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
] as const;

export const LANGUAGES = [...MAIN_LANGUAGES, ...MORE_LANGUAGES] as const;

type Language = (typeof LANGUAGES)[number];

const LANGUAGE_CODES: Record<string, Language> = {
  en: 'English',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  mr: 'मराठी',
  ta: 'தமிழ்',
  te: 'తెలుగు',
  ml: 'മലയാളം',
  gu: 'ગુજરાતી',
  kn: 'ಕನ್ನಡ',
  ur: 'اردو',
  pa: 'ਪੰਜਾਬੀ',
  or: 'ଓଡ଼ିଆ',
  as: 'অসমীয়া',
  mai: 'मैथिली',
  sa: 'संस्कृतम्',
  ne: 'नेपाली',
  kok: 'कोंकणी',
  doi: 'डोगरी',
  brx: 'बर’',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português',
  nl: 'Nederlands',
  zh: '中文',
  ja: '日本語',
  ko: '한국어',
  ar: 'العربية',
};

/** The listed language of a device locale like `ta-IN`, or null. */
export function languageForLocale(locale: string): string | null {
  const code = locale.split(/[-_]/)[0].toLowerCase();
  return LANGUAGE_CODES[code] ?? null;
}

export type ShareField =
  | 'about'
  | 'genres'
  | 'formats'
  | 'pace'
  | 'languages'
  | 'interests'
  | 'favourites'
  | 'pastVersions';

export const SHARE_FIELDS: readonly ShareField[] = [
  'about',
  'genres',
  'formats',
  'pace',
  'languages',
  'interests',
  'favourites',
  'pastVersions',
];

export const SHARE_LABELS: Record<ShareField, string> = {
  about: 'About',
  genres: 'What you read',
  formats: 'Formats',
  pace: 'Pace',
  languages: 'Languages',
  interests: 'Interests',
  favourites: 'Favourites',
  pastVersions: 'Past names',
};

export const DEFAULT_SHARES: Record<ShareField, boolean> = {
  about: true,
  genres: true,
  formats: true,
  pace: true,
  languages: true,
  interests: true,
  favourites: true,
  pastVersions: false,
};

export interface FavouriteBook {
  title: string;
  author: string;
}

export interface ReaderProfile {
  id: string;
  /** Private: only you see it. */
  label: string;
  name: string;
  handle: string;
  about: string;
  picture: PictureKind;
  symbol: ProfileSymbol | null;
  colour: BindingName;
  genres: string[];
  formats: Format[];
  pace: Pace | null;
  languages: string[];
  interests: string[];
  favourites: FavouriteBook[];
  shares: Record<ShareField, boolean>;
  createdAt: number;
}

/** Lowercase letters, digits and _, at most 20; spaces become _, everything else is dropped. */
export function cleanHandle(input: string): string {
  return input
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, HANDLE_MAX);
}

const HANDLE_RULE = /^[a-z0-9_]{3,20}$/;

export function handleProblem(handle: string, taken: string[]): string | null {
  if (!HANDLE_RULE.test(handle))
    return 'A handle has 3 to 20 letters, numbers or _.';
  if (taken.includes(handle))
    return 'Another of your profiles has this handle.';
  return null;
}

/** A free handle made from a name: padded to three with _, numbered _2, _3… when taken. */
export function suggestHandle(name: string, taken: string[]): string {
  let base = cleanHandle(name).replace(/^_+|_+$/g, '');
  if (base === '') base = 'reader';
  while (base.length < HANDLE_MIN) base += '_';
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `_${n}`;
    const candidate = base.slice(0, HANDLE_MAX - suffix.length) + suffix;
    if (!taken.includes(candidate)) return candidate;
  }
}

/** The name's own colour when free, else the first free one; null when all eight are used. */
export function freeColour(
  used: BindingName[],
  seed: string,
): BindingName | null {
  const own = bindingForSeed(seed);
  if (!used.includes(own)) return own;
  return BINDING_NAMES.find(colour => !used.includes(colour)) ?? null;
}

/** The name when no other profile has it, in any case; else it with the first free number. */
export function freeLabel(label: string, taken: string[]): string {
  const used = new Set(taken.map(other => other.toLowerCase()));
  if (!used.has(label.toLowerCase())) return label;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate =
      label.slice(0, LABEL_MAX - suffix.length).trimEnd() + suffix;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}

export function canAddProfile(count: number): boolean {
  return count < MAX_PROFILES;
}

const INTEREST_SYMBOLS: Partial<Record<string, SymbolName>> = {
  Climbing: 'rocket',
  Hiking: 'wave',
  Running: 'flame',
  Gym: 'flame',
  Music: 'headphones',
  Coffee: 'tea',
  Cooking: 'tea',
  Gardening: 'blossom',
  Writing: 'owl',
  Yoga: 'moon',
  Travel: 'rocket',
  Gaming: 'cat',
};

export interface LookSuggestion {
  symbol: SymbolName | null;
  colour: BindingName;
}

/** Three looks: initials first, then symbols from your interests, then others; a new seed shuffles. */
export function suggestLooks(
  name: string,
  interests: string[],
  seed: number,
): LookSuggestion[] {
  const start = BINDING_NAMES.indexOf(bindingForSeed(name || 'reader')) + seed;
  const colour = (i: number) => BINDING_NAMES[(((start + i * 3) % 8) + 8) % 8];
  const fromInterests = interests
    .map(interest => INTEREST_SYMBOLS[interest])
    .filter((s): s is SymbolName => s !== undefined);
  const rotated = SYMBOLS.map(
    (_, i) =>
      SYMBOLS[
        (((i + seed * 2) % SYMBOLS.length) + SYMBOLS.length) % SYMBOLS.length
      ],
  );
  const symbols = [...new Set([...fromInterests, ...rotated])];
  return [
    { symbol: null, colour: colour(0) },
    { symbol: symbols[0], colour: colour(1) },
    { symbol: symbols[1], colour: colour(2) },
  ];
}

/** Interests that would make a good extra profile, not already a label; at most two. */
export function profileSuggestions(
  interests: string[],
  labels: string[],
): string[] {
  const lower = labels.map(label => label.toLowerCase());
  return interests
    .filter(interest => !lower.includes(interest.toLowerCase()))
    .slice(0, 2);
}

/** What onboarding gathers before the first profile exists. */
export type OnboardingDraft = Omit<
  ReaderProfile,
  'id' | 'label' | 'about' | 'createdAt'
> & { about: string };

export function emptyDraft(name: string): OnboardingDraft {
  return {
    name,
    handle: suggestHandle(name, []),
    about: '',
    picture: 'initials',
    symbol: null,
    colour: bindingForSeed(name || 'reader'),
    genres: [],
    formats: [],
    pace: null,
    languages: [],
    interests: [],
    favourites: [],
    shares: { ...DEFAULT_SHARES },
  };
}

/** Setup filled in with a profile the reader has: everything on it, also what setup doesn't ask. */
export function draftFromProfile(profile: ReaderProfile): OnboardingDraft {
  const draft: OnboardingDraft & Partial<ReaderProfile> = {
    ...profile,
    shares: { ...profile.shares },
  };
  delete draft.id;
  delete draft.label;
  delete draft.createdAt;
  return draft;
}

/** The first profile, Personal, from what onboarding gathered. */
export function profileFromDraft(
  draft: OnboardingDraft,
  id: string,
  now: number,
): ReaderProfile {
  return {
    about: draft.about,
    picture: draft.picture,
    symbol: draft.symbol,
    colour: draft.colour,
    genres: draft.genres,
    formats: draft.formats,
    pace: draft.pace,
    languages: draft.languages,
    interests: draft.interests,
    shares: draft.shares,
    name: draft.name.trim(),
    handle: cleanHandle(draft.handle) || suggestHandle(draft.name, []),
    id,
    label: FIRST_PROFILE_LABEL,
    favourites: draft.favourites.slice(0, FAVOURITES_MAX),
    createdAt: now,
  };
}
