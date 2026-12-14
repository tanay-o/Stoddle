// SPDX-License-Identifier: AGPL-3.0-or-later
/** The phone's clock settings, read at the store edge and passed into the pure rules. */

/** The phone's time zone, like `Europe/London`. */
export const deviceTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The phone's language, like `en-GB`. */
export const deviceLocale = (): string =>
  Intl.DateTimeFormat().resolvedOptions().locale;
