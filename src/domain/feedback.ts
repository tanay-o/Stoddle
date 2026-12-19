// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Send feedback and the crash report (spec F17): the drafts' words, and what a report may hold. The
 * app sends neither: a draft goes only if the reader sends it, and a report is shown whole first.
 */
import { mailto } from './mailto';

/** What a draft and a report say about the app and the phone. */
export interface AppLines {
  version: string;
  build: string;
  /** Such as "Android 16". */
  system: string;
  /** Such as "Google Pixel 8". */
  phone: string;
}

/** The longest a report gets: some mail apps drop a longer link. */
export const CRASH_LIMIT = 1500;
const MESSAGE_LIMIT = 300;
const REMOVED = '[removed]';

/** "Stoddle 1.0.0 (36)", then the system and the phone. */
const aboutApp = ({ version, build, system, phone }: AppLines) =>
  `Stoddle ${version} (${build})\n${system}, ${phone}`;

export function feedbackEmail(email: string, app: AppLines): string {
  return mailto(
    email,
    'Stoddle feedback',
    `What happened, or what would you like?\n\n\n\n${aboutApp(app)}`,
  );
}

/** A draft holding `report` exactly as the reader was shown it. */
export function crashEmail(email: string, report: string): string {
  return mailto(
    email,
    'Stoddle crash report',
    `What were you doing when it closed?\n\n\n\n${report}`,
  );
}

/** The maker and the model, with the maker only where the model doesn't say it. */
export function phoneName(brand: string, model: string): string {
  if (brand === 'Apple' || model.toLowerCase().startsWith(brand.toLowerCase()))
    return model;
  return `${brand.slice(0, 1).toUpperCase()}${brand.slice(1)} ${model}`;
}

/** Stoddle's page in the Play Store app, and on the web for a phone without it. */
export function playStoreUrls(appId: string): [string, string] {
  return [
    `market://details?id=${appId}`,
    `https://play.google.com/store/apps/details?id=${appId}`,
  ];
}

/**
 * An error's words without anything of the reader's: device addresses, email addresses, file paths
 * and quoted words, which can be a title or a name. Where it can't tell, it takes out more.
 */
export function cleanWords(words: string): string {
  return (
    words
      .replace(/\s+/g, ' ')
      // Quotes first, as a path or an address can sit inside them.
      .replace(/"[^"]*("|$)/g, REMOVED)
      .replace(/“[^”]*(”|$)/g, REMOVED)
      .replace(/«[^»]*(»|$)/g, REMOVED)
      .replace(/`[^`]*(`|$)/g, REMOVED)
      .replace(/‘.*?(’(?!\w)|$)/g, REMOVED)
      // A straight ' is also an apostrophe: it opens only at the start of a word, and closes only
      // at the end of one.
      .replace(/(^|[^\w])'(?=\S)(?:.*?'(?!\w)|.*$)/g, `$1${REMOVED}`)
      // A path runs to its file's ending, as a file's name can have spaces.
      .replace(
        /(^|[^\w/])(?:[a-z][\w+.-]*:\/\/|[a-z]:\\|\/(?=\w))(?:.*\.\w{1,8}\b|\S*)/gi,
        `$1${REMOVED}`,
      )
      .replace(/\S+@\S+/g, REMOVED)
      .replace(/off1\w*/gi, REMOVED)
  );
}

/** "19 December 2026, 18:02". */
function when(at: number, timeZone: string): string {
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(at);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(at);
  return `${day}, ${time}`;
}

/** The name and the message of whatever was thrown. */
function nameAndWords(thrown: unknown): string {
  const { name, message } = (thrown ?? {}) as {
    name?: unknown;
    message?: unknown;
  };
  const said =
    message ?? (typeof thrown === 'object' ? '' : String(thrown ?? ''));
  return `${typeof name === 'string' && name ? name : 'Error'}: ${said}`;
}

/**
 * The whole report, as the reader sees it and as the email holds it. From the stack it keeps only
 * places in the app's own bundle, never function names or folders; each build's source map turns
 * them back into lines of code (`docs/RELEASING.md`).
 */
export function crashText(
  thrown: unknown,
  app: AppLines,
  now: number,
  timeZone: string,
): string {
  let text = `${aboutApp(app)}\n${when(now, timeZone)}\n\n${cleanWords(
    nameAndWords(thrown),
  )
    .slice(0, MESSAGE_LIMIT)
    .trim()}`;
  const stack = String((thrown as { stack?: unknown } | null)?.stack ?? '');
  for (const [place] of stack.matchAll(/[\w.-]+bundle:\d+:\d+/g)) {
    const next = `${text}\n  at ${place}`;
    if (next.length > CRASH_LIMIT) break;
    text = next;
  }
  return text;
}

const DEMO_CRASH_FIRST = "A sample from the demo: Stoddle didn't crash.";

/** A report to look at without a crash. */
export const DEMO_CRASH = `${DEMO_CRASH_FIRST}

TypeError: Cannot read property ${REMOVED} of undefined
  at main.jsbundle:1:482913
  at main.jsbundle:1:481207
  at main.jsbundle:1:97340`;

export const isDemoCrash = (report: string): boolean =>
  report.startsWith(DEMO_CRASH_FIRST);
