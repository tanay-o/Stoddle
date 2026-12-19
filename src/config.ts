// SPDX-License-Identifier: AGPL-3.0-or-later
export const APP_ID = 'com.dankat.stoddle';
export const INTERNET_ENABLED = false; // v1 is nearby only
// Relay URL and token arrive with internet support in a later version
export const MAX_CIRCLE_MEMBERS = 50;
/** The public repository: About's Source code row hands it to the browser on a tap (AGPL). */
export const SOURCE_URL = 'https://github.com/tanay-o/Stoddle';
/**
 * Where Report sends the reader's email about someone (App Review guideline 1.2). Null makes Report
 * only block. Never a personal address: this one is forwarded by Cloudflare Email Routing.
 */
export const REPORT_EMAIL: string | null = 'report@getdankat.com';
/** Where Send feedback and a crash report are addressed, apart from reports about people. */
export const FEEDBACK_EMAIL = 'feedback@getdankat.com';
/**
 * Whether what someone writes on Stoddle's Google Play page is public. False during the closed
 * test. Turn it on for the build meant for everyone (docs/RELEASING.md): it can't change later.
 */
export const PLAY_REVIEWS_PUBLIC: boolean = false;
