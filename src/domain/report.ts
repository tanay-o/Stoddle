// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Reporting a person (App Review guideline 1.2): they are blocked on this phone, and the reader may
 * email Stoddle about what happened. The app sends nothing itself: the email is a draft in the
 * reader's own mail app, and it names the person only by what this phone calls them, never by
 * their device address.
 */

/** The sheet's question before reporting `name`. `canEmail`: a report address is set. */
export function reportMessage(name: string, canEmail: boolean): string {
  return canEmail
    ? `${name} will be blocked on this phone, and you can email Stoddle about what happened. They won't be told.`
    : `${name} will be blocked on this phone. They won't be told.`;
}

/** A `mailto:` draft to `email` about `name`, with the app's version and build at the foot. */
export function reportMailto(
  email: string,
  name: string,
  version: string,
  build: string,
): string {
  const subject = `Report: ${name}`;
  const body = `What happened (where, when, what was said):\n\n\n\nStoddle ${version} (${build})`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
