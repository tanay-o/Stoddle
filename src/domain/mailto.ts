// SPDX-License-Identifier: AGPL-3.0-or-later
/** A draft for the reader's own mail app. The app sends nothing: the draft goes only if they send it. */
export function mailto(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;
}
