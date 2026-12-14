// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the app may look a book up on Open Library: ask each time (the default), always, or
 * never. Every ask also offers Always Allow.
 */
export const INTERNET_CHOICES = ['ask', 'always', 'never'] as const;

export type InternetChoice = (typeof INTERNET_CHOICES)[number];

/**
 * The app's themes. Old book is the default; each brings its own colours.
 */
export const THEMES = ['oldBook', 'sky', 'mauve', 'sage', 'lavender'] as const;

export type ThemeName = (typeof THEMES)[number];

/** Everything a reader picks in Settings, on Me. Kept on this phone. */
export interface Look {
  theme: ThemeName;
  /** The dial fans out and folds back on each launch, so new readers see it is a menu. */
  dialIntro: boolean;
  haptics: boolean;
  /** Confetti at milestones: a book finished, a circle joined, the yearly goal. */
  celebrations: boolean;
  internet: InternetChoice;
}

export const DEFAULT_LOOK: Look = {
  theme: 'oldBook',
  dialIntro: true,
  haptics: true,
  celebrations: true,
  internet: 'ask',
};

/**
 * Whether a book's cover may be looked up with no question (2026-12-05, user's decision): under
 * Ask Each Time and Always Allow alike. Never still sends nothing.
 */
export function coversAllowed(choice: InternetChoice): boolean {
  return choice !== 'never';
}

/** A saved internet choice, or Ask each time if it is missing or unknown. */
export function parseInternet(saved: string | null): InternetChoice {
  return INTERNET_CHOICES.find(choice => choice === saved) ?? 'ask';
}

/** A saved theme, or Old book if it is missing or unknown. */
export function parseTheme(saved: string | null): ThemeName {
  return THEMES.find(theme => theme === saved) ?? DEFAULT_LOOK.theme;
}

/** A saved switch: '1' is on, '0' is off, anything else is the default. */
export function parseSwitch(saved: string | null, fallback: boolean): boolean {
  if (saved === '1') return true;
  if (saved === '0') return false;
  return fallback;
}
