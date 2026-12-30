# Parked ideas

Not in the v1 spec. Do not build these without asking.

- Profile pictures sent to circles, using SDK attachments. There are no profile photos since 1.1: circles see an emoji and colour; book covers already go to circles.
- Cancelling one occurrence of a recurring event.
- Typing indicators and read receipts.
- Encrypted backup of the device identity to a file the user keeps.
- A "syncing room" banner between `group_epoch_fork_detected` and `group_epoch_fork_resolved`, which also blocks member changes meanwhile, as the SDK's `groups` skill recommends.
- Rooms or meetups that people nearby who aren't members can see, for example to join at the meetup. Room data is encrypted for the group, so this needs a join-request flow like the room QR idea. Raised by the user on 2026-11-16.
- Limit check-in to Bluetooth links, so someone on the venue's Wi-Fi elsewhere in the building can't check in. Needs the `transport` field of `neighbor_discovered`, which the app drops today.
- A "Next meetup" row on the Room screen (proposed in `docs/DESIGN.md`).
- Offline ID: claim `@handle` with `registerUsername` after the TestFlight betas (handles already follow its username rules; needs a product call on email/phone verification and server use).
- More dial gems after Events, such as Stats or a timer gem. The user will decide later (2026-11-17).
- A book's format (paper, ebook, audio), with ebook progress logged in percent and audio in minutes, both converted to pages. Planned for 0.9.2, moved to a later version by the user on 2026-11-18.
- Finish questions beyond rating and review: moods, pace, and plot- or character-driven, as StoryGraph asks. Moved to a later version by the user on 2026-11-18.
- Mute a conversation (from the 0.10.0 Messages plan).
- Turn the app into a general log, not only books: for example, log the board games and other games you play with friends, alongside reading. This would mean a new name for the app. A direction for future versions, raised by the user on 2026-11-21; nothing decided yet.
- **Competitions that add circle paintings and covers** (user, 2026-11-25): a competition picks new paintings or covers, which ship in a later version with the next numbers in `domain/circleBackground.ts`. Only the number ever travels.
- A history of notices you have already seen (0.12.0 shows only what is new or waiting).
- Show a stranger's whole card nearby, or let them pick which profile each nearby phone sees, beyond Visible nearby's one name and emoji.
- Export a circle's history (its chat, meetups and members' reading) with Export your data. Left out of 0.16.0 by the user's choice: the export holds only your own reading and profiles.
- A Stoddle export that also brings back settings (look and feel, the dial's gems, Internet lookups), or a restore that replaces the phone's library instead of adding to it.
- Start React Native when iOS relaunches the app in the background for Bluetooth, so message alerts can arrive after iOS has closed it (today it starts only with a screen, in `SceneDelegate`).
- More notifications: a streak about to end, someone in a circle finishing the book, a new or changed meetup (the bell shows those), quiet hours.
- Bring Android's reminders back after a phone restart without opening the app (needs the run-at-boot permission, removed from the notification library).
- **Google Books covers** (user, 2026-12-16, parked): if built, Google Books is asked whenever Open Library has no cover, by `isbn:`, else by title and author. What stopped it, from Google's terms:
  - Every request needs an API key, and the Google APIs terms say keys "may not be embedded in open source projects". A key could stay out of git, but it would still ship inside the app. Without a key, every app shares an anonymous quota that runs out most days.
  - The terms forbid "permanent copies" of API content, and Stoddle keeps covers on the phone for good.
  - A "powered by Google" attribution and a link to each book's Google Books page are required.
  - Titles and authors would go to Google, which needs a new privacy entry and App Store privacy label.
  - Quota belongs to the key (reported as 1,000 a day per project by default, not confirmed), so naming the app in the User-Agent doesn't raise it.
- **Stationery that moves a little by itself** (user, 2026-12-25, for later): the notes, tabs and strips over an open package stay in place but sway slightly. Today nothing is drawn while nothing moves, so it needs a look at battery use, and Reduce Motion must stop it.

## For the 1.3 plan

- **The whole app follows each book's size** (user, 2026-12-30): when a book's format and size are known, its cover takes that shape everywhere, and the screens round it adapt: Shelf, the book view, Log reading, circles, lists and the flights between them. It takes in "Books at their real size on Shelf" (`docs/PLAN-1.2.md`, Inbox). Since 2026-12-30 only the 3D book has its real shape. To settle: what a book of unknown size looks like, and how far very small and very large books may differ.
- **New binding covers** (user, 2026-12-30: "The old binding covers look really bad"): the cloth bindings a book wears when it has no cover (`bindings` in `src/ui/theme.ts`, `domain/bindings.ts`) are redone to follow the theme in use. Pictures and a yes first. To settle:
  - Do they change colour with the theme, and does a circle's binding then look different on each phone? Today everyone sees the one its admin picked.
  - The eight saved names stay readable, as circles and older phones use them.
  - They also colour a circle's page, its code card and the reading dates' bar.
- **What the export holds, and how it is stored** (user, 2026-12-30): go through all of it together and decide. To work through:
  - What Export your data saves today, item by item, and what it leaves out. The start of `src/domain/exportData.ts` lists it. Two parked ideas above belong here: a circle's history, and settings.
  - How it is stored: today a Goodreads or StoryGraph CSV, or one JSON file with the pictures inside it. Is that still right as photos, pages and covers grow?
  - What a restore brings back, and what it can't.

## Sync and permissions (noted 2026-12-03, not built)

- Android 11 and older need the phone's Location switch on for Bluetooth scanning, besides the permission. The app can't read that switch without native code; a Permissions & Sync row for it would need a small module.
- A Debug-screen switch to pretend Bluetooth is off or a start fails, on a phone (the fake already does both in tests).
- A typed Bluetooth-state event from the SDK on Android would replace the 10 s poll in `stores/syncHealth.ts`.

## After 1.0.0 (noted 2026-12-02 to 2026-12-07)

- **Streaks calendar** in My profile → Stats.
- **Brush-stroke doodles** sprinkled around the app: black dry-brush strokes, thick and uneven, with rough edges and tapered, scratchy ends, as if drawn fast. Shapes such as a flower, a one-line star, a spiral, an arrow, ticks, swooshes, an open book, a bookmark ribbon, a dog-eared corner, quote marks, a leaf sprig, a crescent moon. Places such as a swoosh under a heading, a tick when a book is finished, one in empty states and onboarding, a sparkle with Bloom and unlocks. Few, decorative only (hidden from screen readers), in a `theme.ts` ink colour so each theme tints them, never over text, inputs or the dial, still or with simple motion only.
- **Book view rework:** the book's details in one closed block with a small arrow to open it, a fixed size with everything inside it scrolling (width or height to settle), and the progress bar at the very top, below the cover and above the title.
- **Messages: a refresh button** that appears after a scroll down.
- **Two buttons beside the dial**, at the left and right of the screen. What they do is not decided; the mist already sits high enough to lie behind them.

- **Report a single message**, not only a person (Report on a person shipped in 1.0.0).

## Things kept with a book (a main feature of 1.2, user, 2026-12-20)

A particular copy of a book keeps a few things with it: doodles scanned from its pages, pictures and quotes. The reader can share them when lending it. Not a library card: no list of past readers and no signing (user's decision). The goal is the user's; the rest is proposed and needs a design and a yes before building. The mock-up is the next step: see "Next: mock-up for 1.2" in `docs/PLAN-1.1.md`.

- **First version (user):** share pages that have doodles on them. Pictures and quotes come later.
- **Which copy (user):** the pages are linked to the book on your shelf, with no label in the first version. Later, perhaps, a QR label inside the cover, or a short code written in by hand, holding a random ID for that copy and no name or address.
- **Who can add:** someone with the copy in hand, by scanning it. Mark as Owned alone is not enough. A scan shows you held the book, not that you bought it.
- **Where:** one place in the book view, with everything kept with that copy.
- **Lending:** the owner picks what goes with the loan, nothing by default. On Give back the borrower can send back things of their own, and is told if they may be passed on to later borrowers.
- **Privacy:** pictures are kept and sent only when the reader chooses, only over the nearby mesh. This is an exception to page scans being deleted and photos never travelling, so `CLAUDE.md`, `PRIVACY.md` and the spec change with it.
- **Order:** after the page scanner (1.1, step 3).

## From SDK 0.36 (released 2026-12-24)

- Moving an identity to a new phone.

## Your copy, later

- **The story of a copy:** a dated line for each thing that happened to it (added, lent, back, photographed).
- **Giving a copy away for good**, with everything in it, to a friend.
- **Straightening a photo taken at an angle**, for the spine above all.

## To watch in TestFlight

- **Chat to a member out of range.** After 15 s a circle message reads "Sends when they're nearby", and a group delivery report counts as Delivered. Watch whether `meshSendGroupMessage` resolves at all with nobody in range, using the Debug screen's events, before changing code.
- **Bluetooth state on Android** is polled every 10 s (no SDK event); confirm the red line appears and clears on an Android phone.

## Internet sync (a later version)

- Read the SDK's `custody` skill first: a phone can hold circle-document updates for members who are away (off by default).

## Active circles (user, 2026-12-28: parked)

Being in a circle shouldn't mean syncing it all the time. Decided so far:

- A circle syncs only while an admin has made it active, for a time the admin picks (proposed: a day, a week or a month). Demo circles are exempt.
- An active circle doesn't start sync by itself: members still tap Start sync. Friends always sync while sync is on.
- Chat in a circle that isn't active is read-only.
- How it could work: an `activeUntil` time in the circle's own document, and `setInterest(circle, [CIRCLE_DOC])` while it isn't active, so that only that document goes across. Phones on older versions don't know the rule.
- Until this is built, Start sync syncs every circle.
