// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where a library can come from (1.1), each with how to get its file, how to bring it in, what
 * comes across and what stays behind. Shown by Import a library's (i). Keep what comes across in
 * step with `mapGoodreads` and `mapStoryGraph` in `src/domain/importCsv.ts`.
 *
 * The steps on other services' pages were checked on 2026-12-20 (`docs/DEVIATIONS.md` says how).
 * Check them again before each release: those pages change without notice.
 *
 * Words between asterisks are set in bold.
 */

/** One numbered step, with a quieter line under it. */
export interface ImportStep {
  text: string;
  note?: string;
}

export interface ImportSourceGuide {
  id: string;
  name: string;
  subtitle?: string;
  /** How the (i) is read out. */
  label: string;
  /** The page that gives the file, opened in the browser. */
  page?: { title: string; url: string };
  get: ImportStep[];
  bring: ImportStep[];
  across: string[];
  stays?: { title: string; text: string };
}

const CHECK: ImportStep = {
  text: 'Check how many books go to each shelf, then tap *Import*.',
};
const COVERS: ImportStep = {
  text: 'Stoddle then gets covers and page counts online, if you allow it.',
  note: 'Once the covers on your shelf are in, you can open the app while the rest download.',
};
const BRING: ImportStep[] = [
  {
    text: 'Come back here and tap *Choose files*. Pick the file, usually in Downloads.',
  },
  CHECK,
  COVERS,
];

export const IMPORT_SOURCES: ImportSourceGuide[] = [
  {
    id: 'goodreads',
    name: 'Goodreads',
    label: 'How to import from Goodreads',
    page: {
      title: 'Open Goodreads export page',
      url: 'https://www.goodreads.com/review/import',
    },
    get: [
      {
        text: 'Tap the button above and sign in.',
        note: 'It opens in your browser. The Goodreads app has no export.',
      },
      {
        text: 'Tap *Export Library*.',
        note: 'Not there? Ask your browser for the desktop website, or use a computer: My Books, then Import and export.',
      },
      {
        text: 'Wait for the link *Your export from…*, then tap it to download the file.',
        note: "It can take a few minutes. Refresh the page if it doesn't show.",
      },
    ],
    bring: BRING,
    across: [
      'Title, author, ISBN and page count, your rating and review, the date you added it and the date you last finished it.',
      "Read goes to Finished, Currently Reading to Reading now, Want to Read to Want to read, and a shelf named DNF to Didn't finish.",
    ],
    stays: {
      title: 'What stays on Goodreads',
      text: 'Your other shelves, earlier reads and private notes. The data download in account settings has no authors or ISBNs, so use the export page.',
    },
  },
  {
    id: 'storygraph',
    name: 'StoryGraph',
    label: 'How to import from StoryGraph',
    page: {
      title: 'Open StoryGraph export page',
      url: 'https://app.thestorygraph.com/user-export',
    },
    get: [
      {
        text: 'Tap the button above and sign in.',
        note: 'Or on the website: Manage Account, Manage Your Data, then Export StoryGraph Library.',
      },
      { text: 'Tap *Generate export*.' },
      {
        text: 'Wait a few minutes, refresh the page, then download the file.',
        note: 'No link yet? Check your email too.',
      },
    ],
    bring: BRING,
    across: [
      'Title, authors and ISBN, your star rating (to the nearest half star) and review, the date you added it, and every read with its start and finish dates.',
      "Read goes to Finished, Currently Reading to Reading now, To Read to Want to read, and Did Not Finish to Didn't finish.",
    ],
    stays: {
      title: 'What stays on StoryGraph',
      text: 'Moods, tags, formats and owned copies. The file has no page counts, so the last step looks them up on Open Library.',
    },
  },
  // Fable and Apple Books: left out on purpose (user's decision 2026-12-20). Neither has an export:
  // none is in Fable's help centre or Apple's Books guide, checked 2026-12-20. Everything behind
  // these two entries works already (Choose files reads a Goodreads-style file from any app, and
  // Paste a list reads typed titles), so once either adds an export, correct its steps and
  // uncomment it.
  //
  // {
  //   id: 'fable',
  //   name: 'Fable',
  //   label: 'How to import from Fable',
  //   get: [
  //     {
  //       text: 'Fable has no export yet. Copy your titles into a list, one per line.',
  //       note: 'A spreadsheet laid out like a Goodreads export works too.',
  //     },
  //   ],
  //   bring: [{ text: 'Tap *Paste a list*, or save the file and tap *Choose files*.' }, CHECK, COVERS],
  //   across: ["Each book's title, and whatever else your list or file holds."],
  // },
  // {
  //   id: 'appleBooks',
  //   name: 'Apple Books',
  //   label: 'How to import from Apple Books',
  //   get: [{ text: 'Apple Books has no export yet. Copy your titles into a list, one per line.' }],
  //   bring: [{ text: 'Tap *Paste a list* and choose a shelf for each book.' }, COVERS],
  //   across: ["Each book's title and author."],
  // },
  {
    id: 'stoddle',
    name: 'Another phone',
    subtitle: 'With a Stoddle export',
    label: 'How to import from another phone',
    get: [
      {
        text: 'On the other phone, open Settings, then Reading, then *Export your data*.',
      },
      { text: 'Choose *Stoddle*, tap *Export* and save the file.' },
      {
        text: 'Send it to this phone.',
        note: 'With AirDrop, or any app you share files with.',
      },
    ],
    bring: [
      { text: 'Here, tap *Choose files* and pick it, on its own.' },
      { text: 'Check what it adds, then tap *Restore*.' },
    ],
    across: [
      'Your books, sessions, quotes, words, lists and profiles. Nothing on this phone is overwritten or deleted.',
    ],
    stays: {
      title: 'What stays on the other phone',
      text: 'Circles, chats, messages and friends.',
    },
  },
  {
    id: 'file',
    name: 'Any other file',
    subtitle: 'A spreadsheet, JSON or a plain list',
    label: 'How to import from any other file',
    get: [
      {
        text: 'Save the file to this phone.',
        note: 'A CSV or Excel spreadsheet, a JSON file, or a text file with one title or ISBN per line. Save a Numbers file or a PDF as CSV first.',
      },
    ],
    bring: [
      {
        text: 'Tap *Choose files* and pick it. You can pick several at once.',
      },
      CHECK,
      COVERS,
    ],
    across: [
      "Each book's title, author, ISBN, shelf, dates, rating, review and pages, when the file has them.",
    ],
  },
];
