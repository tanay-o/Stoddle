# src/features/log

The personal library (the Shelf tab; its route is still `Log`).

- **Log** (`LogScreen.tsx`): the Reading now shelf (`BookShelf.tsx`, under its `ShelfHeading.tsx`; no launch intro since 0.11.1: the covers are simply there once loaded), the
  lower piles and View more. `LogoEgg.tsx` is the logo and its three-tap Easter egg. `FinishSheet.tsx`, `StopSheet.tsx`, `FinishCard.tsx`.
- **Log reading** (`LogPage.tsx`, 0.13.0): opens in place over any screen through `openLog.ts`'s
  `openLogFor` (the one way in: Log's swipe and history, the dial's ⏸, the book view, Home, Circle, Chat);
  `MainTabs` mounts it once, in the tab bar slot under the dial. Full screen since 0.14.0: the
  cover settles on the left; `LogForm.tsx` has the bar (Back, which keeps the session waiting, and Discard while it holds something; the cover, title and author grow into it on
  scroll), the book, pace, edition and "From page N · Change" beside the cover, the Words, Quotes and
  Notes tabs, and at the bottom `LogDisc.tsx` (1.0.0): a slim disc that grows out of the nav dial
  with a page ring and a minutes ring (`domain/disc.ts`: follow, then shuttle while held out), the
  ▶/⏸ hub that starts the timer, and Look up, Quote, Note and Done on its rim (its band, ring and roll are in `DiscRing.tsx`, shared with Scan a page); `WordsSection.tsx` lists the words,
  `SavedLines.tsx` quotes and notes, and `useCapped.tsx` shows three with an arrow. A page
  holding something waits minimized while the nav dial shows ⏸ (a tap returns); its fields are kept
  in `stores/logDraft.ts` so it survives the app closing. `TimerPanel.tsx` is the line about a timer
  on another book. Leaving the page pauses the timer;
  the phone locking on it doesn't. Enter or
  Add quote in Quotes keeps each quote with the book at once (`stores/quotes.ts`). After Done, `HowWasItCard.tsx` (mounted in `MainTabs`, asked through
  `stores/howWasIt.ts`) asks how it felt and where you stopped, then any cover unlock opens.
- **The book view** (`BookScreen.tsx`): under the title, a closed `BookDetails.tsx` row, the book's story (`BookStory.tsx`, 1.1), its stats and
  `BookTabs.tsx` (Words, Quotes, Notes, Cover), with nothing below. The cover flies in from the shelf; the editions carousel
  (`EditionCarousel.tsx`) shows covers you own on the left, the worn one in the middle and one
  sealed pull card (`PullCard.tsx`) while locked editions' covers are on the phone, else the dotted
  Find more covers box (`FindMoreCard.tsx`, 2026-12-16) that downloads three; `BookTiles.tsx`, `CoverTiles.tsx`,
  `StatGrids.tsx`, `CoverDisplay.tsx` (full size), and the gems round the dial (+, Edit, Move, and the
  details gem from `DetailsGem.tsx` while details are missing).
- **The cover pull** (`CoverPullScreen.tsx`, route `CoverPull`; Back until a cover is revealed): the card flies to the middle, fans into
  posters (`PosterPicker.tsx`: up to three sealed editions whose covers are on the phone, with year,
  pages and rarity, and a team
  poster coming soon), opens with `UnlockReveal.tsx` (foil face that charges, then opens), then `CoverAdmire.tsx` (tilt sheen).
- **Edit menu** (`useBookActions.tsx`; a list under the book's cover, `ActionSheet`'s `top`): Log Reading, Change Page…, finish, rate, Edit Book, Move To…, Add to List…,
  Fetch Details Again, Remove. A choice runs once the menu has closed (`ActionSheet` `onDismissed`):
  iOS drops a screen presented while the menu is still closing. `EditBookScreen.tsx` (the cover with
  the title, author and Change cover beside it, then Title, Author, Pages, ISBN (typed since 2026-12-16, asked about on Save); Save in its bar), `AddBookScreen.tsx`, `ScanBookScreen.tsx`, `ImportScreen.tsx` (any file or several since 2026-12-15:
  Goodreads, StoryGraph, other CSVs, Excel, JSON, XML, lists; or restoring a Stoddle export, 0.16.0).
- **Search** (1.2, F25): `SearchScreen.tsx` (your shelf as you type, then Open Library on Search, in one
  `FlatList`) and `BookPreviewScreen.tsx` (a result, the shelf for it, and adding it). State is in
  `stores/bookSearch.ts`, rules in `domain/bookSearch.ts`. Find online in `AddBookScreen.tsx` opens it;
  Edit book's own Find online still uses `useFindOnline.ts`.
- **Importing** (1.1): `ImportScreen.tsx` lists the sources in `importSources.ts`, whose steps open in
  `ImportSourceSheet.tsx`. Check those steps before each release. `PasteListScreen.tsx` looks titles up as they are
  entered, to tick or cross, and gives each book its shelf; setup uses its `PasteList`. `useImportCovers.ts` then asks if it must
  and starts the covers. `ImportingPage.tsx` (mounted in `MainTabs.tsx`, over the dial) shows the time
  left under two `CoverRow.tsx` rows; `MoreCoversLine.tsx` is Shelf's line for the rest.
- **See all** (`PileScreen.tsx`, route `Pile`): a pile (`{ status }`) or one of your lists
  (`{ listId }`, with Rename and Delete).
- Helpers: `piles.tsx` (titles, rows), `shelfSlots.ts`, `bookCircles.ts`, `openLog.ts`,
  `unlockAfterSave.ts`, `useFindOnline.ts`, `bookViewOptions.ts`, `TiltCover.tsx`, `ShelfBend.tsx`,
  `LockedCard.tsx` (only its `CARD` size is still used).

Routes are typed in `LogNavigator.tsx` (`LogParams`). Lookups go through `lookupConsent.ts` and
`data/bookLookup.ts` only.

0.11.0: `ShareWithCircleSheet.tsx` (quotes, thoughts and a worn unlocked cover's id, to a circle the
book is read in, via `stores/circle.shareWithCircle`), `useCoverLean.ts` (phone tilt plus drag, rule
in `domain/tilt.ts`, used by `CoverDisplay` and `CoverAdmire`), the details gem's `off` and
`noCover` states (photograph a cover via `scan/openBookPhoto.ts`), the Owned tag and Edit menu
switch. Cover colours decode with `knownCoverColours`/`coverColoursLater` (never in render).

1.1: `ShelfList.tsx` is a searchable list of library books to choose one from, shared by Lend and the circle forms.
`DoubledBook.tsx` is Shelf's row for a book that is there twice, with its sheets (rules in
`domain/mergeBooks.ts`, the merge in `stores/doubles.ts`). `AddBookScreen` offers your own copy before adding another.

1.2: **Your copy** (F27). `CopyButton.tsx` is the round button on a cover that isn't your copy's own;
`CopyScreen.tsx` (route `Copy`) is the copy's page, with `CameFromSheet.tsx` for its note. Rules are in
`domain/bookCopy.ts`, state in `stores/bookCopies.ts`, whose `wearCover` puts a cover on a book.
`MissingPhotos.tsx` is the mark beside the 3D book while a side isn't photographed.

Adding a book (1.2): the plus on `LogScreen` asks for Search or a scan. `afterScan.ts` sends a scan to
`ScannedBookScreen.tsx` (photos, then the shelf) or, with its title or author missing, to the form first.
`ShelfMenu.tsx` picks a shelf everywhere, and `useAddBook.tsx` offers your own copy and adds the book.

Opening the copy (1.2): `useInsideCopy.tsx` gathers its pages (`domain/copyPages.ts`) and opens
`InsideCopy.tsx` over the book view or `CopyScreen`, from where the closed book is.
`PageEditor.tsx` makes one page in steps (`domain/pageSteps.ts`): written on in the phone's own text
field (`src/ui/PageField.tsx`), drawn on (`DrawOnPage.tsx`, `useStrokes.ts`), added to, then whole.
`NoteEditor.tsx` does the same for a sticky note that fills the screen. `MakingBar.tsx` and
`RoundButton.tsx` are shared by both.
`OwnPageEditor.tsx` wires it to `stores/bookPages.ts` and the stationery: typing is saved when it pauses,
and on leaving. The book behind it isn't painted again until editing is done.

`StationeryStore.tsx` (1.2) is where notes, tabs and strips are picked: it gives back a `Stationery` item
(`domain/stationery.ts`). `PackageShelf.tsx` lists its packages under the page and
opens it at one. `StuckOnPage.tsx` flies in, shows and moves those on the page being made; where each may
go, and what a note holds, is `domain/stuck.ts`. `drawNoteWriting` in `ui/bookPages.ts` paints a note's
writing, the same there and in the open book.
