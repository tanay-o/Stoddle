// SPDX-License-Identifier: AGPL-3.0-or-later
/** Settings search: every setting, the page it is on, and other words people look for it by. */

/** The Me stack's pages a search result can open. */
export type SettingsRoute =
  | 'ProfileSettings'
  | 'Picture'
  | 'Name'
  | 'About'
  | 'Profiles'
  | 'Share'
  | 'Bloom'
  | 'NotificationSettings'
  | 'Appearance'
  | 'Dial'
  | 'Covers'
  | 'Feedback'
  | 'General'
  | 'AboutApp'
  | 'Storage'
  | 'SendFeedback'
  | 'OpeningTab'
  | 'Reset'
  | 'ReadingSettings'
  | 'Import'
  | 'Export'
  | 'Privacy'
  | 'Blocked'
  | 'Permissions'
  | 'Help'
  | 'DemoGuide';

export interface SettingsEntry {
  title: string;
  /** The page it is found on, shown under the title. */
  page: string;
  route: SettingsRoute;
  words: string;
}

const entry = (
  title: string,
  page: string,
  route: SettingsRoute,
  words = '',
): SettingsEntry => ({ title, page, route, words });

const NOTIFY = 'Notifications';
const FEEDBACK = 'Haptics & celebrations';
const PRIVACY = 'Privacy & security';

export const SETTINGS_INDEX: readonly SettingsEntry[] = [
  entry('Profile', 'Settings', 'ProfileSettings', 'me account my code qr'),
  entry('Picture', 'Profile', 'Picture', 'emoji avatar colour initials'),
  entry('Name', 'Profile', 'Name', 'rename'),
  entry('About', 'Profile', 'About', 'bio line'),
  entry('My code', 'Profile', 'ProfileSettings', 'qr address'),
  entry('Profiles', 'Profile', 'Profiles', 'accounts handle'),
  entry('What others see', 'Profile', 'Share', 'card sharing'),
  entry('Bloom', 'Profile', 'Bloom', 'points flowers'),
  entry(NOTIFY, 'Settings', 'NotificationSettings', 'alerts'),
  entry('Messages', NOTIFY, 'NotificationSettings', 'alerts'),
  entry('Circle chats', NOTIFY, 'NotificationSettings', 'alerts'),
  entry('Meetups', NOTIFY, 'NotificationSettings', 'alerts events'),
  entry(
    'Friend requests and invites',
    NOTIFY,
    'NotificationSettings',
    'alerts join',
  ),
  entry(
    'Show previews',
    NOTIFY,
    'NotificationSettings',
    'alerts lock screen message text privacy',
  ),
  entry('Reading reminder', NOTIFY, 'NotificationSettings', 'alerts daily'),
  entry('Reminder time', NOTIFY, 'NotificationSettings', 'alerts reading'),
  entry(
    'Listen for messages in the background',
    NOTIFY,
    'NotificationSettings',
    'alerts battery closed',
  ),
  entry(
    'Theme',
    'Appearance',
    'Appearance',
    'old book sky mauve sage lavender colour color background',
  ),
  entry(
    'Light or dark',
    'Appearance',
    'Appearance',
    'theme dark mode system night',
  ),
  entry('Accent', 'Appearance', 'Appearance', 'colour color theme'),
  entry('Intro animations', 'Appearance', 'Appearance', 'motion launch'),
  entry('Dial', 'Appearance', 'Dial', 'gems tabs navigation order'),
  entry('Haptics', FEEDBACK, 'Feedback', 'vibrate vibration touch'),
  entry('Celebrations', FEEDBACK, 'Feedback', 'confetti'),
  entry(
    'About Stoddle',
    'General',
    'AboutApp',
    'version build licence license credits',
  ),
  entry('Storage', 'General', 'Storage', 'space size data'),
  entry(
    'Send feedback',
    'General',
    'SendFeedback',
    'bug problem crash contact email github google play review idea support',
  ),
  entry('Opening tab', 'General', 'OpeningTab', 'start launch home screen'),
  entry('Reset settings', 'Reset', 'Reset', 'defaults restore'),
  entry('Reset this phone', 'Reset', 'Reset', 'erase delete all wipe'),
  entry(
    'Reading goals',
    'Reading',
    'ReadingSettings',
    'yearly goal books new authors this year days week minutes target challenge',
  ),
  entry(
    'Import your books',
    'Reading',
    'Import',
    'library goodreads storygraph restore csv',
  ),
  entry(
    'Export your data',
    'Reading',
    'Export',
    'backup save goodreads storygraph csv',
  ),
  entry(
    'Covers',
    'Reading',
    'Covers',
    'find missing covers bring back removed binding open library',
  ),
  entry('Internet lookups', PRIVACY, 'Privacy', 'open library covers online'),
  entry('Visible nearby', PRIVACY, 'Privacy', 'show my name discover let people find me hide hidden stranger'),
  entry('Remember people nearby', PRIVACY, 'Privacy', 'history'),
  entry('Blocked people', PRIVACY, 'Blocked', 'block unblock'),
  entry(
    'Permissions & sync',
    'Settings',
    'Permissions',
    'permissions bluetooth camera allow access sync nearby restart',
  ),
  entry(
    'Bluetooth',
    'Permissions & sync',
    'Permissions',
    'turn on access sync',
  ),
  entry('Restart sync', 'Permissions & sync', 'Permissions', 'nearby mesh'),
  entry(
    'Camera permission',
    'Permissions & sync',
    'Permissions',
    'access allow scan photo',
  ),
  entry(
    'Connection',
    'Permissions & sync',
    'Permissions',
    'internet online offline wifi mobile data',
  ),
  entry(
    'Notification permission',
    'Permissions & sync',
    'Permissions',
    'access allow notifications',
  ),
  entry('Help', 'Settings', 'Help', 'how to tutorial walkthrough tips guide'),
  entry(
    'What the demo shows',
    'Settings',
    'DemoGuide',
    'sample example made-up try test',
  ),
  entry(
    'Show me around',
    'Help',
    'Help',
    'start walkthrough tutorial tour replay basics',
  ),
  entry('Show tips', 'Help', 'Help', 'tips tutorial walkthroughs hints'),
];

/** Entries where every word typed appears; those whose name starts with it come first. */
export function searchSettings(query: string): SettingsEntry[] {
  const text = query.trim().toLowerCase();
  if (text === '') return [];
  const typed = text.split(/\s+/);
  const matches = SETTINGS_INDEX.filter(e => {
    const haystack = `${e.title} ${e.page === 'Settings' ? '' : e.page} ${
      e.words
    }`.toLowerCase();
    return typed.every(word => haystack.includes(word));
  });
  const rank = (e: SettingsEntry) =>
    e.title.toLowerCase().startsWith(text) ? 0 : 1;
  return [...matches].sort((a, b) => rank(a) - rank(b));
}
