# Stoddle: design

Nov 16, 2026. This covers every screen through milestone M5: how the app looks, how each screen behaves, how loading looks, and the walkthroughs. `docs/SPEC.md` still decides what the app does; this document decides how it looks and feels. Where the two disagree, the spec wins and the difference goes in the questions at the end.

Status of each part:

| Part | State |
| --- | --- |
| Appearance (section 1) | Built in 0.6.0 (milestone M4.5). `docs/DEVIATIONS.md`, "Restyle", lists what differs |
| Screens (section 2) | Everything up to M4 is restyled in 0.6.0. M5's screens are built in the new look |
| Loading (section 3) | Built: the launch animation in 0.5.0, the rest in 0.6.0 |
| Events (M4) | Built in 0.5.0, restyled in 0.6.0 |
| Walkthroughs (section 4) | The main flows as first written. The in-app walkthroughs shipped in 1.0.0 follow `docs/SPEC.md` F10 |
| Questions (section 5) | Three still open |

## 1. Appearance and aesthetics

### The idea: an old book in your hand

Stoddle is about a group reading one physical book together. The app should feel like that book: a cloth binding, aged paper, ink and a bit of gilt. It is not a dashboard and not a social feed.

One thing carries the personality: **each room's binding**. Every room has a cloth-binding gradient the admin picks, and it appears wherever that room's book appears: the cover on Home, the title page on Room, the progress fill, and the room's events. Everything around it stays quiet: paper, ink and plain controls.

Layout stays Apple-like on both platforms, as decided in 0.3.0: grouped lists, 44-point tap targets, safe areas and native pickers. The look changes, not the structure.

### Colour

The base palette is paper and ink, with a dark sepia variant (below) since 0.6.1.

| Token | Hex | Role | Contrast |
| --- | --- | --- | --- |
| `paper` | `#EFE6D2` | Screen background, launch screen | n/a |
| `leaf` | `#FAF5EA` | Cards, grouped rows, sheets (a fresh page on the older paper) | n/a |
| `ink` | `#2B2420` | Body text, titles | 12.3 on paper, 14.0 on leaf |
| `faded` | `#6B5F52` | Secondary text, captions, values | 5.0 on paper, 5.7 on leaf |
| `faint` | `#8F8272` | Placeholders, disabled text, chevrons. Never for text the reader needs | 3.0 on paper |
| `buckram` | `#23395B` | The app's accent: buttons, links, selected tab, focus | 9.4 on paper, 10.7 on leaf |
| `buckramSoft` | `#DCE2EA` | Tinted fills behind accent text (pills, own leaderboard row) | buckram on it 8.9 |
| `gilt` | `#A27C2E` | Hairline rules, ornaments, the timer's running mark. Decoration only | 3.1 on paper (non-text) |
| `bloom` | `#9B3D63` (dark `#E8A0BC`) | Bloom: its flower, its number and the amount on the dial | 5.2 on paper, 6.0 on leaf (dark 8.5 and 7.7) |
| `bubble` | `leaf` at 82% (dark the same) | A see-through bubble on the Bloom sky | `ink`, `faded`, `bloom` and `buckram` meet AA over every sky colour (tested) |
| `danger` | `#9E2B25` | Destructive actions, errors | 6.0 on paper |
| `warning` | `#7A4F00` | Behind schedule, admin alarm | 5.7 on paper |
| `success` | `#3B6430` | On schedule, checked in, delivered | 5.5 on paper |
| `rule` | `#D9CDB6` | Separators and borders | n/a |

All text pairs above meet WCAG AA (4.5:1 for body text). `faint` and `gilt` are only used where 3:1 is enough: large text, icons, rules and disabled controls.

**Dark sepia** (0.6.1, at the user's request): an old book read by lamplight. The app follows the phone, or the System / Light / Dark choice on Me.

| Token | Light | Dark | Dark contrast |
| --- | --- | --- | --- |
| `paper` | `#EFE6D2` | `#1C1915` | n/a |
| `leaf` | `#FAF5EA` | `#26221D` | n/a |
| `ink` | `#2B2420` | `#ECE3D0` | 13.7 on paper, 12.4 on leaf |
| `faded` | `#6B5F52` | `#B3A794` | 7.4 on paper |
| `faint` | `#8F8272` | `#857A69` | 4.2 on paper |
| `buckram` | `#23395B` | `#9DB4DC` | 8.3 on paper |
| `onAccent` (text on buckram) | `#FAF5EA` | `#1C1915` | 8.3 on buckram |
| `buckramSoft` | `#DCE2EA` | `#2C3648` | buckram on it 5.8 |
| `gilt` | `#A27C2E` | `#C9A24E` | 7.3 on paper |
| `danger` | `#9E2B25` | `#EE8C80` | 7.3 on paper |
| `warning` | `#7A4F00` | `#E2B25A` | 9.0 on paper |
| `success` | `#3B6430` | `#95C47F` | 8.7 on paper |
| `rule` | `#D9CDB6` | `#3A342C` | n/a |

These stay the same in both themes: the bindings, text on a binding or an avatar (`onBinding`, a fresh page), gilt titles on a binding, the camera's overlays, and the QR code (dark on light, so every camera can read it). In dark mode the logo's three readers are drawn in white on the dark paper, keeping the logo black and white.

Rejected on purpose: a terracotta or clay accent. It is the obvious partner for cream paper and would make the app look like many others. Buckram blue is the colour of library cloth and reads as "book" without being warm on warm.

### Accents (0.8.0)

At the user's request, the reader picks the accent in Settings → Appearance. The choices are the eight bindings, Buckram first and the default. The accent replaces the `buckram`, `buckramPressed`, `buckramSoft` and `buckramSoftPressed` tokens (the names stay, and mean "the accent"); every other token stays the same. Each binding is darkened in light, or lightened in dark, until every pair meets AA: the accent on paper and on leaf, `onAccent` on the accent and on its pressed shade, and the accent on its soft fill. `__tests__/ui/theme.test.ts` checks every one. The values are in `accents` in `src/ui/theme.ts`.

| Accent | Light | Dark |
| --- | --- | --- |
| Buckram | `#23395B` | `#9DB4DC` |
| Oxblood | `#8A3A30` | `#D69B94` |
| Bottle green | `#356250` | `#7BB79F` |
| Ochre | `#7D5219` | `#C9A271` |
| Plum | `#6D4569` | `#C29EBE` |
| Marbled teal | `#316367` | `#75B8BD` |
| Madder | `#8E444A` | `#D09DA1` |
| Moss | `#50623B` | `#9AB280` |

A circle's binding and the accent are separate: a moss accent doesn't recolour an oxblood circle's cover.

### Themes (2026-12-01)

At the user's request, Settings → Appearance offers five themes: **Old book** (the default, everything above), **Sky**, **Mauve**, **Sage** and **Lavender**. A theme is a set of colours laid over the base palette (`themes` in `src/ui/theme.ts`), in light and dark, so System / Light / Dark works with each. The user gave each one's page and accent, and Sky's third colour, Welcome. The other three Welcome shades, all the dark versions, the supporting shades and the last three names were made for the build.

| Theme | Page (`paper`) | Accent, light | Welcome (`buckramSoft`, `highlight`) | Page, dark | Accent, dark | Welcome, dark |
| --- | --- | --- | --- | --- | --- | --- |
| Sky | `#C4E8FF` | `#005CC8` | `#F3E8FF` | `#0E1A26` | `#7DB8FF` | `#2C2640` |
| Mauve | `#EADCE4` | `#6E3B5C` | `#DFC9D6` | `#1D1319` | `#D9A3C4` | `#3F2A37` |
| Sage | `#E6EADF` | `#3D5A3A` | `#D6DECB` | `#141912` | `#9FC599` | `#2C3A29` |
| Lavender | `#ECE8F2` | `#5B2A86` | `#DED5EC` | `#17131F` | `#C3A0EC` | `#332747` |

- **Welcome** is only the colour's name. It is the theme's soft fill (tinted pills and rows) and the Appearance preview card, through the `highlight` token (the leaf in Old book). It has nothing to do with the Welcome screen.
- **Sky's blue** was given as `#0076FF`, about 3.2:1 on its page, too faint for text. Text and buttons use `#005CC8`; the given blue decorates (`gilt` in light, and Sky's dot in the theme row).
- **Accent.** Only Old book has the accent picker. The others bring their own, whatever the profile's colour; the profile keeps its colour, which others still see. Circle chats still wear their cloth.
- **What stays:** status colours, Bloom, bindings, avatars, covers, camera and QR colours, the Bloom sky, and the gilt (except Sky's, and a deeper one on Mauve).
- The phone's own launch screen can't change and stays Old book's paper.
- `__tests__/ui/theme.test.ts` checks every text pair and all eight cloths in every theme, light and dark.

### Room bindings (per-room gradients)

The admin picks one binding per room from this set. Until they pick, the room uses the binding chosen by a hash of the book title, so two rooms reading different books rarely match.

| Binding | Light stop | Dark stop | Title on it |
| --- | --- | --- | --- |
| Oxblood | `#8A3A30` | `#4E1C18` | leaf 7.1, gilt 5.4 |
| Bottle green | `#356250` | `#1B3D31` | leaf 6.4, gilt 4.9 |
| Buckram | `#35557F` | `#1A2B45` | leaf 7.0, gilt 5.4 |
| Ochre | `#8A5A1C` | `#5E3C14` | leaf 5.4, gilt 4.1 |
| Plum | `#6D4569` | `#3A2140` | leaf 7.1, gilt 5.5 |
| Marbled teal | `#33666A` | `#173E44` | leaf 5.9, gilt 4.5 |
| Madder | `#97484F` | `#632934` | leaf 5.8, gilt 4.4 |
| Moss | `#566A40` | `#2E3D25` | leaf 5.5, gilt 4.2 |

The contrast figures are against the light stop, the worse case. Leaf text passes AA on every binding. Gilt (`#EAD7A4`) is for titles at 20 pt and up, where 3:1 is enough.

Rules for using a binding:

- **Direction.** Gradients run from the light stop at the top left to the dark stop at the bottom right, like light falling on a cover. Nothing else in the app has a gradient.
- **Profile pictures (1.2)** have their own eight light colours, `pictureColours`: Sunflower, Sky, Peach, Pink, Lilac, Leaf, Aqua and Lime, with `onPicture` initials and tick. Bindings are for books and circles.
- **Where.** The book cover (Home, Room, Log, Events), the Room title page header, the progress bar fill for that room, and the date tile of that room's events. Nowhere else. A library book with a real cover from the ISBN lookup (0.9.1) wears that instead, on Log only; its progress bar keeps the binding colour.
- **Texture.** A faint cloth grain (a tiled 64 px PNG at 6% opacity) over the gradient. Optional; drop it if it costs too much on low-end Android.
- **Progress fill.** The light stop on its own, as a flat colour on paper. Every light stop is at least 4.2:1 on paper, above the 3:1 needed for a bar.
- **Drawing.** `react-native-svg`'s `LinearGradient`, which the app already depends on. No new library.

### Type

**Text is set in Montserrat** (1.2, user's decision 2026-12-23), controls included, bundled as Regular, Italic and SemiBold static TTFs under the SIL Open Font Licence on both platforms. `scripts/make-fonts.py` cuts them from the published variable fonts. (Vollkorn came before it, in 1.1, and Literata from 0.6.0 to 1.0.0. 0.8.0 offered a choice of fonts; the user dropped it in 0.9.2, and a font saved before then is ignored.)

**Headlines are set in Philosopher Bold** (OFL), the closest open font to the brand's Loubag: `ceremony` (34 / 48, the onboarding titles), `ceremonySmall` (21 / 30, the name under the logo), `display`, `headline1` and `headline2`. Only the app's own words use it. Names, book titles and anything a reader typed stay in Montserrat, because Philosopher lacks letters such as ą, ł and ő. So do numbers, whose figures differ in width in Philosopher.

Bold text takes the font's SemiBold file, never `fontWeight`, which Android ignores for bundled fonts. Only the phone's own alerts, pickers and keyboard keep the system font.

**The goals' figures are set in Shrikhand** (OFL, 1.2, the user's choice), and nothing else is: `goalNumber` (112 / 164), `goalResult` (50 / 74), `yearCard` (36 / 53) and `yearDial` (31 / 46). They are flat, with no shadow, and don't grow with the text size.

Before 0.8.0, the book font carried "the book" and the system sans carried controls, list rows, form fields, captions and chat.

The scale keeps Apple's line heights. Montserrat's letters are tall and wide, so most sizes are 1 to 3 pt under Apple's:

| Style | Size / line | Face | Use |
| --- | --- | --- | --- |
| `display` | 36 / 41 | Philosopher | A page's one big headline |
| `headline1` | 30 / 36 | Philosopher | A headline in the app's own words |
| `headline2` | 24 / 30 | Philosopher | Empty-page headings, short results |
| `clock` | 46 / 56 | SemiBold | The timer |
| `title1` | 26 / 34 | SemiBold | Names and meetup titles inside content |
| `title2` | 21 / 29 | SemiBold | Book titles, numbers |
| `title3` | 19 / 26 | Regular | Card titles |
| `bookTitle` | 18 / 25 | SemiBold | The title of the book in the middle of Reading now |
| `headline` | 16 / 22 | SemiBold | Row titles, buttons |
| `body` | 16 / 22 | Regular | Body text |
| `bodySerif` | 16 / 25 | Regular | Longer reading text: quotes in chat, the Welcome line |
| `subhead` | 14 / 20 | Regular | Secondary row text |
| `bookTitleSmall` | 15 / 21 | Regular | The same on Shelf's other shelves |
| `heading` | 14 / 20 | SemiBold | Reading now's heading on Shelf |
| `headingSmall` | 12 / 16 | SemiBold | The other shelves' headings |
| `footnote` | 13 / 18 | Regular | Group footers, notes |
| `caption` | 12 / 16 | Regular | Times, chart labels |

Numbers use Montserrat's lining tabular figures (`fontVariant: ['tabular-nums', 'lining-nums']`) wherever they change while you look, such as the timer and counts.

Typographic rules:

- **No all-caps labels.** Group headers move from iOS's small capitals ("YOUR ROOMS") to sentence case in `faded` footnote ("Your rooms").
- **Avoid "A · B · C" strings** where two lines would read better. Example: a history row today reads "20 min · 12 Nov, 19:30 · Timer"; the target is "20 minutes, with the timer" over "12 Nov, 19:30".
- **Accent one thing per screen.** Never colour a single word inside a heading.

### Shape and depth

- **Radius.** Three values only. `sm` 6 for small tiles and chips, `md` 12 for cards and groups, `lg` 20 for sheets. Book covers use 3 on the spine side and 6 on the fore-edge, like a real book.
- **Depth.** Paper doesn't float. No drop shadows except behind book covers and under Reading now's bend (1.2, user-approved mock-up 2026-12-23, the medium of three strengths). A book's shadow (`bookShadow`) has a tight edge (y 1, blur 3, 18%) and a soft fall (y 6, blur 16, 30%), brown on paper; in dark mode it is black, at 50% and 62%. It is a `boxShadow`, so both platforms draw the same one; Android before 9 can't, and keeps `coverShadow`, which date tiles and small cards still use.
- **Rules.** Hairlines in `rule`. A single gilt rule sits under a room's title page; that's the only ornament.

### Logo and icons

The logo (new art in 0.12.0, at the user's request) is three brush-drawn readers in a ring of strokes, on a brushed disc, on black. The source file is `assets/brand/logo.png` (the disc is yellow there); `scripts/make-icons.sh` recolours the disc to `paper` (#EFE6D2), keeping every brush edge, and makes every size from it.

- **Home-screen icon** (0.12.0). The whole logo: the `paper` disc with its brushed border, the black readers, and the black round it, in light and dark mode alike (it carries its own black). iOS 18's tinted icon is the same in grey; Android's adaptive icon is the disc on a black background layer, with the readers alone as the monochrome layer for themed icons. (0.6.1 to 0.11.1 showed the readers alone on paper.)
- **In the app.** The three readers alone, centred, with no disc or brushed ring, in black on paper (white on the dark paper in dark mode): the launch screen, the launch animation, the top of Log and Welcome. A paper disc would vanish on the paper launch screen, so `make-icons.sh` cuts the readers out of the new art. Apart from the white of dark mode, never recolour them, put them on a binding, or draw them smaller than 48 pt.
- **Icons.** Keep the 24-box stroke set in `src/ui/icons.tsx`, drawn in `ink` (or `buckram` when selected). Stroke 1.8 matches the weight of the text. New icons for M4: calendar check, location pin, clock and repeat.

### Motion

There are two orchestrated moments (1.0.0, at the user's request). While the app loads, the launch logo turns slowly (12° a second, 0.10.0) and waits until the reading book's cover has drawn, 8 s at most, so the cover is never missing when the reveal starts. On a normal launch the launch layer only fades and nothing moves: Log's covers are already in place (0.11.1, at the user's request: the Log intro is gone). Right after onboarding, Welcome's logo glides into place and the dial shows itself off once (section 3). Everything else moves only in answer to a touch:

- sheets slide up
- a check-in confirms with a short stamp, scaling from 1.15 to 1 over 200 ms
- the leaderboard re-orders with a 250 ms layout move
- the dial's fan opens from the dial and folds back into it, its ribbon follows your thumb, and a tab icon plays a short move when you choose its tab (section 2, "The dial")
- a sideways flick on the dial leans it up to 6° with the thumb, and it springs upright as it moves to the next gem (0.9.2)
- the Reading now shelf bends gently and ticks as each cover reaches the middle (0.9.2); every pile's shelf does the same with a firmer tap, and a tapped cover springs to the middle with a small pop (0.9.3)
- in the book view the cover tilts under a finger and grows when tapped, and other covers turn over one at a time (0.9.3). No buttons ever float round a cover (1.0.0)
- **Celebrations (0.9.2, at the user's request).** Finishing a book, making or joining a circle, and reaching the books or new authors goal drop about 1.4 s of confetti over the whole screen: 36 small strips and squares in the accent, `gilt`, oxblood and moss, falling from the top with a little drift and spin, fading in their last quarter. It never takes a touch and never repeats. Each of these, and a book joining your library, also plays a longer haptic pattern; a book added is the longest, a soft swell that lands with a firm tap, like a book set down on a shelf, and has no confetti. "Celebrations" in Settings turns the confetti off; "Haptics" turns the patterns off.

- **The goals (1.2).** The questions open as a circle from the dial's centre over 420 ms and close into it. At the end Next draws in to a round tick where the dial is and as big, and the four gems spring from their row to an arc round it, 50 ms apart. The tick folds them in (500 ms). The dial's button and the year change by a circle growing from the centre, with a crisp edge and no fade.

When Reduce Motion is on, everything becomes a cross-fade, and there is no confetti, no lean, no pop, no tilt and no flip.

### Voice

The words are plain and short, and the same action keeps one name everywhere ("Log reading" opens a page titled "Log reading"). Errors say what happened and what to do, without apologising. Empty screens say what to do next.

Prompts and errors follow iOS and Apple's Human Interface Guidelines (2026-11-30, at the user's request):
- **Capitals.** Alert titles, and every alert, sheet and menu button: a fragment is in Title Case with no punctuation ("Unable to Export", "Leave Circle"); a full sentence is in sentence case with its punctuation. So are the titles of error and permission screens and the Internet lookups options. Everything else in a page (buttons, rows, headers) stays in sentence case, so a menu says "Log Reading" where the page says "Log reading".
- **Words.** Messages are full sentences. No "we", "please", "sorry" or "oops". Raw error text is never shown; it goes to the log. A failure reads "Unable to …", then what to do.
- **Buttons.** Verbs, one to three words. The way back is always **Cancel**, except **Keep Meetup**, since "Cancel" beside "Cancel Meetup" is unclear. **OK** only when there is nothing to choose. Names of people, books and lists go in titles or messages, never in buttons.
- **Back (1.2).** Every page you opened has the same round arrow at the top left, in the stack header's place, and it does what Android's back and a screen reader's escape do. Pages without a stack header draw it with `BackBar` or `BackButton`. While a cover is being revealed in the cover pull there is none, and after it **Keep current** is the way back. The full-size cover has none, so the cover is alone. In setup it is on every page after Welcome except Done, above the progress line, and greyed out while a restore runs or sync starts.
- **Name.** The app is "Stoddle", in curly quotes only in a permission question, as iOS writes it. Straight apostrophes.

### Alerts, sheets and errors

| What it is | Where it shows |
| --- | --- |
| Permission to go online, an unexpected problem or warning, access that is off | The phone's own alert, centred. With three buttons they stack, the way back last on iPhone; Android puts the main one in its positive place (`ui/alerts.ts`) |
| Confirming something just tapped, and menus | The sheet from the bottom (`ActionSheet`, `useConfirm`), the same on both phones: a short message, a red button naming the action, **Cancel** on its own below. The title is `headline` in `ink`, the message `sheetMessage` (16 / 23) in `faded`, or `ink` with no title; 24 pt round them, 20 pt under, 8 pt between (1.1, user's request, 2026-12-19). A tap outside or Android back cancels. From a menu, it opens once the menu has faded |
| A problem with a field or a section | A `danger` footer under it |
| Access the app can't work without | Its own screen |

**The internet question** reads `Allow “Stoddle” to look up this book online?` ("download this cover?" for a cover), then what is sent and "Nothing else is sent.", with **Allow once**, **Always allow** and **Don't allow**. Don't allow answers this time only; Never is chosen in Settings. The barcode panel asks with the same words and buttons.

**Before an iOS permission question** (the camera), the app's own screen has one button, **Continue**, never "Allow" (HIG, Privacy). Once refused it reads "Camera Access Is Off", with **Open Settings**.

## 2. Screens and behaviour

Since 0.9 the tabs are Circles, Log, Events and Me, and the app opens on Log; since 1.2 the default order is Shelf (the Log tab), Messages, Circles, Events (once earned) and Me, at the user's request (from 1.0.0 it was Log, Circles, People, Events and Me; 0.8 had Home, Room, Log, Events and Me; the app has said Circle for Room since 0.7.0). You move between them with **the dial**, one round button at the bottom centre of every tab. It hides when the keyboard is up and in Chat.

**Gems (0.9, at the user's request).** The dial's options are gems: the tabs you have earned and kept on. A new phone has three, Circles, Log and Me. Events is earned once you are in a circle with someone else, or a meetup someone else hosts reaches you, and stays once earned. On Me → Dial you can switch any gem but Me off and change their order. The fan's spread follows the count: 37.5° between neighbours, so three gems spread over 75° and five over 150°. Each gem on the fan is the same round `leaf` disc as before (the user tried cut stones and chose to keep circles).

**The dial** (0.7.1, at the user's request, in place of the 0.6.1 tab bar). Gems only; there is no Nearby tab.
- **At rest.** A 64 pt `leaf` disc with a `rule` hairline ring and no shadow, like a page set into the paper. Its face shows the open tab's icon in `buckram`. A short `buckram` **ribbon**, a bookmark with its swallowtail pointing out and its inner end rounded, sits on the rim and points toward the open tab's place on the fan. It lies over every face the button wears, so its end is never cut off; that end has a 1.5 pt edge in `leaf`, seen only while the button is `buckram` (the year, a swipe). A `gilt` dot on the rim, at the lower right where the ribbon never goes, means another tab has a badge.
- **Hold, turn, release.** Hold the dial for about 0.2 s and the fan opens: a `leaf` half-page with a `rule` hairline grows out of the dial, the screen behind dims to `scrim`, and the five tabs leave the dial one after another for their places on an arc above it, left to right. Turn your thumb around the dial: the ribbon follows it, and the tab it points at lights up. Lift to go there. Lift within about 28 pt of the centre to cancel. A thumb below the dial counts as the nearer end, Home or Me.
- **The fan.** A `rule` hairline arc is the ribbon's track. Each tab is a 52 pt `leaf` disc with a `rule` ring and a `faded` icon. The lit tab fills `buckram` with a `leaf` icon, grows to 115% and plays its icon move; it is the only accent while the fan is open, as the dial's own icon turns `faded`. The lit tab's name sits 8 pt over the tabs, and 8 pt over the outer ring while a tab's own gems are out, so the thumb never covers it (`DialReadout`; lower since the mock-up approved 2026-12-19). It fades in over 600 ms and moves between the two over 900 ms. Its text grows to 150% at most. It is `title2` in `onDim`: the lit tab, else the tab whose gems are out, else the open tab. On one of a tab's own gems it names the gem, with the tab's name over it in `subhead`.
- **Intro (0.8.0, made quick in 0.9 at the user's request).** Once the launch layer has gone, the dial and its ribbon stay exactly where they are; the fan's `leaf` half-page fades in at full size over 150 ms with the `scrim`, while your gems fan straight out of the dial as when you hold it, with the open tab's name in the middle. They rest for about 0.6 s, then fold straight back into the dial over 200 ms as the half-page fades. About 1.15 s in all. Nothing grows, zooms or orbits. A gem earned since the last launch comes out last and its ring turns `gilt` once it lands, and the half-page reads "New on your dial: Events" in place of the open tab's name. Nothing lights and there are no haptics, since nobody touched anything, and the screen stays usable: touching the dial, or moving to another tab, ends it at once. Since 1.0.0 (at the user's request) it plays only once, straight after onboarding; other launches leave the dial still. With Reduce Motion the gems fade in place. "Intro animations" in Settings (called "Show the dial on launch" until 0.9.3) turns it off.
- **Tap.** A quick tap opens the fan and leaves it open. Tap a tab, turn the dial, or tap outside (or Android's back) to close it.
- **Flick (0.9.2).** With the fan closed, a short quick flick sideways on the dial goes to the next gem on that side, with a selection tick: right for the next, left for the one before. It must travel about 24 pt, mostly sideways, and still be moving at the lift. The dial leans with your thumb, at most 6°, and springs upright. At either end it stays put. A hold still wins once you have held still for 0.2 s.
- **Swipe from the edge (1.2, user-approved 2026-12-26).** On a tab's first page, a swipe that starts within 24 pt of the right edge brings the next gem, and from the left edge the one before, in the dial's order. The page follows the thumb, 56 pt at most. Let go a quarter of the way across, or with a flick, and the new tab slides in from that side in 0.38 s, with no fade; choosing on the dial keeps its fade.
  - **Two colours on the button.** The main colour comes in from the rim with the thumb. On letting go it closes to the middle (0.3 s), the button's own colour follows it (0.13 s later, over 0.36 s), and the new icon settles with a small spring.
  - **Called off** (too short, or flicked back): the page and the colour go back.
  - **One swipe right after another:** each has its own colours, and the button never goes back to a logo it has left.
  - **First and last tab:** 22 pt of give, a spring back and a light haptic. No wrap.
  - **An opened page:** the left edge does what its Back does, and the page follows the thumb until then. Off where Back is off.
  - **Reduce Motion:** nothing follows the thumb, the tab changes with a quick fade, and there are no colours.
  - Off on Android for changing tabs, until it is tried on a phone.
- **Haptics.** A medium tap when the fan opens, a selection tick each time another tab lights, a medium tap when you choose (light before 1.2), and a soft one when you cancel. Android's touch feedback setting wins. Haptics still play with Reduce Motion on.
- **Haptics for moments and choices** (1.2, user's request 2026-12-27). Setup: a light tick for the next step, a softer one for going back and for skipping (`SetupPage`). A knock as the 3D book lands, in setup, in the book view and back on Shelf, and as a book is moved to another shelf. A light double tap when a friend's book, page or message arrives while Stoddle is open; things that come within 4 s of each other are felt once. Plain buttons, links and choices in a pop-up menu are silent.
- **Bloom.** When you earn Bloom the dial says so: see "Bloom earned shows on the dial" under Me's screens.
- **Space.** The dial floats (0.9.2, at the user's request; until then every tab kept a `paper` strip for it). Nothing sits behind it: every screen, the book view included, runs the full height and its content scrolls visibly behind the dial. Each screen pads its content's end by the dial's space (the safe area, at least 8 pt; then `sizes.dialClearance`, the 64 pt dial with 4 pt under it and 8 pt over it) plus a 16 pt gutter (`useDialInset` in `src/ui/dialInset.ts`), so the last line scrolls clear above it. The scanners' panel sits above it the same way. Chat still hides it.
- **Mist behind the dial** (2026-12-07; moving "Tide" mist and its capsule 2026-12-14, user's decisions). A soft dome of `paper` mist, tallest round the dial, sets it apart from the page. Its four layers never stop drifting left, each at its own speed, and two ribbons of colour run through it in one band: they ripple left, cross over and under each other, blend where they meet and swell up and down together. Usually the ribbons are `leaf`. On a nearby screen they are `danger` while sync is off (user, 2026-12-28) and while Bluetooth is off or not allowed, `warning` while sync isn't running, and `success` for 1.5 s once it is back. The mist clears as fast as the page scrolls and gathers again over 6 s; red never clears. With Reduce Motion it holds still and only clears and gathers.
- **The mist behind the name** (1.1, user-approved mock-up 2026-12-19). While the dial is held or open, the same drifting mist rises under the `scrim` until it is thickest behind the name, and thins below it, so its foot is never solid. It takes about four seconds, starting from still (`MIST_LIFT_SPRING`), and only bends towards a new height when a tab's own gems come out. It sinks back as slowly. No blur and no panel: the user found both too much. With Reduce Motion it is simply there. Not in the launch intro, which is too short for it.
- **Mist capsule** (2026-12-14, user's decision). While the ribbons have a colour, a small `leaf` capsule sits 8 pt above whatever is out round the dial (`DialMistLabel`, user 2026-12-28): the screen's own gems at rest, and the open dial's name while it is held, going up with the tabs. It has a dot in that colour and the reason in `footnote` `ink`: "Bluetooth access is off", "Bluetooth is off", "Sync isn't running", "Trying again…" or "Sync is on" ("Back in sync" before 2026-12-28). With sync off it says "Sync is off. Tap to start", and the tap starts it with no question. It fades with the mist. Tapping it opens the same alert as the sync line, with the fix; "Trying again…" and "Sync is on" take no taps.
- **A screen's own gems** (1.0.0). A screen can hand the dial its own gems while it has focus (the book view does: +, Edit, Move). These are the **secondary nav** (0.15.0).
- **Secondary nav on its own ring** (0.15.0, user's decisions 2026-11-28). At rest a screen's gems sit round the closed dial on a nearer arc, 88 pt from its centre (the tabs are at 112 pt), keeping the tabs' gap between gems along the arc (`spreadAt` in `domain/dial`). They take taps, and they stay (user, 2026-12-26; until then they faded after 5 s): only scrolling the screen down hides them, and scrolling up brings them back. With VoiceOver or TalkBack on nothing hides them, and the dial's actions menu lists each one by its label. Hold or tap the dial and the tabs fan out as before, while the secondary gems leave the dial two stagger steps after them onto an **outer ring**, a gem's width and 8 pt further out (172 pt on most phones), with its own `rule` hairline track. The outer ring is centred over the tab it belongs to and moved along to stay inside the screen's sides. Held: as the thumb rests on a tab, the outer ring shows that tab's gems: the open tab's current screen, the screen a visited tab was left on, or for a tab not opened yet this launch its **base set** (`src/features/tabGems.ts`: Log's Notifications, Search, Scan a book, Add a book; Circles' Create and Join; People's New message, Add friend, Scan a code; Me's Settings and Your code; Events has none, since Plan a meetup is for admins only). A new set pops in place from 70% of the ring's radius (`spring.pop`). Further out than halfway between the rings, the thumb picks from the outer ring; the lit gem fills `buckram`, grows to 115% and its label is the readout. Lift on it to go to that tab and run it (a base gem runs once the tab's screen is drawn); lift on a tab to go there, and its gems then rest by the dial. Tapped open, both rings are buttons and the outer ring shows the open screen's gems. Closing the dial without a choice brings the resting gems back. A page that doesn't scroll keeps its last line clear of them (`PAGE_GEMS_SPACE`).
- **Screen actions are gems** (0.12.0, the user's rule: "any option which can be used for a button or is typically used as a button should come as a gem or orb when in that screen"). There are no header buttons and no "Create…" rows at the foot of a list; a screen's actions are its gems, at most four. A gem can carry a count in the tabs' `buckram` badge, said with its label ("Notifications, 3 waiting"). What stays in the page: buttons that belong to one row (Accept / Decline on a request), a form's own Save, sheets and alerts, an empty state's one pointer button, and anything in a chat, where the dial hides (Circle chat keeps its Info button in the header). The gems per screen:

  | Screen | Gems |
  | --- | --- |
  | Log | Notifications (the bell, with its count), Search (1.2), Scan a book, Add a book |
  | Book view | +, Edit, Move |
  | Circles | Create a circle, Join a circle |
  | Members | Invite a friend (admins) |
  | Events | Plan a meetup (admins) |
  | A meetup | Edit meetup (admins) |
  | Messages | New message, Add friend, Scan a code |
  | A person | Message (not while blocked) |
  | Me | Settings, My code |
  | Friends | Add a friend |
  | A list | List options |
- **Icon moves.** Choosing a tab, or choosing the open one again, plays its icon once on the dial's face, in about 300 ms: the icon dips to 86% and springs back, and one part moves. Choosing the open tab also takes it back to its first screen.
  - Home: the roof lifts and settles on the walls.
  - Room: the reader behind steps in and the one in front looks up.
  - Log: the book opens from its spine.
  - Events: the calendar tips like a turned page and its rings hop.
  - Me: a small nod. **Since 0.11.1 Me is drawn as the profile you're on** (`MeProfileIcon`): a disc 10% larger than the line icons in the profile's colour (`pictureColours` since 1.2), ringed 1.5 pt in the slot's icon colour, with its emoji at 55% (or its initials). It shows the plain Me icon until profiles load.
  - The icons don't move when the app opens, only in answer to a touch or a jump from another screen (Home's "Log" pill).
- **Badges.** On the fan, each tab carries its own. Circles: connection and join requests plus the open circle's unread chat, in the one `buckram` badge with leaf text ("1 request, 3 unread" to a screen reader). Log: a `gilt` dot while the timer runs. Events: a `gilt` dot while a meetup is in event mode. Me: none. At rest the dial shows one `gilt` dot if any other tab has one.
- **Screen readers.** The dial is one adjustable control called "Tabs", whose value is the open tab and any other tab's badge ("Log. Room, 3 unread"). Swipe up or down to move to the next or previous tab, or use the actions menu: "Go to Events", or "Show all tabs" to open the fan, where each tab is a button.
- **Reduce Motion.** The fan and scrim only cross-fade over 150 ms; nothing flies out, grows or springs, and the ribbon jumps instead of turning. The icons only fade up from 40% over 150 ms.

Every screen handles the same five states in the same way:

| State | Pattern |
| --- | --- |
| Loading | Section 3 |
| Empty | Centred: a 64 pt line icon in `faded`, a Philosopher `headline2` heading, one `faded` body line, and its buttons, stacked `spacing.sm` apart and at least 200 pt wide. Most screens have one; Log's empty library has three and a quiet text link. Same sizes on every screen |
| Error (inline) | A `footnote` in `danger` in the footer of the group the error belongs to. Never an empty group just to hold an error |
| Error (blocking) | Its own screen, like Bluetooth denied |
| Disabled | 40% opacity, and a footer that says why |

### Setup (1.2, user-approved pictures 2026-12-26)

**Welcome**
- The logo at 120 pt, "Stoddle" in `ceremony` and the tagline "Read near the people you read with." in `body` `faded`. **Get started**, and **Bring my books** as words in `buckram`.
- On a first launch the logo doesn't zoom away (section 3): it glides from the middle of the screen into its place and shrinks to 120 pt, then the words come one after another.

**Every page after it (`SetupPage`)** is laid out like the reading goals: Back, a short question in `ceremony` centred at the top, at most one line under it, one thing in the middle, the row of seven round steps (`SetupSteps`: done filled `buckram`, now ringed `gilt`), Next, and a quiet way past. The middle scrolls when large text makes it taller than its room.
- **Choices** (`SetupCard`) are each a `leaf` card of their own, 10 pt apart: Where are your books, Internet, where picks go and the invitation. One of a set has a round mark, filled `buckram` with a tick when chosen, and a `buckram` edge; the others have a chevron.
- **Name:** one centred `title2` field on a line, the @handle under it. **Look** (user-approved pictures 2026-12-26) is three pages under one round step, where only the left edge goes back on iPhone:
  - "Text or emoji?": two pictures side by side, the chosen at 150 pt in a 3 pt `buckram` ring, the other at 126 pt and 60%. A tap or a swipe changes it.
  - "Your letters." with "Up to three.": the 172 pt picture is the text field. Or "Pick an emoji.": the picture with others to either side at 0.54, **Use another emoji** (`buckram`), which turns the picture into a field for one from the keyboard, and the dry line down by the steps. While the keyboard is up the steps go, Next stands on it, and the picture shrinks if it must.
  - "Now a colour." with "Drag it round." (`ColourRing`): the picture in the middle, the eight `pictureColours` as 34 pt discs on a thin `rule` circle, 138 pt out, and a 58 pt handle with a 4 pt `leaf` edge. The picture changes as the handle passes each, with a tick; let go, it settles on the nearest. The colour's name is under it. All of it shrinks alike on a small screen.
- **Genres:** `ChipGrid`, centred. **Goals:** `GoalsFlow` with setup's steps in place of its gems. **Internet:** three cards. **What others see:** the picture of you among the people nearby, then your picture, name and the switch in one group (2026-12-28).
- `ChipGrid`: 44 pt tall wrapping capsules, filled `buckram` when chosen, 40 ms apart. `LanguagePicker` (Edit profile) uses it for languages in their own scripts, the rest behind a centred chevron.
- **First book:** the camera fills the middle with its hint over it. Once the barcode is read there is no row of steps: the 3D book has the page.
- **Bring my books, Start over and the invitation** use the same page, with no steps. What a file holds is shown as large `goalResult` numbers.

**Motion (user's rule 2026-12-26): nothing cross-fades, and anything 3D comes in from off the screen and leaves off it.**
- **The book (`FlyingBook`)** waits out of sight until it is drawn, then flies in from the right turning 300°, 900 ms. It leaves to the left, turning on, 460 ms, before the camera opens or the page changes. It is one book from "There it is." to its photos.
- **The ending (`Ending`):** the card flies in from the right, turns until only its edge shows, and the logo turns out of that edge. "You're in." rises from below and drops away, the logo turns and zooms as at launch, and Shelf's books come in from both sides along their own arc (`useFlyIn`), turning to face the reader.
- **The invitation** slides up and down.
- Reduce Motion: each of these is a fade.

### Circles (Home until 0.9)

**Circles** (0.9: Home's screen at the root of the Circles tab, with the circle's own screens on the same stack)
- Purpose: your shelf. Every room you are in, and anything waiting for you.
- **Connection requests** first, as a leaf card each: "Ada wants to add you to Thursday book club", with Decline and Accept.
- **"Your rooms"**: each room shows its book cover in the room's binding (34 × 48), the room name in Montserrat, the book title, an unread count, and a "Log" pill.
  - Tapping the row opens the circle's page on the same stack.
  - "Log" opens Log with the sheet up for the library book you read in that circle, or opens the circle if you aren't reading one of its books yet.
- A last row, "Create a room".
- **Empty:** "No rooms yet", "Create one, or show a friend the code on your Me tab.", and "Create a room".
- **Loading:** while the rooms load, show the shelf skeleton (section 3), not the empty state. Today the empty state flashes for people who do have rooms.
- **Target look:** the covers stand like spines on a shelf. The room's binding is the only colour on the screen.
- **Each circle's books (0.9.2, at the user's request).** Under the circle's name, its books sit on a shelf like Reading now: the same gentle curve, 72 × 104 covers (the real cover when the library has one), the middle one over a `gilt` rule, and the same firm tap (`impactMedium`) as each cover reaches the middle. The shelf runs edge to edge of the screen and stays straight (the 6° lean was dropped at the user's request). Its covers rest over the foot of the circle's band, which covers only their top quarter (`circleStrip.overlap`, 30 pt: a quarter of 104 plus the shelf's 4 pt top padding). Turn it with your thumb; nothing moves by itself. Under it, the middle book's title in `title3`, up to two lines, and your page ("p. 212"). Tapping a side cover glides it to the middle; tapping the middle cover opens the circle on that book. The band and the rest of the card open the circle. A circle with no book yet keeps "No book yet" and has no shelf.

**New room** (built)
- Groups:
  - Room name
  - Book: title, author, total pages
  - Schedule: start date and target finish, which show "{N} days to read the book."
- From the restyle: a fourth group, "Binding", a row of the 8 bindings as small covers, with the title-hash default selected. It writes `meta.palette` in the room doc.
- "Create room" shows a spinner while it works. Afterwards the app opens the new room; today it only goes back to Home.
- Errors appear in the footer of the group they belong to (the six messages from `validateRoomInput`).
- **From your shelf (1.1).** Above Book, here and in Add a book (not in Edit book): an accent row with a chevron, footer "Or type the book in below."; hidden when the library is empty. It opens **From your shelf**, every library book by title with the search field from Lend (`log/ShelfList`), without books that circle already reads. A picked book shows as a row with its cover and fills the form; **Type a book in instead** clears it, and changing the title, author or ISBN drops it. The footer says the circle sees your pages and reading times in it, and that a missing page count is saved to your copy too.
- **Before saving (1.1)**, a sheet asks only when it must. "Is this the book on your shelf?": **Use My Copy** / **Add as a New Book**, when only the page counts differ (also on "I'm reading this"). "Reading it again?": **Read Again** / **Keep on Finished**, when the book is on Finished and would move to Reading now. Cancel goes back to the form.
- **Adding a book to the library you already have (1.1)** asks the same way, after the form's own mistakes: "“Dune” is already on your shelf." with **Open My Copy**, or "Is this the book on your shelf?" with **Use My Copy** / **Add as a New Book** when the page counts differ or your copy is another edition.

### Room

**Backgrounds and chat-only circles (0.11.0, at the user's request).** A circle can wear one of eight bundled paintings (`BackgroundPicker`: None, then 128 × 84 thumbnails in a sideways row, each with its title in `caption`; the chosen one has the `buckram` ring; the group's footer names the painting, artist and date). On the Circles tab the painting fills the card's band (at least 88 pt tall) under the `scrim`, with the name in gilt over it; it replaces the cloth. In the circle the painting sits at 22% behind the header. On Log, when the book in the middle of Reading now is read in a circle that wears a painting, that painting (the first such circle's) sits behind the shelf at 16%, blurred, and fades over 400 ms as the middle book changes (none under Reduce Motion's fades). Admins choose it in Create circle and in Circle info (Background); members see its name there. **Create circle** has a **Read a book / Chat only** switch under the name: Chat only hides Book and Schedule and says "A place to talk and meet. Add a book whenever you like." A chat-only circle's card says "Chat and meetups. No book yet." with no Log pill, and its header says the same (admins: "Add a book whenever you like.").

**0.9.6 (user's review, 2026-11-23): a circle is a group chat**, as in Messages or WhatsApp. Opening a circle shows its conversation: the bar holds the circle's name with "N members · tap for info" and a ⋯ button; under it, on `paper` with a `rule` hairline below, the books row (as before), the chosen book's title in `title3` with the author, a **Log** pill (or **I'm reading** in the accent), the schedule's thin bar with Day N of M and Finish by, then a pill switch on a `rule` track: the book's chat and **Circle chat**, each with its unread badge. The thread and composer fill the rest; the dial is hidden. The bar's name opens **Circle info** (the screen described below, without the Book chat and Circle chat rows). Every circle book you read is on Log's Reading now.

**Room** (built, restyle planned)
- Purpose: the book's title page and how the circle is doing.
- **Empty (no room open):** "No room open" and "Choose a room on Home."
- From top to bottom:
  1. **Admin alarm** (admins only): "{name} changed membership without admin rights." in `warning` on a warning tint.
  2. **Book shelf (0.9).** When the circle reads more than one book, or for admins, a row of its covers (34 × 48), the chosen one over a short `gilt` rule; admins end the row with a dashed "+" cover, "Add a book". Choosing a cover moves the title page, schedule, leaderboard and summary to that book. Since 0.9.2 a book with a fetched cover shows it instead of the cloth, and a book whose chat has unread messages carries a 9 pt `buckram` dot on its top corner.
  3. **Title page.**
     - A full-width header in the room's binding, with the cover (the book's real cover since 0.9.2, when this phone has fetched it), then the title in gilt Montserrat, the author in leaf and the page count.
     - A gilt rule.
     - The schedule bar: "Day 12 of 30" and "Finish by 14 Dec". Before the start it shows "Starts 2 Dec", and after the end "Schedule finished".
     - Before the book doc syncs, the cover shows its skeleton, with "Waiting for the book details to sync…".
     - **Readers (Profiles and Bloom).** Under the schedule, the members reading the chosen book: up to 5 small avatars (28 pt, each ringed in `paper`, tucked a third under the one before), then "+3", and "4 reading" in `footnote` `faded`. A member reads a book once their log of it has a session or a page. Nobody reading yet: no row.
  4. **Actions:** "I'm reading this" in the accent until the chosen book is in your library (it adds it, linked, or links your own copy, 1.1: see From your shelf under Create room), then "Log reading"; **Book chat**, the chosen book's own chat, and **Circle chat**, for everything else (0.9.2; each with its own unread count); Members ({n}), Show circle code, Invite (admins only).
     - One badge style across the app: a `buckram` pill with leaf text. Today the badge is red here and blue on Home.
  4. **Next meetup** (proposed, not in the spec, parked in `docs/IDEAS.md`): the room's next meetup, as one row with its date tile and your RSVP. Tapping it opens the meetup. Hidden when there is none.
  5. **The circle:** % read, members on schedule, minutes this week.
  6. **Leaderboard:** a segmented control for Progress, This week and Streak, and ranked rows with your row tinted.
     - "Nobody is on the board yet." shows when everyone is hidden.
  7. **Nearby now** (M5): avatars of members whose phones are linked right now, with "Nobody nearby" otherwise. A small note says sync happens when phones are near.
  8. **Details:** started, target finish, your role. Then, since 0.9.2:
     - **Get cover**, in the accent, when the book has an ISBN this phone has no cover for and Settings says Ask each time. It asks first (the internet question, "…to download this book's cover?"), then fetches every cover the circle wants. With Always allow the covers come by themselves; with Never there is no row. "You're offline…" or "Unable to reach Open Library…" show in the footer.
     - **Edit book** (admins only), which opens Add a book in edit mode.
  9. **Shown as (0.10.0):** when you have more than one profile, a **Shown as** row with the chosen profile's label and footer "This circle sees {label}." opens a `GrowSheet` profile picker ("Choose which profile {circle} sees."). Hidden when you have one profile.
  10. **Leave room.** For the last admin it is disabled, with "You're the only admin. Make someone else an admin before you can leave."

**Add a book** (0.9, admins only): Book (title, author, ISBN since 0.9.2, total pages; footer "Everyone in {circle} sees it once their phone syncs. With an ISBN, each phone can fetch the cover."), Schedule (start, target finish), Binding (the eight covers). "Add book" saves it to the circle and shows it on the title page.
- **The ISBN** (0.9.2) is optional and typed, since an admin may not hold the book: digits, dashes and X only. A wrong check digit says "That ISBN isn't right. Check it, or leave it empty." It is stored as ISBN-13.
- **Edit book** (0.9.2): the same screen titled "Edit book", filled in, with **Save**. Everyone's logs of the book stay. Total pages can't go below the furthest page anyone has logged: "Someone has already logged further than that. Total pages can't be lower than their page." 

**Members** (built)
- "Invite a friend" for admins.
- "{N} members": each row has an avatar, the name (with "(you)"), and a second line with the role, hidden state, and "Updated 5 min ago".
- **M5:** the second line becomes "Last synced 5 min ago", the newest change seen from that member, plus a "Nearby" tag when their phone is linked now.
- Admins tap a member to open the action sheet: View profile, Make admin or Make member, Hide from board or Show on board, Remove (with a confirmation). Everyone else's tap on a row opens the profile sheet; your own row opens Me (Profiles and Bloom).
- Avatars show each member's emoji on their colour, or their initials (Profiles and Bloom). Since 0.11.1 the picture is one of ten emojis, drawn by the phone's emoji font at half the circle: 📚 🦉 🐈 🌙 🔥 🌊 🍵 🌸 🚀 🎧 (`domain/profile.EMOJI`). A line symbol saved or sent before 0.11.1 shows as the nearest emoji.

**Invite a friend** (built)
- A full-screen camera with a scan frame and the line "Point the camera at the code on your friend's Me tab."
- States:
  - camera not allowed: "Camera Access" with Continue, or once refused "Camera Access Is Off" with Open Settings
  - no camera
  - sending: a spinner over the frame, which is new
  - sent: "Invite sent" and "They'll join once they accept on their phone." Today the body repeats the title.
  - a wrong code or a mesh error: shown in the panel

**Chat** (built; one per book since 0.9.2)
- **Book chat and circle chat (0.9.2).** Each of the circle's books has its own chat, titled with the book's name, and the circle has its own, titled "Circle chat". Phones on 0.9.1 or older see every message in the circle chat.
- The dial is hidden. The background becomes `leaf` like a page, unlike the paper used elsewhere.
- **Messages:**
  - Your own messages sit on `buckram` with leaf text. Others' sit on `paper`.
  - Chapter tags appear as a small italic Montserrat line over the bubble.
  - A quote shows as a gilt bar with the quoted text in `bodySerif` italic.
  - **The sender line (Profiles and Bloom).** Over the first bubble of each run from one person: a 22 pt avatar (symbol on colour, or initials), the name in `caption` `faded`, then, in the circle chat, small covers (16 × 22, `radius.xs`) of the circle's books they read, in book order, at most 3 and then "+2"; a book without a fetched cover shows its binding with the title's first letter. In a book chat, a page chip instead: "p. 120" in `caption`, with a `rule` hairline, or a faint "Not reading". Screen readers hear "Anna Petrova, reading War and Peace and Middlemarch". Tapping the line opens the profile sheet. Your own messages have no sender line, so your photo never shows in Chat.
- **Status** under your messages: Sending, Sent, Delivered, or Failed in `danger`.
- **Spoiler guard:** a hatched bubble with "From page {n}. Tap to reveal", compared with your page in that chat's book (the circle chat uses the circle's first book). A message its sender marked as a spoiler hides the same way, whatever its page, with "Spoiler. Tap to reveal" (0.9.2). Your own messages never hide. Reveals are not saved.
- **Composer (the message bar, 1.2):** one `paper` card with a `rule` hairline and a 22 pt corner, 8 pt from the thread and from the keyboard (or the home-bar inset). In it, from the top: the message being answered, the field, then a row with + (a friend's chat) or "Chapter (optional)" (a circle's), **Spoiler** and send. Spoiler is a small pill with a `rule` hairline and `faded` caption, filled in the accent with `onAccent` text when on. It turns off after each send. The send button stays faint until there is text.
  - Change: clear the chapter after sending, or keep it on purpose. See section 5.
- **Empty:** "No messages yet. Say hello to your circle." In a book chat: "No messages yet. Talk about {title} here."
- **Loading:** skeleton bubbles until the history is read from the phone.

### Log

**Log** (0.9: your library)
- **The bell (0.12.0, at the user's request: "a notification center in the home screen, a bell icon").** Log's gems are **Notifications** (a bell, carrying the count of what's waiting in the tabs' `buckram` badge), **Scan a book** (a barcode) and **Add a book** (+). Notifications is its own screen, titled "Notifications", with every notice under **Needs you** (requests, which stay until answered), **Today** and **Earlier**, each the same `leaf` card as People's "Waiting for you", newest first. Beyond People's notices it lists unread conversations ("3 new messages", or "Spoiler") and Bloom ("+15 Bloom", "Cover unlocked"). A tap opens what it is about: the person, the meetup's occurrence, the conversation, the circle, Bloom, or Review. Leaving the screen marks what needed nothing as seen, so it doesn't come back; friendships and Bloom from before 0.12.0 are never news. Empty: the bell, "Nothing waiting", "Friend requests, circle invites, meetups, messages and Bloom show here. Everything stays on this phone."
- **A notification** (`NoticeRow`, user's request 2026-12-28): every row is the same height, 56 pt. A 32 pt picture or icon in a ring of its kind's colour, the title in `headline` and one `subhead` `faded` line. One you answer has two 36 pt round buttons, a cross on `rule` and a tick on `buckram`, and can be swiped (`AnswerSwipe`). The colours are the friends bar's (book, message, request), and two of Notifications' own: meetup `#1B79C0` and Bloom `#E21277`. Round a friend's picture the ring touches the picture.
- **0.9.6 (user's review, 2026-11-23):** no bar at the top; Log scrolls the full height under the status bar, with the safe-area inset as its top padding. The bento's four tiles moved inside View more, first in it; View more fades its content in (`duration.standard`) and out (`duration.quick`) while the content below glides (`LinearTransition`), and the arrow turns over in step. A circle's glow is no longer a band over the top of the screen: it is a soft radial glow of the circle's cloth behind the middle cover only (`CoverGlow`), fading with the shelf; the book view puts the same glow behind its cover. Shelves no longer clip, so covers' shadows are whole. A fifth pile, **Reading next**, sits between Reading now and Want to read. The launch waits until the shelf's first covers and the intro's large cover have drawn, and the intro's cover layer stays up from waiting to playing, so the reading cover is never blank at the reveal.
- **1.0.0 (user's request, 2026-11-24):** the logo sits centred at the top of Log in place of a bar, `sizes.headerLogo` (40 pt) in `colors.logo`, under the safe-area inset plus `spacing.sm`, with Log's usual `spacing.lg` gap before Reading now. It scrolls with the page. **0.15.0 (user's request), an Easter egg:** three taps on it, each within 600 ms of the last, give a soft tap and fade in "Stoddle" in `ceremonySmall`, `ink`, centred under the logo for 2 s. It floats over the heading's row, so nothing moves; with Reduce Motion it appears and goes without a fade. The logo's tap area is 44 pt; screen readers hear only the logo. **0.11.0 (user's request): Log is more compact**: the logo is 30 pt (`sizes.headerLogoCompact`), sections are `spacing.md` apart instead of `spacing.lg`, History sits `spacing.sm` under the tiles, and the details tiles are padded `spacing.row` (12) instead of 16.
- **1.1 (user's requests, 2026-12-19):** Reading now is the main shelf, so its heading is `heading` after a 14 pt icon, and the other shelves' are `headingSmall` after a 12 pt one. Headings are `ink`, counts `faded`, and each icon has the shelf's own colour (`ShelfHeading`): Reading now an open book in `buckram`, Reading next a clock in `gilt`, Want to read a bookmark in `bloom`, Finished a tick in `success`, Didn't finish a pause in `danger`, Lent the lending icon in `warning`. Reading now's book title is `bookTitle`, the other shelves' `bookTitleSmall`; Circles' strips keep `title3`. Reading now is tighter from the logo to the bend: `spacing.sm` between its parts, and 8 pt under its covers for the side ones to drop into (`shelfFoot`; 16 pt on the other shelves, Circles' too). View more is still tapped across 44 pt.
- **Empty** (the first screen after onboarding; 1.2, user-approved pictures 2026-12-26): "Nothing on your shelf yet", then a card on `leaf` with three drawn 3D books, "Start with books picked for you", a line on where they come from, and a filled **Add Stoddle picks**. Under it, "Or start with your own", **Scan your first book** and **Import your books** (tinted), and Or type one in. The three books are drawn for Stoddle, as covers can't be bundled.
- **Add Stoddle picks menu** (1.2): three drawn books fanned beside the title, where the books come from, the two places as choices with round marks, a filled **Add them**, and Not now.
- **Stoddle picks shelf** (1.2): under Reading next, with See all past ten. A pick wears its tabs like an owned 3D book. Its view has the **Stoddle pick** tag, and **Start reading**. A tap anywhere on its 3D book opens it.
- **Books at their own size** (2026-12-31, user-approved mock-up). A cover is never cut: it has its book's shape.
  - **How tall:** a book is drawn by half as much smaller or larger as it really is next to an ordinary paperback, 19.8 cm (the user chose this, Softer, over the whole difference), from 0.9 to 1.18 times the usual cover. With no size known it is the usual height, in its picture's shape. A cloth binding keeps the usual shape.
  - **How broad:** at most 1.25 times the usual height, and 224 pt for the large cover. A broader book is drawn lower.
  - **Where:** real size on Shelf, circle shelves, Me's shelves, a book's page, Log reading and their flights. In lists, menus and Me's Favourites only the shape: the cover is whole inside the usual room, so titles stay in line. The sizes below are an ordinary book's.
  - **Shelves:** books stand on one line, 18 pt between every two. A shelf is as tall as its tallest book.
  - **A book's page:** the gap above the book is always the same, and what is under it moves up to a lower one, smoothly as you turn to another cover.
  - **In 3D** a book has the same shape as its flat cover. Its pages still open at the usual shape, so what is on them stays true.
- From top to bottom (0.9.3):
  1. **Reading now:** a shelf of the books you're reading as 88 × 128 covers (0.9.2, wider than the other piles' 72 × 104) with their titles in gilt (or the book's real cover, whole, with the spine hairline and no gilt title), on a gentle curve, the middle one over a `gilt` rule, ending in a dashed "+" cover, "Add a book". It snaps a cover into the middle with a firmer tap than the other shelves (`impactHeavy`, 0.9.2). Under the middle cover, a 3 pt progress bar in the book's binding, as wide as the cover; it fades out with the title while the shelf moves and returns once the next book lands (0.15.0). Tapping a side cover springs it to the middle with a small pop (1.08×); tapping the middle cover opens the book view. Holding any cover for 350 ms opens its **Edit menu** (below). **Swipes** (0.9.2): drag the middle cover down to log (Log reading; with no page count it opens Edit book instead), up to open View more, and up again to close it (2026-11-24; screen readers hear View less when it is open). The cover follows the thumb a little and springs back; a mostly-sideways drag still turns the shelf. Until the first swipe, a ↓ arrow with "Log" and a ↑ arrow with "More" (14 pt icons and `caption` `faded`, 2026-11-21) sit under the bar. Screen readers get both as actions.
  2. **The book's heading and bento** (2026-11-21, at the user's request): the title in `title2` on one centred line; a title too long for it scrolls slowly to its end (30 pt/s, 1.6 s rest at each end) and back, over and over (`Marquee`; with Reduce Motion it is cut off with an ellipsis). The author in `subhead` `faded` on the line under it. Under them, how far you are through the book: a 6 pt progress line in the book's binding, edge to edge, with "120 / 320" in `footnote` tabular `faded` at its right end ("Page count not known yet" without one). The heading follows the shelf's weight: as the middle cover leaves, the title, author and line fade out (gone a quarter of the way to the next cover, ease-in) and drop 4 pt; the next book's arrive only once it has landed and been chosen, fading in over `duration.standard` (cubic out), so the words never swap in view. Then a 2 × 2 bento of small `leaf` tiles (`radius.md`, 8 pt apart, `spacing.sm` padding, at least `sizes.bentoTile` (64 pt) tall): **Last read** ("Today", "Yesterday", "3 days ago", a date from a week on, or "Not yet" in `faded`; the timer or Add the page count sit under it), **Published** ("Faber · 1989", or "Details not fetched" in `faded`; never cut off, however long the name), **Started** (or **Pile** off the Reading pile) and **Counts in**: a 28 pt round badge for each circle, filled with its cloth and a `gilt` hairline rim, with the circle's monogram (the first letters of its first two words) in `caption` semibold `onBinding`; tapping one opens the circle. "Only this phone" when it counts in none. Labels in `caption` caps `faded`, values in `headline`. **A circle's glow** (2026-11-21): while the middle Reading-now book counts in a circle, a faint glow of that circle's cloth lies over the top third of the screen (16% at the top in light, 28% in dark, fading to nothing), fixed while Log scrolls; it fades out and in with the heading as the shelf turns, so it changes colour unseen. The first circle a book was added to gives the colour. **View more** (a ↓ chevron in the accent, centred under the bento, turned up in the same place as **View less** when open, with a second one after the details (user's request, 2026-12-27); screen readers hear "Show more" and "Show less") opens **Your rating**, **ISBN**, **Counts in** by name, **Subjects** and **About the book** (three lines, then "Read all"), then on Log the stats grids, **History** and **Earlier reads** (below); it reads **View less** when open.
  3. **The timer pill** (0.9.3), only while a timer exists: a `leaf` pill with a `rule` border, the pulsing `gilt` dot and "Timer 12:03" (with the book's title when it is another book, and "· paused" when paused). Tapping it opens Log reading for that book.
  4. (0.9.2, at the user's request) **No buttons of Log's own:** swipe the Reading now cover down to log, and hold a cover (or use the dial's gems) for the Edit menu. **Your rating** (Finished) or **Why you stopped** (Didn't finish) stay as a row that shows it and changes it. Then **the bend**: a `rule` hairline edge to edge that dips 10 pt in the middle like the shelf (`shelfBend`), closing Reading now, so the top of **Want to read** shows on the first screen. Since 1.2 a shadow falls 16 pt under it along the same curve (`bendShade`, `shelfBend.strength`: 18% at the line in light, 55% in dark, fading to nothing), and a circle's painting behind Reading now runs crisp to both sides of the screen and is cut off along this line, with no fades (user's request, 2026-12-23).
     **A book on your shelf twice** (1.1): while there is one, a row in a group under the bend, "“Dune” is on your shelf twice" over "Merge the two copies", with a chevron; one double at a time. Its sheet is "Merge the two copies?", or "Are these the same book?" with both page counts and the merged one when they differ: what is kept, that it can't be undone, and the circles that get the sessions. **Merge**, **Keep Both** (never offered again), Cancel. If it fails, the group's footer says so in `danger`.
  5. **History** of the chosen book (inside View more since 0.9.2): "Pages 30–58", then "28 minutes" and "12 Nov, 19:30". Tap one to edit. **Earlier reads** follow, also inside View more. Since 1.1 the book view shows the same History at its foot, once the book has a session.
  6. (1.0.0) The rows Mark as finished, Edit book, Move to… and Remove from library are gone from Log: they live in the Edit menu.
  7. **Want to read**, **Finished** and **Didn't finish** (0.9.3): all three the same size (72 × 104 covers, the same band height, 0.9.2), each a shelf like Reading now under its header ("Finished · 12"), up to ten covers, ending in a dashed cover with a › chevron and the pile's count ("12") when there are more (2026-11-21; screen readers hear "See all 12"). A pile's shelf starts on its middle book, so one book sits alone in the middle and three sit centred as a group. Under each shelf, the middle book's title in `title3`, centred on one line, scrolling when it is too long (2026-11-21), fading out and in with the shelf like Reading now's heading, and its author in `footnote` `faded`, nothing else (finish dates, ratings and reasons stay in the book view and See all). The `gilt` bar under the middle book is 12 pt below it here and 6 pt on Reading now (`shelfMark`), clear of the tabs, strips and notes at a book's foot (user's request, 2026-12-27).
- **View more** (0.9.3, the stats moved here at the user's request): after the book's own tiles, two grids of `leaf` tiles under `footnote` headers. **This book** (books you're reading or have read): Speed, Words per minute, Pace, Projected finish, two to a row ("Not enough yet" in `faded`). **Your reading**: This week and Streak, then a wide **Goals** tile (1.2): a row for each goal that is set ("Books in 2027", "7 of 24", a tick once reached) over a progress bar, or "Set a reading goal" in the accent with "7 books finished in 2027"; a tap opens the goals questions, then a wide **Minutes per week, every book** tile with the 8-bar chart. Log no longer lists these below Log reading.
- **The Log intro** (removed in 0.11.1 at the user's request: the launch waits for Reading now's covers to load and shows them in place; what follows is history) (1.0.0, at the user's request; replaces the 0.9.3 settle, lean and hint): once a launch, the moment the launch layer starts to fade (not once it has gone, 2026-11-24, so the shelf never shows without its middle cover), the middle Reading-now cover starts filling the screen (the largest 180 × 264-shaped rect that fits, centred) and slides and shrinks into its place on the shelf over 700 ms (cubic out). Its place is measured while the launch layer is still up, so the cover appears in the same frame the intro starts. Its shelf cover stays hidden until it lands. Nothing else moves: no lean, no hint. "Intro animations" in Settings turns it off; with Reduce Motion it doesn't play.
- **The Edit menu** (1.0.0, at the user's request; replaces the action circles of 0.9.3): the action sheet, titled with the book's title. **Since 1.2** (user-approved pictures, 2026-12-25) it is a list: the book's cover (`coverSizes.menu`, 92 × 135) stands out of the box at its left, beside the title on up to two lines and the author; then 48 pt rows with a 21 pt `buckram` icon and `ink` words. A hairline parts reading, the book, and Remove from shelf. In `faded` at the right, Change page says "120 of 408", Move to the shelf it is on, Your rating the rating. Every other pop-up menu looks so too (**Menus**, below); questions keep the centred sheet. Its choices: **Log Reading**, **Change Page…** (1.1: a prompt for the page you're on, from 0 to the page count) and **Mark as Finished** on the Reading pile; **Start Reading** or **Read It Again** off it; **Your Rating** (Finished), **Why You Stopped** (Didn't finish); in the book view **Share with Circle…**; then **Edit Book**, **Move To…**, **Add to List…** (0.10.0: a sheet of your lists, a ✓ before each the book is on, choosing one puts it on or takes it off, and **New List…**, which asks for a name of 1 to 40 characters in the same centred prompt as the page count and puts the book on it), **Mark as Owned** or **Not Owned**, and **Remove from Library** in `danger`; **Cancel** on its own below. A choice that opens a sheet waits for the menu to close (350 ms). Opened by Edit on Log, Edit in the book view, and holding a cover on any shelf.
- **Edit book, from the Edit menu** (1.2, user-approved picture, 2026-12-26): the cover (`coverSizes.title`, 72 × 104) stands at the left, with the title (`headline`, up to three lines), the author (`subhead`, `faded`) and **Change cover** at its right. Both follow what is typed below, and an empty one leaves no gap. A borrowed book has its note in place of Change cover. From 1.6 times the usual text size the words go under the cover, centred.
- **Menus** (1.2, user-approved pictures 2026-12-26): all 17 pop-up menus are the Edit menu's list (`ActionSheet` with a `top`; its pictures come from `features/menuTop.tsx`). The title says what the menu does ("Move to", "Lists") and the `faded` line whose it is. The picture rises out of the box: a book's cover, a person's or circle's picture (`sizes.menuPerson`, 96), a list's first three covers in a fan, or a dashed empty cover when there is none. A `CheckIcon` at the right marks what is chosen now. A longer message goes under the title, in the part that scrolls, so large text never cuts it. A long list scrolls and fades at its foot, with **New list…** and Cancel staying in place. Red choices are last, in a group of their own.
- **`StageBar`** (1.2): a bar with a stop for each stage, the current one's name in `headline` over it, the first and last names at its ends in `subhead`, and a 28 pt white thumb. A slide or a tap goes to the nearest stop with a tick, and saves as the finger lifts. A screen reader adjusts it. The Condition menu closes with **Done**.
- **Tabs, strips and notes** stick out of your own books' covers wherever they are drawn (`MyCover`), menus included, by Shelf's rule: a book you own, or have borrowed, that wears its copy's cover.

**The book view** (0.9.3)
- **The way in** (0.9.3, at the user's request): it opens over Log. The cover you tapped grows out of its place on the shelf into the large cover (460 ms, cubic out), while the `paper` page fades in behind it (260 ms); the title, Edit and tiles fade in 180 ms later. Nothing else comes out (1.0.0). From a See all row, which has no cover to grow from, the cover grows from 0.85× in place. **The way out**, by the Back arrow, Android's back, or a choice that leaves: the page fades and the cover flies back to its shelf (380 ms). With Reduce Motion both ways only fade.
- The round **Back** arrow at the top left (`BackBar`), floating over the page; no bar or title.
- **The cover:** 180 × 264, the gilt title set in `title3` on a cloth cover. A finger tilts it up to 14° toward the finger (it springs back on lift); a tap shows it full size (below). With Reduce Motion it doesn't tilt. Nothing floats round it (1.0.0). The opened cover stays centred, at a set height in the top half, and other editions load in behind it. Opening never shows anything loading (0.11.0): the cover and editions are drawn unseen under the flying cover (at 0.01) so they don't pop in as it lands, the flying cover has no shadow, and the cover's colours are read only once it has landed (Log reads the middle book's while it rests).
- **The cover full size** (0.9.2, at the user's request; replaces the 1.35× zoom; 0.9.7: the dial and the book's gems step away while it shows, a soft radial glow of the cover's main colour sits behind it (`CoverGlow`), and the 14° tilt lives here only, with the book view's cover taking taps alone): tapping the cover (the one in the middle of the carousel, or the single cover) shows it on its own to admire: the page turns `paper` and the cover grows out of its place into the largest cover of its shape that fits the screen with 16 pt margins, below the top inset and clear of the dial and the book's gems round it (`fitCover` in `domain/coverFlight`). It grows over 250 ms (the motion kit's `standard`, cubic out), drawn at its large size and scaled, so a cloth cover's gilt title scales with it. A tap anywhere, a swipe down, or Android's back puts it back the same way (exits about 20% quicker). Since 0.11.0 it leans as the phone turns, as well as under a finger (`useCoverLean`, rule in `domain/tilt`: 0.6° of lean per degree the phone turns from how it is held, 0.08° per point dragged, up to 10°; the resting angle follows the phone slowly, so held still the cover lies flat), and it has no native shadow, which flickered while it leaned. With Reduce Motion it only fades. A screen reader hears "{title}, cover, full size", a button that puts it back.
- The title in `title2` on one line (scrolling when too long) and the author under it, centred, then the progress line with "120 / 320" (2026-11-21). The book view's tiles put **Last read** where **Page** was. When the book counts in a circle, that circle's glow lies over the top of the page. Since 1.0.0 the title has no Edit button: Edit is a gem round the dial (below), and opens the Edit menu (section "Log"), with **Get details** and **Other covers** in it. Nothing goes online until one is chosen, and then only as the Internet setting allows (the ask names what is sent). Notes under the title in `footnote`: "Looking up its details…", "Looking for covers…", "You're offline…", "Open Library doesn't know this book.", "Couldn't reach Open Library.", "The new cover is on."
- **The book's gems round the dial** (1.0.0, at the user's request): whenever the book view is open, the nav dial is there at the bottom and the book's own gems rest round it on the tabs' arc, the same 52 pt round gems, rimmed in the cover's main colours: **+** (Log reading, on every pile since 1.1), **Edit** (the Edit menu) and **Move** (Move to…). **The details gem** (0.10.0, at the user's request): a fourth gem, there only while the book's details or editions list are missing. Its icon is a down arrow into a tray: still while they **will download** (offline, or waiting for you to allow the lookup; a tap looks them up, asking first when the Internet setting says Ask each time), the arrow dropping into the tray again and again (450 ms) while they **download**, a cross over the tray when the last try **failed** (a tap tries again), and a tick for 1.2 s once they are in, then the gem goes. Since 0.11.0 (at the user's request) it also shows when something is wrong with the book's cover: a slashed arrow while Internet lookups are set to Never ("Internet lookups are off"; a tap offers Photograph cover or Settings), and a cover outline with a question mark when the lookup found no cover anywhere for the book, worn or among its editions ("Couldn't find a cover for this book. Add one"). That tap opens a sheet: Photograph the cover, Choose a photo (both cropped to a 600 × 900 portrait, kept on this phone and worn at once), or Find it by title (Edit book's title search). A title search that finds nothing by that title and author searches the title alone, and those results end "same title, check the author". Reduce Motion: the arrow stays still. Since 0.15.0 they rest on the dial's nearer arc for 5 s, and holding or opening the dial puts them on the outer ring above the tabs (section 2, "Secondary nav on its own ring"). The book view opens inside Log's stack (a contained transparent modal, 0.9.2), so on iPhone the dial stays drawn over it; until 0.9.2 it was a full-screen native modal there, which covered the dial and its gems.
- **Unlocking (0.9.7, at the user's request; replaces the 2 s hold):** three taps on the locked card. Each knocks it (a shake that grows), plays a firmer haptic, fills a third of its `gilt` ring and draws more `faded` cracks out from the lock; the caption says "Tap 2 more times", then "Once more". The third bursts it: the card swells 12% and fades as a `gilt` glow spreads round it (`duration.standard`), then the reveal plays with its confetti. Left 2 s, the cracks heal and nothing is spent. There is no Better odds switch: every unlock costs 20 Bloom.
- **A book's covers (1.2; pictures approved 2026-12-27; replaces the row of covers and the sealed card).** In the middle, the 3D book or the cover the book wears. On its left, the other covers in a stack 62 pt wide, each turned a little under the one before, three seen at most, with "3 covers" under them. On its right, a dashed plus of the same size with "20 Bloom" under it, or "Not enough Bloom yet" and a link, "How to earn"; it is there while the book has an edition left to open. No gradient.
  - **Your own copy is never in the stack** (user, 2026-12-27). While the book wears another cover, the copy stands by itself in 3D on the left of it, "Your copy" under it, and the stack is beyond it, coming in from the screen's edge, with "2 more covers". While the book wears its copy's cover, the 3D book is in the middle and only the other covers are on its left.
  - **A tap on the stack, or a swipe, opens it out** into a row to turn through, and its label and the plus leave by the edges. Under the cover in the middle: its year and publisher, "Opened 3 Dec 2026", and **Use this cover** with a tick. Turning back to the book's own cover, on the right, gathers them again. A cover that goes on stays in the middle while the old one joins the stack.
- **Opening a cover (1.2; replaces the cover pull): peel it off.** The plus gives one cover, with nothing to choose. The paper fades in, the book's flat cover flies to the middle and grows to 1.25 times, and the page says "Finding a cover" with a bar while one is downloaded. Your Bloom is at the top right. Then the lower right corner lifts: "Peel the corner". A drag anywhere on the cover rolls it back over itself, felt firmer as it goes; let go past 42% of the way, or flicked, it leaves the screen, and earlier it lies down again. A tap peels it by itself (1.3 s). The 20 Bloom go at the first pull.
  - **Then:** "Your new cover", its year, publisher and pages, **Use this cover** and **Keep the old one**, coming up from below. The cover flies back to the book, or to the stack when the old one is kept.
  - **When it doesn't load:** "The cover didn't load", why, "No Bloom was spent." and **Try again**.
  - **Only the flat cover peels.** A 3D book is always a copy the reader owns and photographed, so an opened cover never goes on one (user, 2026-12-27): the book is flat while it wears it, and the round button puts the copy's own cover back.
  - Reduce Motion: no flight, and the old cover leaves quickly.

**This book's story** (1.1, F15), above **This book** once the book has a session: a wide `leaf` tile.
- **The chart**, 140 pt high: the page you were on as a 2 pt accent line from the first sitting of this read to today (or to the last sitting, for a book you aren't reading). `rule` hairlines mark page 0 and the last page. Each sitting is a dot, hollow when you said how it felt, with a small ribbon over it when you kept a quote; a key under the chart explains the marks that are there. Past 30 sittings, plain dots are left out. A page you moved back shows as a drop.
- **The days you may finish in** are a `buckramSoft` band after Today. It never gets more room than the days already read, so a far-off finish is left to the words: "You may finish between 4 Jan and 19 Jan 2027.", or "… or later" when the later date is over a year away.
- **Picking a sitting:** tap or slide sideways, with a tick at each; it starts on the latest. Under the chart: "12 Dec · pages 310–352 · 50 min · Gripped", then its quotes in `bodySerif`. A screen reader steps through the sittings with its adjust gesture.
- One session in this read: "Not enough yet".

**Owned** (0.11.0, at the user's request): a book you scanned is owned, and so is one whose cover you photographed with the camera; any other can be marked in its Edit menu (**Mark as owned** / **Not owned**). The book view shows a small `gilt`-outlined **Owned** tag under the author, and See all's rows start their line with "Owned ·". Owning stays on this phone.

**Your copy** (1.2, F27; mock-up approved 2026-12-24)
- **The round button:** 50 pt with a 2 pt `gilt` rim, 21 pt out over the top right corner of the cover in the middle (`copyButton`). It shows the top of your copy's cover. It is there on every cover but the copy's own, in the stack's row too. A tap puts the copy's cover on.
- **A photo missing** (user's rule, 2026-12-26): a 22 pt `buckram` camera on the round button's lower right (`copyCamera`). With the copy's cover on, a 44 pt `leaf` button with a `gilt` rim and a camera beside the 3D book's top right corner (`missingMark`), out from it, so it is on neither the book nor a tab. It stays still while the book turns. Its menu is titled with what is missing, "Spine and back missing".
- **With the copy's cover on** there is no button. A tap opens Your copy; other covers still open full size.
- **The page:** its own bar with Back and "Your copy"; the 3D book, title, and author with the page count; three `leaf` tiles with the number of Quotes, Words and Pages, friends' counted too, and under them "2 quotes and 1 word are pages in the book"; then **Where it came from** (a note, and Condition: New, Like new, Good, A little worn, Well read, slid along a `StageBar`) with the footer "Where it came from stays on this phone. Condition goes along when you lend the book."
- **Photographing a side, or any book's cover** (mock-up approved 2026-12-24; `scan/PhotographBook.tsx`):
  - **Camera:** a 3:4 picture with a frame: a dashed rectangle in `onCamera`, 14 pt dashes 10 pt apart (user's request 2026-12-27), the rest dimmed (`cornerPaints.dim`). A cover's frame is 180:264; a spine's is as wide as the page count suggests, 28 pt at least. Under it one line of what to do, then Photos, the shutter and Skip (not for the front). Front, Spine and Back are tabs, with ✓ once done; a book's cover alone has none.
  - **Corners:** a round handle 19 pt outside each corner, `held` for the one moved last, and four small squares, each its corner at 4×. A handle moves its corner with the finger, with a 124 pt close-up on the other side; in a square the picture moves under the cross at a quarter of the speed. "Check the corners. Drag any that are off." when the app found them, "Drag each corner onto the book’s own." when they wait on the frame. Reset shows once one has moved. Each square is an adjustable element for a screen reader, with Move Left, Right, Up and Down.
  - **Together:** back, spine and front side by side at their own shapes, up to 250 pt tall. A tap on one goes back to its corners, or to the camera when its photo is gone.
- **Edit book** (1.2, also **Edit** on Your copy): **Cover** (the one on the book, its others, the plus, a photo), **Details** (title, author, pages, ISBN, Open Library ID, Look up details again), **Your copy** (three `leaf` tiles for Front, Spine and Back, Photograph my copy, I own this copy, Condition, Where it came from), **Your reading** (Page, Rating or Why you stopped, Lists), and Remove from shelf.
- **Picking:** a tap on Quotes or Words opens its list with ticks (`TickRow`); what friends left has a group for each. A tap on Pages opens the book at the reader's first page.
- **The 3D book** is on the book view and on Your copy. Under it on the book view: "Drag to turn it. Tap the pages to open it." A tap within 10 pt of the page edges opens the book; anywhere else on it opens Your copy. The full-size cover never opens from a 3D book. On Your copy a tap anywhere opens it. A screen reader gets **Open the Pages**.
- **Opened** (`log/InsideCopy.tsx`): over the page, dial away, bar "Inside your copy" with Back. The book comes to the middle in 750 ms as its cover opens over 1,050 ms, at 1.5 times its size on a screen 360 pt wide, with room at the right for a tab (`openBook`). A page turns in 620 ms: with a drag (55 pt turns it), a tap (the left 40% turns back) or the arrows in the capsule under it, which says whose page it is. Closing lays the pages back, shuts the cover and returns the book to its place.
- **Your own pages** (F24): + in the bar, or **Add a page** on the empty page, offers Blank page, Photo of a page and Scan the text, each with a line on what it is for, and each opens in Making a page, below. On one of your own, **Edit page** and **Delete** stand over the capsule; after deleting, "Page deleted" with Undo for 5 s. The book turns to a page that was added. Printed words are EB Garamond Italic, handwriting is Caveat, as large as fits the page from 17 pt down to 4.5; the editor never goes under 9 and scrolls instead. What is stuck on reaches up to 21 pt past the paper, and is behind the paper seen from the back.
- **Drawing** (`log/DrawOnPage.tsx`, `DrawTools.tsx`): under the page, **Write | Draw** (**Move | Draw** on a photo). With Draw a capsule holds the pen, the highlighter and the eraser, then four colours: `pens`, or `highlighters`. **Add to page** is hidden while drawing, so nothing can be added or moved then. A stroke ends at the paper's edge. Undo and Redo in the bar are the drawing's then.
- **What sticks out of the closed book** sits at the depth of its page, on the 3D book, in its flight and on Shelf: tabs, strips, and the part of a sticky note that hangs over the page's edge, in its own shape and colour. A note inside its page, or over the hinge, stays hidden. They show only on a book you own while it wears its own copy's cover, the one that is 3D: with another cover on, nothing sticks out anywhere (user's rule).
- **The faint light** (`domain/coverLight.ts`, `CoverGlow`): behind a book you own on Reading now, a soft round glow of its cover's colour, strongest at the book and gone within 1.5 times its size.
- **Borrowed and Lent (1.2).** Borrowed sits just above Lent at the end of Shelf: title, then "From Jonah" or "Going back to Jonah". A copy you lend is on Lent alone, and back on its own shelf when it is home. A borrowed book also stays on Reading now, with a gilt badge, "Jonah's copy", under the author. Its view is the lender's 3D copy, with no carousel and no cover choices.
- **What came back (1.2)** opens after I have it back: the cover, "Back from Ana today", pages three across and a list of the rest, all ticked. A dashed tile stands for a page on its way. The button is "✓ Put all 5 in the book"; with something unticked an alert names what will be deleted.
- **A draft (1.2)** has "Draft" in `gilt` beside "Your page", "Only on this phone" under it, and ✓ Put in the book before Edit page and Delete. It has no number until it is put in, and the button opens the last step of Making a page, where that is chosen. Draft quotes are a group of their own over the list, each with a round tick.
- **Lending** (`features/loans`): the form shows the book, **Back by** (its choices open under it), **Goes with the book** (cover, spine and back, with their size) and **Add more, if you like**: Pages you added, Quotes and Words ("2 of 3" and a size, or "None") and the switch What earlier readers left. Then the size in all and about how long, and **Offer it to Jonah**. Pages are chosen from small pictures of themselves, two across. An offer opens as a menu with the date, the size and **Accept**. Give back has Your pages, the switches, and Later readers.
- **The waiting screen** (`TransferPage`): you on the left, your friend on the right, a dotted way between them, and the book as far along it as it is. Under it "Stay near Jonah", a large bar with "160 of 285 KB" and the time left, and on the sender's phone each part. Out of reach the way turns grey. At the end, what each phone knows, with a tick and the time. **Carry on reading** leaves it.
- **The ring** (`TransferSign`): a capsule under the status bar with the friend's picture in a ring that fills; after five seconds only the ring stays. A tap opens the waiting screen. For a circle catching up it turns, says with whom, and gives no amount.
- **A borrowed copy** (`log/LentCopyScreen.tsx`): the lent book in 3D with **Open the book**. The owner's pages have no buttons under them; your own do.
- **Making a page** (`log/PageEditor.tsx`, pictures approved 2026-12-27): the same five steps however it starts, with the step's name in the bar and five dots under it. The page is the same size and in the same place in each; on a short phone it is smaller. A photo starts at Draw.
  - **Write:** the tick (60 pt, `buckram`) at the right, over the page and 24 pt clear of the keyboard. Undo and Redo are in the bar.
  - **Draw:** the pens and colours under the page. **Skip**, as wide as the screen, until something is drawn; then the tick in the middle.
  - **Stickers:** the page shrinks into the bottom left corner in 650 ms (`PAGE_TUCKS_MS`), 72 pt wide and leaning 6°, while the stationery comes in from the right and fills the screen. **Skip**, or **Done** once something is on the page, is in the bar. **Add to page** brings the page up again with what was picked, and the stationery leaves to the right; under it **Add more** and **Done**. A tap on the page in the corner brings it up too, to move what is on it.
  - **Your page:** the page whole, and **Next**.
  - **Where does it go?** The reader's own book slides in from the left, open, and the page flies onto it in 800 ms (`PAGE_LANDS_MS`). The list comes up from below: **At the front**, **On a page**, **At the back**. On a page has a small wheel (`NumberWheel`, `small`) with one number over the chosen one and one under it; a tap on it is a field with a number keyboard and a tick beside it, and the book gets smaller to make room. Then ✓ **Put in the book**, or **Done** for a page already in it.
  - With Reduce Motion everything is in its place at once.
  - **A new piece** comes in from off the top right, half as large again and turned 34°, in 700 ms (`PIECE_FLIES_MS`), then settles (`pop`) with a knock. Held, it is 7% larger. "Drag it where you like" shows over the page's top margin the first time on a phone. With Reduce Motion it is there at once.
  - **A tap on something** brings out **Take off**, with **Write** before it on a note: over it, or under it near the top, and never past the screen.
- **Writing on a sticky note** (`log/NoteEditor.tsx`): it grows from its place in 420 ms (`NOTE_GROWS_MS`) to fill the width, and goes back the same way. Type, pen, highlighter and eraser in one row, the colours under them. While typing, the tools and the tick share a row, so both fit over the keyboard. Words are in the page's handwriting and shrink to fit the part of the shape that holds them (`NOTE_WORDS`).
- **Stationery store** (`log/StationeryStore.tsx`, the Stickers step of a page being made, under its bar): the snap pouch and the see-through bag side by side on paper, turned with a drag and opened with a tap or **Open** in 900 ms (`PACKAGE_MS`). The 18 colours come out in an arc over the open package; the one in front is named and felt as it passes. From the top: the 8 note shapes, the name, Sticky notes or Page tabs, Normal, Neon or Glitter, and **Add to page**. They stand on the bottom of a space that keeps its height, so nothing moves when the shapes go. Another finish shows the same colour at once, in the same place (neon pink, glitter rose). Back closes the package, then goes back a step. With Reduce Motion a package is open or closed at once.
- **Its pages** (`ui/bookPages.ts`, `domain/copyPages.ts`): Where it came from in `pen` italics with the condition; then each borrower's quotes (a `marker` line), words (underlined in `pen`) and thoughts in page order, then what has no page; then "What the next reader leaves goes here." A long text goes on over more pages. Reduce Motion: the open book and each page fade in.

**Suggest a book** (F18, pictures approved 2026-12-30).
- **The plus:** the dashed cover after a circle's books, on its chat and its page, is there for members too, as "Suggest a book".
- **Suggested books** (`SuggestedBooks`), on the circle's page between the readers and Log reading. A row each: the cover at `list` size, title, author, "18 Jan to 31 Jan, 127 pages", then the suggester's picture at 24 pt and "Suggested by Jonah". Under it, right-aligned pills: **Decline**, **Change first** and **Add** (filled) for an admin, **Withdraw** for your own. A declined one says "Not added this time" with **Remove**. From text size 130% the pills stand under each other, the main one first. "See Jonah's copy in 3D" shows when their photos came with it.
- **The form** is Add a book without the binding. A book picked from your shelf stands at the top (`SuggestedLook`): your own copy in 3D with "Drag to turn it", or its flat cover, then **Choose another from your shelf** and **Type a book in instead**. **Change first** opens it filled in, with "Suggested by Jonah. Change what you like, then add it."
- **Three waiting:** the plus opens "You have three books waiting" and **Back to the circle** instead.
- **In Notifications:** the title, "Suggested by Jonah", the ring in the book colour, and the cross and tick. The tick is said as Add.

**Share with circle** (0.11.0, at the user's request): in the Edit menu of a book read in a circle. A sheet lists what can go: the cover you wear, when it is an unlocked edition (its Open Library id), and each quote and thought from your sessions, as checkboxes; then **Share with {circle}** for each circle the book counts in. Its note: "Everyone in the circle keeps what you share, even if you leave. Photos you took stay on this phone." Circle info lists what members shared about the chosen book under **Shared with the circle**: quotes in quotation marks, thoughts as written, each with who shared it and the page. A shared cover becomes the circle book's cover on every phone, fetched by its id as the Internet setting allows.

**Other covers** (1.0.0, at the user's request): a dozen covers picked at random from all the book's editions on Open Library, ones not shown yet this launch, one at a time. Each turns over (a 420 ms flip from its back, growing from 0.85×) with a firm tap as it arrives, with "Cover 2 of 12" under it, then **Use this cover**, **Next cover** (or, after the twelfth, **More covers**, the next random dozen) and **Done**. When every cover has been shown it starts over. The book's own cover stays until **Use this cover**.
- **The details tiles**, opened, with the **This book** grid in View more.

**Adding a book** (1.2, user-approved pictures 2026-12-26)
- **The plus** opens a menu, "Add a book", under a dashed cover with a plus: **Type it in** opens Search, **Scan it** opens the scanner.
- **The shelf menu** (`log/ShelfMenu.tsx`): the book's cover standing out of it, then Reading now, Reading next, Want to read, Finished and Didn't finish, each with its symbol. A tap on a shelf is the choice; there is no second button. Move to, Search's preview, the form and a scanned book share it.
- **A scanned book** (`log/ScannedBookScreen.tsx`, titled Found it, then Your copy): its cover at the menu's size beside its title, author and pages; **Photograph your copy** with a dashed place for each side in its own shape; **Photograph it** and, under it in words only, **Skip for now**. With a photo taken, **Add to my shelf** takes their place. The buttons rest at the foot of a tall screen and follow the rest on a short one. A book already on the shelf says so first.
- **The shelf is the last step** and saves everything. Reading now asks for the page count when it isn't known. Going back with photos taken asks first.
- **Added to Reading now:** the book, in 3D when its front was photographed, with **Open the book** and **Scan another**, whose menu ticks the same shelf.

**Add a book** (0.9), the form
- A cover preview in the title's binding, or the real cover when the lookup found one.
- **ISBN:** locked. With no scan, an accent row "Scan the barcode" and the footer "Optional. The ISBN can only come from the barcode, so scan it to add one." After a scan, the printed ISBN with "Scanned" and a footer saying where the details came from.
- **Book:** title, author, total pages. "Add to my shelf" opens the shelf menu (1.2); only Reading now needs the page count. For a scanned book it is **Next**, to its photos.
- **Find online** (1.2): opens Search with the title and author typed so far. Not for a scanned book, or with lookups set to Never.
- A footnote: "Your library stays on this phone. A book only reaches a circle when you start reading one of that circle's books."

**Search** (1.2, F25; mock-up approved 2026-12-23)
- **The field:** a `leaf` field with the magnifier, "Title, author or ISBN", × to clear, and a Search button beside it, which drops under the field at the largest text sizes. The keyboard's key says Search too.
- **On your shelf** shows as you type: five books, then "Show all 12". Each row has the cover (56 × 84), title, author, and its shelf, with the page for a book on Reading now.
- **From Open Library** comes after Search: the same rows with "1969 · 279 pages", and "On your shelf" in `buckram` on one you have. Five placeholder rows stand in while five books load, and each cover takes the place of its own placeholder as it comes. A book with no cover shows its binding. If the words in the field have changed since, the heading says what the results are for.
- **Under the list:** the next five loading, "The next books didn't come" with Try again, a tinted **Show more** after every 20 books, or at 100 books "Try a more exact title."
- **Other states:** "Find any book" with nothing typed, "No books found", "You're offline" with Try again, and "Internet lookups are off" with Open Settings, all three with **Fill it in yourself**, which opens the form with the words typed as its title. Your shelf still works in all of them.
- **The preview** (titled Book): the cover at 180 × 264, title, author, year and pages; **Add to my shelf**, which opens the shelf menu; then About this book. Once added it says where, with **Open my copy**. A book without its author, or without pages for Reading now, says so and opens Add a book filled in.

**Scan a page** (1.1, F12; mock-up approved 2026-12-20). Opens over the current screen, Log reading included. The bar has the Back arrow (1.2), the title and, once a page is read, Done.

- **Camera:** a card as tall as fits with a page-shaped frame (`onCamera`), the light button, and a `leaf` box under it with "Fit one page in the frame" and a round shutter. While it reads: skeleton lines, and "On your phone. The photo is deleted, unless you add it to your copy."
- **What it found:** Left page and Right page when there are two, then the text on a `leaf` sheet.
- **The dial** (`PageDial`): Log reading's page ring alone, with its buttons under the curve. It comes up from the bottom edge turning onto its page (450 ms, out) and leaves the same way, turning back (360 ms, in), as does Log reading's disc when the scanner opens over it. Light ticks while it turns and a firmer one when it settles (`useDiscRoll`). With Reduce Motion it fades. With no number read it waits, faded, on the last known page and says "No page number".
- **The text** (`PageText`; 1.2, F23, mock-up approved 2026-12-24): one field in `bodySerif`, in paragraphs that start on a new line with no blank line between. Under the dial: "Tap the text to edit it. Hold a word to select."
- **Selecting and typing:** the phone's own handles and menu, in `buckram` (`buckramSoft` behind the text on Android). The dial goes down behind the keyboard, and a `paper` row sits over it: **Keep quote** for a passage, with **Keep word** and **Look up** too for one word, and a button to hide the keyboard. Nothing is kept without a tap. Typing the page number carries the ring up on the keyboard instead.
- **A kept quote** (Edit quote) uses the same field, above its Page row.
- **Add to your copy** (1.2, F24): a small button over the dial for a book you own. It asks As text or As a photo; the photo opens on its corners first (`PagePhoto`). Then it says "In your copy". With no page number: "Set the page number first."
- **Problems:** "Can't read this page" with what to try, Type it in and Try again. Camera off: Open Settings, or Type it in.

**Scan a book** (0.9; redone in 1.1, F12). A camera card at most 300 pt high with a wide, short frame, and under it a `leaf` box with a coloured dot and the words in `headline` `ink`. The mist behind the dial rises to just under the box in the same colour (`domain/scanState`):

| State | Dot and mist | Box |
| --- | --- | --- |
| Looking | `faded`; usual mist | Point at the barcode on the back |
| Blurred, too dark, or nothing read for 4 s | `warning` | Blurry. Hold steady. / Too dark. Turn on the light. / Can't read it yet. Move back a little. |
| ISBN read | `success` | ISBN 978-…, then the internet question |
| Asking Open Library | `buckram` | Finding your book… |
| Not a book, offline, unknown or failed | `danger` | What happened, with **Try again** and **Type it in** |

- A tap on the camera focuses there. A round torch button in the card's corner turns the light on, where the phone has one.
- Once the ISBN is read, a haptic plays and the camera gives way to a book-shaped placeholder with the ISBN on it and a slow pulse (still with Reduce Motion).
- **Type it in** is there in every state but the internet question, whose Don't allow does the same. Before an ISBN is read it opens an empty form; after, the ISBN goes along. Lending needs an ISBN, so there it waits for one.
- Blurred and Too dark show on Android only: an iPhone's reader doesn't say how the picture looks, so an iPhone goes straight to "Can't read it yet".
- Online: the panel shows "ISBN 978-0-441-17271-9", then the internet question and what it sends, with **Allow once**, **Always allow** and **Don't allow** stacked. Nothing is sent before one of the first two. Don't allow opens the form with "Fill in the details yourself."
- Offline: straight to Add a book, with "You're offline, so fill in the details yourself."
- After the lookup: the scanned book's page (1.2), or Add a book when its title or author is missing, or "Open Library doesn't know this ISBN…" or "Couldn't reach Open Library…" with the form empty.

**Log reading page** (0.13.0, at the user's request; full screen with wheels and dial gems in 0.14.0)
- **From an earlier page** (1.1): Change beside "From page" takes a disc you haven't turned back with it. Done on a session that ends before your page asks "Move Your Page Back to 430?", with **Move to 430**, **Stay on 883** and **Cancel**; the first two save.
- **A book on another pile** (1.1) says "Saving moves this book to Reading now." over the disc, in `footnote` `faded`. One on Finished asks "Reading it again?" before the page opens, with **Read Again**, **Keep on Finished** and **Cancel**; both start at page 0, and only Read Again moves it.
- **One way in, from everywhere.** Log's swipe down on the Reading now cover, its timer pill and a session in its history (Edit session), the book view's + gem, the Edit menu's **Log reading**, Home's and Circle's **Log** and Circle chat's pill all call `openLogFor`. The page opens in place over whatever screen asked; nothing jumps to the Log tab.
- **Full screen, made to stay open while you read** (0.14.0). A `paper` page fills the screen, sliding up from the bottom in `duration.standard` with the `out` curve; no scrim, no grabber. The book's cover flies out of the cover you started from (Reading now, the book view's large cover) and settles at the **top left**, a sixth of the screen tall (96 to 140 pt), with a small bounce (1.06× then a spring back) and a light haptic as it lands. Without a cover on screen, it grows from 85%. Closing plays it back (the `in` curve). With Reduce Motion, the cover and page only fade, with no bounce.
- **The bar and the cover** (0.15.0). A bar with **Cancel** (`body`, accent; since 1.2 the Back arrow, with **Discard** at the right only while there is something to lose) and **Save** (`headline`, accent, dimmed until the page wheel is past where you started). Under it, centred: the cover (a fifth of the screen tall, 120 to 180 pt), "Log reading" (or "Edit session") in `footnote` `faded`, the title in `headline` serif, the author in `footnote` `faded`, the pace and the edition in `caption` `faded`. All of it scrolls away, the cover shrinking and fading (no shrink with Reduce Motion), and then only the title (`headline` serif) and author (`caption`), one line each, show in the bar between Cancel and Save. With the keyboard up they are in the bar at once. Swiping the bar down puts the page away. Every target is at least 44 pt.
- **Two sideways wheels** (0.15.0). **Page you reached** over **Minutes**, each `WheelPicker`: five slots across, the chosen one on a `leaf` band, the others at 45% and 20%, nothing further drawn. Pages in `title1` tabular for the chosen one; a tick each stop, firmer every ten (the hour for minutes), a knock at either end. A tap on a side number chooses it; a tap on the middle one types it in place (number pad). Under the pages, "of" and the total (a tap edits it); under the minutes, "Tap the number to type it", "From the timer", or the running time.
- **The timer is the minutes wheel** (0.15.0). **Start timer** under it (not when editing), with "Timed reading earns 1 Bloom every 10 minutes." in `caption`. While a timer is on the book, the wheel runs by every minute, glides by itself (steps with Reduce Motion), can't be turned or typed, and `m:ss` ("· paused") shows under it; **Pause**/**Resume** and **Stop** replace Start. Stop leaves the exact minutes, free to change. Save while the timer is on the book stops it and takes its time. On an iPhone without a passcode: "Set a passcode to count time while your iPhone is locked."
- **A session that waits** (0.15.0). With typing or a timer, a tab, a swipe down, the Back arrow (1.2) or Android back puts the page away as it is; with neither, it closes. **Discard** throws it away, asking from the bottom sheet first (**Discard Log**). While one waits, or a timer is saved, a 52 pt `leaf` gem with a 2 pt `gilt` ring, a clock and a minutes badge sits at the left edge beside the dial (hidden while the dial is open and in Chat); a tap goes back. Log reading for another book then asks "A Log Is Already Open": Go to Log, Discard and Start, Cancel.
- **The keyboard** (0.15.0) never covers the field: the page scrolls it into view above a Done bar with previous and next, and the Look up field rides on the keyboard.
- **Gems on the dial** (0.14.0). The nav dial stays drawn over the page, and the page's own gems rest round it, rimmed in the cover's colours when known: **Look up** (magnifier), **Timer** (clock; Start, Pause or Resume timer, with the minutes so far as its count; not when editing), **Note** (pencil) and **Quote** (quote marks). Note and Quote open the notes and put the cursor in A thought or A quote; the scroll keeps the field above the keyboard. Holding or opening the dial puts the gems on its outer ring above the tabs (0.15.0); going to a tab puts the page away or closes it, as above.
- **Look up.** A `leaf` field with `radius.lg` springs up from the bottom over the keyboard: "Look up a word", with **Look up** in the accent. Search on the keyboard or Look up keeps the word in the book's words, on the page the wheel shows (once; a word already there is not added again), with a light tick, and opens the phone's dictionary (iPhone, offline) or a dictionary app (Android), falling back to the web search. Clearing the field and leaving it closes it.
- **Notes**: **Add a note** opens them in place (Stopped at, How it felt, A thought, A quote and its page).
- **Words** (`WordsSection`, also in the book view under "The book"): the book's words, newest first, each with its meaning and "p. 12"; a word just looked up pops in with a spring. With none yet: "Words you look up land here." On this page there is no Add a word form (the Look up gem adds them); the book view keeps it. Tap a word for Look up, Search the web, Delete and Cancel; swipe it left to delete, with **Undo** for 5 s.
- **Closing.** The Back arrow, Android's back, or a swipe down on the top strip (120 pt, or a fast flick): with something typed or a timer the page waits, as above. **Discard** (1.2) shows only then, and its sheet says "What you typed and the timer will be lost." with **Discard Log** and **Cancel**. Saving plays the success haptic and closes.
- The fast-reading alert: "Save This Session?", "200 pages in 30 minutes is very fast." Edit mode adds "Delete session", confirmed from the sheet (**Delete Session**).

### Events (M4)

**Events** (M4, built in the current look)
- Events from **every** room you are in, soonest first.
- A "+" in the header for anyone who is an admin of at least one room.
- **Event-mode banner:** from 30 minutes before an event until it ends: "Keep the app open during the meetup" over the event name. When the host has opened check-in, the title becomes "Check-in is open: {event}" and the line under it still says to keep the app open. Tapping the banner opens the event.
- **Happening now**, then **Upcoming**, grouped by day ("Today", "Tomorrow", "Sat 22 Nov").
  - Each row: a date tile in the room's binding (day number in Montserrat, month below), the event title, "{room}, {time}", the place, and your RSVP as a small label (Going, Maybe, Not going, or nothing).
- A cancelled meetup shows only its next occurrence, with "Cancelled", until that occurrence would have ended. At most the next 3 occurrences of a repeating meetup are listed.
- **Empty:** "No meetups planned", "When an admin plans one, it shows up here.", and for admins, "Plan a meetup".

**Event** (M4)
- **Header:** the title in Montserrat, the room, the date and time ("Thu 20 Nov, 19:00–21:00"), the place, "Hosted by {name}", "Up to {n} people" when there is a cap, and "Repeats every 7 days until 18 Dec" when it repeats.
- **Your answer:** a segmented control for Going, Maybe and No, with counts under it ("6 going, 2 maybe, 1 not going").
  - When the occurrence is full and you are not already going, Going is disabled and the footer reads "This meetup is full."
- **Check in** (shown from 30 minutes before until the end):
  - **Member:**
    - The "Check in" button. Its footer says what is missing:
      - "Check-in opens at 19:00."
      - "Waiting for {host} to open check-in."
      - "Get close to {host}'s phone to check in."
      - "You're checked in." with the time, in `success`
    - When it succeeds, the button turns into a stamp.
  - **Host:**
    - "Open check-in" / "Close check-in". Opening it also checks the host in.
    - A live "Checked in" list: avatar, name and time. Empty: "Nobody yet."
- **Admin:**
  - "Edit" in the header.
  - "Cancel meetup" at the bottom, in danger, with a confirmation: "Cancel this meetup?" and "Everyone in {room} will see it's cancelled."
  - For a repeating event, cancelling cancels the whole series. Cancelling one occurrence is a parked idea.

**Plan a meetup / Edit meetup** (M4)
- Groups:
  1. Room. Shown when you are admin of more than one room. A list with a checkmark.
  2. Title and Place.
  3. When: Date, Starts, Ends. Native pickers: inline on iPhone, dialogs on Android.
  4. Capacity, with an optional "No limit" placeholder.
  5. Repeat: a switch, then "Every {n} days" and "Until".
  6. Host: the room's members, with you by default.
- "Plan meetup" or "Save meetup" at the bottom, as on New room. The restyle adds a spinner while it saves.
- Errors go in each group's footer: "Give the meetup a title.", "The end must be after the start.", "Capacity must be 1 or more.", "Repeat every 1 day or more.", "The repeat must end on or after the first meetup."
- Changing a repeating meetup's start time or interval ends the old series at its last past meetup and starts a new one, so past check-ins keep counting. The form says so before saving: "Changing the time starts a new series. Past meetups keep their check-ins."

### Messages (1.0.0, user's decisions 2026-11-30)

The People tab is now **Messages**, in the nav, the dial and the tab bar. Its icon is a speech bubble whose three dots lift once in turn when chosen (still under Reduce Motion). The dial gem's stored id stays `people`, because it is kept in `kv` and in Bloom keys; only its route and name changed.
- **Home.** A large title "Messages" with a pencil at the top right (**New message**, where iMessage keeps it). A search field on `leaf`, then filter chips, one always chosen: **All**, **Unread**, **Direct**, **Circles** (`ui/FilterChips.tsx`: `radius.chip`, 44 pt tall, `leaf`, the chosen one on `buckramSoft` with `buckram` semibold text). Empty filters say "No unread messages.", "No conversations yet." or "You're not in a circle yet."
- **The friends bar** (1.2, F28, user-approved pictures 2026-12-26; hidden under Circles): its heading on the left ("Nearby now", "Nearby now and friends", "Friends", or "Nobody nearby just now") and **See all** in `buckram` `subhead` on the right, which opens New message on Nearby. One row, dragged sideways: whoever waits for an answer, then those nearby, then other friends (`faded` name), then a dashed `rule` circle, **Add friend**, which opens `AddFriendSheet`.
  - **The ring** (`WaitingRing`) stands outside the picture, 1.25 times its size, in equal parts with round ends, clockwise from the top: book `#CC5410`, message `#0F7F78`, request `#8A55CE` (`waitingColours`). They are deep where picture colours are pale, the same in light, dark and every theme, and at least 3:1 on every page and card. Nothing waiting: a 1.2 pt `rule` ring. Nearby: a `#3F8A35` dot at the lower right.
  - **A friend's page** (`WaitingScreen`, no dial): the picture at 72 pt in its ring, the name in `title2`, "Nearby" or "Not nearby"; a tap there opens their profile. Then a `leaf` card for each thing: a 40 pt round icon ringed in its kind's colour, or the real cover of a book coming back; the title in `headline`, a `subhead` `faded` line; **Decline** (plain) and **Accept** at the bottom right, stacked with Accept on top from 1.5 times the text size. A message is a row with a chevron. At the foot, **Message {name}**. Once all is answered: "Nothing is waiting from {name}."
  - **The swipe** (`AnswerSwipe`): right shows Accept on `buckram`, left shows Decline on `rule`. It answers when let go past 96 pt, with a knock there. On this page only the left edge goes back.
- **Waiting for you** shows under All only.
- **InboxRow.** A person: their round 48 pt picture. A circle: a 48 pt rounded square (`radius.md`) in its cloth (`bindings[binding].light`) with its initials, and its name in the cloth's AA tone (`clothTone`, which is `accents[binding][scheme].buckram`). The time on the right; under it, while unread, a count pill (`radius.chip`, at least 20 pt) in `buckram` for a person or the cloth tone for a circle, with `onAccent` tabular figures. It replaces the old left dot. Circle previews start with the sender's name ("Ravi: chapter 4!"); every circle is listed, and one with no messages says "No messages yet" in italics and sorts below dated rows, newest joined first. Labels add ", circle".
- **Circle chat in its cloth.** A circle's chat (bubbles, composer, pills) is drawn in the circle's own cloth through `ThemeChoiceProvider`, and its info button in the bar takes the cloth tone. This is a second accent on purpose (see DEVIATIONS). Direct chats keep your own accent.
- **New message** (a pushed screen, no dial): a `To:` field on `leaf` that filters as you type; accent rows **Add friend** and **Scan a code**; a segmented control **All · Nearby · Friends · Circles**; then sections from `contactSections()` (`domain/contacts.ts`). All: **Nearby now**, **Friends**, **In your circles**, **Met before**, each person once, in the first that fits. Nearby: **Nearby now** and **Seen nearby lately** (the last 7 days). Friends: active friends. Circles: one section per circle. Each row is a picture, the name (or "Someone nearby · short address") with how you know them, and ⓘ, which opens their page. A tap opens the conversation in New message's place, so Back returns to Messages. Empty Nearby: "Nobody nearby right now. Phones show here when they're in Bluetooth range.", with **Let nearby phones see your name** (to Privacy) while Visible nearby is off.
- **The demo** adds eight messages: Wren with a quoted reply and an unread spoiler, one to Marlow that waits with Take back, one to Marlow that failed, a reply from past your page in Sunday Classics, and one in Thursday Chats, which has no book. It adds friends in every state and a blocked phone.

### People (0.9.3; profiles and friends in 0.10.0; the list moved into New message in 1.0.0)

**People**, a tab and a gem everyone has (between Events and Me), its icon a reader with two waves beside them that ripple out when chosen.
- **Empty:** "Nobody yet", "People from your circles, people who message you, and phones that come near yours appear here. They stay on this phone."
- A segmented control: **All**, **Circles**, **Messaged**, **Nearby**; then a search field on `leaf`, "Search by name or address".
- Rows, most recently met first: the avatar (their symbol on their colour, or initials on a binding from the address; "?" for a stranger), the name or "Someone nearby" with the short address under it, then how you know them ("In Sunday Readers", "Messaged you", "Nearby 3 times"), and when you last met on the right ("2 hr ago"). The footer: "Kept on this phone only.", or what a filter is waiting for ("No phones seen nearby yet."). Nearby strangers with no circle and no friendship stay name-only.
- **The hub (0.12.0, at the user's request: "act like the all-in-one messaging hub").** Messages is where everything from other people lands. Its gems are **New message** (the recipient sheet below), **Add friend** (`AddFriendSheet`) and **Scan a code**; the compose pencil is gone. The strip is the friends bar above (1.2). A long press on any face offers **Message**, **Add friend** (unless already friends or asked) and **View**. Under it, **Waiting for you**: what isn't one person's ask (friendships to review, new friends, a loan accepted or closed, and meetups that are new, changed or cancelled; asks moved to the friends bar in 1.2), each a `leaf` card with the 36 pt picture or a `buckram` line icon, the name in `headline`, one `subhead` `faded` line ("Wants to be friends", "Cy invited you", "Asks to join Dune", "Changed · Sunday Readers"), and **Decline** (plain) / **Accept** compact buttons on the right below it, or **Review**. A tap opens what it is about. These are the same notices as the bell on Log: answering in one place clears both, and leaving the screen marks the ones that need nothing as seen.
- **Scan a code (0.12.0).** One camera for every code the app makes. A person's code (the one on their Me) shows their name and "Add them as a friend, message them, or invite them to a circle." with **Add friend** (or **Accept friend** when they asked), **Message**, and **Invite to a circle** (only if you run one; an action sheet lists your circles), then **Scan another**. You don't need to share a circle. A circle's code asks "Ask to join {circle}?" as Join a circle does. Your own code says "That's your own code."; anything else "That isn't a Stoddle code." Your code's caption on Me: "Scan this to add me as a friend, message me, or invite me to a circle."
- **Add friend (0.12.0).** The first step lists people nearby by name (from Visible nearby) and ends with an accent row, **Scan their code**, with the camera icon. Footer: "People nearby, and anyone whose code you scan. You don't need to share a circle."
- **Visible nearby (0.12.0; since 1.2 a switch in setup, on at first there; off on a phone set up before).** Settings → Privacy opens with the picture of you among the people nearby (`NearbyPicture`: rings while you can be found, a dashed ring while hidden), "People nearby can find you" or "You're hidden", and the switch **Let people nearby find me** (`FindMeRow`, 2026-12-28), then, with more than one profile, which profile they see (a check beside it). The words under it say exactly what is sent while on, and what hiding does and doesn't do while off. Off, their names are forgotten. Names that arrive this way show wherever a stranger said "Someone nearby".
- **Messages (0.10.0, at the user's request, after Messages on iPhone).** The tab opens on a large title "Messages" and a segmented control **Messages** | **People** (the list above). Messages has a search field on `leaf` ("Search": names and what was said, never a spoiler), then **Nearby now**: a sideways strip of 48 pt pictures of the phones near you right now, each in a 2 pt `success` ring with the name under it in `caption`; a tap starts a conversation. Then every conversation, newest first, circles and people together (`InboxRow`): a 10 pt `buckram` dot in the left margin while unread, the 48 pt picture (a person's, or the circle's initials on its binding), the name in `body` (semibold while unread) with the time on the right in `footnote` `faded` ("09:05", "Yesterday", "Sunday", "12 Nov"), and two lines of the newest message in `subhead` `faded`: "You: …" for yours, "Spoiler" in italics for a hidden one. Hairline `rule` separators start under the text. A tap opens the conversation (a circle opens its chat on Circles); a long press offers **Delete Conversation** and **Block** for a person (each confirms from the sheet; until 2026-11-30 deleting didn't ask), **Open Circle** for a circle. New message lists phones nearby first ("Zoe · nearby"), then up to 12 people you know by name. Empty: "No messages yet", "Message anyone nearby, or your circles. Messages go over Bluetooth when you are near each other, encrypted end to end, and stay on this phone." The People tab's badge counts unread messages ("3 unread messages").
- **A conversation (0.10.0).** The header is their picture (22 pt) and name with "Nearby" or "Not nearby" under it; a tap opens their Person screen. Bubbles as in Messages: yours on the right in `buckram` with `onAccent` text, theirs on the left in `paper` on the `leaf` page; one sender's run sits 2 pt apart and only its last bubble has the tail (a 4 pt corner and a small skewed nub). A centred `caption` time line ("Today 09:05", "Yesterday 18:30") opens the thread and follows any pause over 15 minutes. Your newest message alone says Sending, Sent or Delivered under it; one that failed says "Not delivered" in `danger`. A long press on a bubble replies to it (screen readers: the Reply action). The composer is the circle chat's without the Chapter field: the field ("Message Ada") over a row with +, Spoiler and the round send arrow. A new conversation shows their 72 pt picture and name and how messages travel ("Nearby now. Your messages reach them over Bluetooth, encrypted end to end." or "Messages wait on this phone and go when you are near each other again."). Blocked: no composer, only "You blocked Ada. Unblock them on their profile to message them."
- **A person (`PersonScreen`, 0.10.0):** when you share a circle or friendship, their `ShareCardView` (avatar, name, `@handle` in `faded`, About, **In common** chips with accent outline, **Reads**, **How**, **Languages**, **Into**, **Favourites**, **Also known as** with `until` dates; empty sections hidden) and selectable short address, else the 72 pt avatar, name, About and short address; the friend button (**Add friend** → `AddFriendSheet`, **Waiting…**, **Accept friend**, **Friends · {lapseLabel}** with end confirm, or **Renew** via `HoldToConfirm` enabled only while nearby, else "Renew when you're nearby."); **Message** is the page's gem (0.12.0; none while blocked); **Circles together**; **When you met**: First, Last message, Last nearby, Times nearby; **Block** (asking first: "Their messages stop reaching this phone. They are not told.") or **Unblock**; and **Forget this person** in `danger`, with "They leave this phone's list of people. Your circles and messages stay, and they come back if you meet again."
- **Circle chat (0.10.0)** uses the same bubbles, runs, tails, time lines and long-press Reply; the sender's name shows only at the start of a run.
- **The profile sheet (0.10.0 additions):** shows their `ShareCardView`, **Reading in {circle}** when inside that circle, the friend button, **Message**, and **View profile** (1.0.0; was View in People).
- **The demo** fills People with six: two circle mates known by name, two who messaged you, and two phones seen nearby (one a stranger).

### Profile sheet (Profiles and Bloom; extended in 0.10.0)

One sheet, grown from the bottom over the warm dim (the book gem's `GrowSheet`), opened by tapping a name or picture in Chat, a row in Members, or a meetup's check-in list. Your own opens Me instead. People rows still open the Person screen.
- `ShareCardView` for their profile in this circle (or friend card / fallback): 72 pt avatar, name, `@handle`, About, **In common**, **Reads**, **How**, **Languages**, **Into**, **Favourites**, **Also known as**; empty sections hidden.
- **Reading in {circle}** (only when opened inside that circle, so not from check-in): each circle book they read, its small cover, the title in `body`, and "p. 120 · Yesterday" (their page and Last read) in `footnote` `faded`.
- The same friend button (**Add friend**, **Waiting…**, **Accept friend**, **Friends · {lapseLabel}**, or **Renew** via `HoldToConfirm`; opening `AddFriendSheet` after the profile sheet closes so modals never stack).
- **View profile**, a plain button, which goes on to their Person screen.

### Me

**Me** (0.10.0, at the user's request: a reader's profile page after StoryGraph's; the groups of rows moved to **Settings**)
- **Top bar:** no title; a gear (`GearIcon`, `buckram`) at the top right opens **Settings**.
- **Laid out again in 1.1 (F16, the user's design):** from the top, your picture and name, Bloom, the three numbers, the calendar, View more stats, current reads, shelves, your reading in your circle, favourites. Sections are `spacing.lg` apart and no scroll bar shows. From 160% text, the name goes under the picture, the numbers and the tiles under each other, and current reads become rows.
- **Your picture**, 72 pt, on the left (your emoji on your colour, or initials). A tap opens **Picture**. Two 28 pt `leaf` discs sit on its lower corners, each with a 44 pt tap area: on the left a pencil, **Edit profile**; on the right the QR code, which opens **My code**. The pencil carries an 8 pt `buckram` dot while a friend is due for review.
- **Edit profile (`ProfilesSheet`)** grows out of the pencil: "Your profiles" and a **Done** button, with **Default profile** (each profile's picture and private label, the default one checked; choosing one is `setMain`, with `haptics.choose()`) and **New profile** while under five, footer "New circles see your default profile. Circles you're in keep the one they see now."; then **What others see** (with the active profile's label) and **Friends** (active count, plus a badge when `reviewDue > 0`). It replaces the row of profile pills and the two rows on the page.
- **Your name** beside the picture in `title1`, edited right there: tap, type, and it saves through `changeMyName` (rewriting circles that see the active profile) when you leave the field or press Done (1 to 40 characters; a refusal shows in `danger` under it). Then your About line in `subhead` `faded`, or "Add a line about you" in `faint`; a tap opens **About**. The Bloom chip is under them, on the left.
- **Profile suggestion:** a quiet `leaf` card "Add a profile for {interest}?" with **Add** (creates the profile and opens Profile edit) and **✕** (dismissed in `kv`), when an interest isn't already a profile label.
- **Three numbers** on one `leaf` card with `rule` dividers: **Books**, **Finished this year**, **Reading now**, each a `title2` number over a `caption` label.
- **The calendar (`ReadingCalendar`, 1.1)**, always on the page, on a `leaf` card: the month between two arrows, with your streak ("6 days", "Streak") on the right, then the days, Monday first, in 44 pt cells. A day you read is a 34 pt `buckram` disc with its number in semibold `onAccent`; today without reading is ringed in `buckram`; days ahead are `faint` and can't be tapped. The arrows or a sideways swipe go back to the first month with reading, and never past this one (`haptics.tick()`). A tap on a day rings it in `ink` and shows its date, minutes and books under a rule, each with its cover, pages and minutes; a tap on one opens it. Today starts open when there is reading on it. A day without any says "No reading logged."
- **View more stats ⌄**, centred under the calendar in `buckram`, opens **Reading stats** in place and turns into **Show fewer stats ⌃**. What is below slides (`LinearTransition`, `duration.standard`; none with Reduce Motion).
- **Current reads (`CurrentReads`, 1.1):** the books on Reading now, `shelf`-size covers in a row that scrolls sideways, each with its title, a thin progress bar and "354 of 578". A tap opens the book. Not shown with none.
- **Shelves:** a sideways wheel (`ListWheel`) of the five piles, then your lists, then **New list**. Each stop is a fan of up to three `title`-size covers (a dashed `leaf` box when empty) with its name in `subhead` semibold and its count in `footnote` `faded`. The stop in the middle is full size; the others shrink 18% a step, dip 10 pt and fade toward 45%. It snaps one stop at a time and plays `haptics.shelf()` as each reaches the middle, as Log's shelves do. A tap on another stop brings it to the middle. **Since 0.11.0 (at the user's request) a tap on the middle stop opens that shelf in place** under the wheel (`OpenShelf`): a `leaf` card with the shelf's name in `headline`, its count, **See all** (opens it in Log: See all, or the list with Rename and Delete in its ••• menu; deleting a list keeps its books) and ×, then all its books side by side in a row that scrolls sideways (`title`-size covers with their titles; a tap opens the book view). Each shelf opened stacks under the one opened before, so with every shelf open they sit one below another. **Since 0.11.1 the fan turns into the row:** the stop's three covers leave the fan in their fanned poses (10 pt right, 6° turned and 6% smaller per step back) and settle straight into the row's first three places over `duration.standard` (ease out), while the card's name, the other books and the titles fade in `duration.quick` later; the open shelf takes the wheel's place, and the wheel, now holding only the shelves not opened, slides down below it (user's correction, 2026-11-26). Everything under the shelves (your circle's reading, Your reading, Favourites) slides down with them (`LinearTransition`, `duration.standard`). × closes it over `duration.quick` and its stop returns to the wheel. With Reduce Motion it simply appears. **Favourites** (0.11.0, replaces Top rated): a `leaf` box with your profile's three favourite books (the same three as What others see; onboarding no longer asks for them since 0.11.1) and **Edit**, which opens a sheet of your library, finished books first: a tap adds or takes off a favourite, numbered in the order chosen, three at most (the rest dim). With none chosen it says "Your top rated could be your favourites." with **Use my top rated**. **New list** asks for a name in the centred prompt.
- **"Your reading in {circle}"** when you are in one: page, this week, streak, speed, events attended, as before.

**Reading stats (`ReadingStats`, 1.1, F15)**, in place on Me
- **This year and overall:** four tiles two by two: **Pages this year**, **Busiest month**, **Average rating, all time** (one decimal and small stars, over every rated book and earlier read) and **Reviews written, all time**.
- Then two sections under `headline` headings with "The last 12 weeks" under them, on `leaf` cards. Each card says it in words first (`headline`), then shows the chart.
- **Rhythm.** **Days:** "You read most on Sundays" over seven bars, Monday first, with minutes on top. **Hours:** "Mostly 9:00 PM to 11:00 PM" (the phone's own format) or "Spread through the day", over 24 slim bars labelled 0, 6, 12 and 18. The bars the words are about are in the accent, the others in `faint`, which shows on both light and dark cards.
- **Depth.** Two tiles, **Usual sitting** and **Longest sitting**, then **Pages an hour**: Short (under 20 min), Medium (20 to 45 min) and Long (over 45 min), each with its number and a bar.
- Hours and Depth say "From sessions you timed." A typed session is stamped when it is saved, so it can't tell them anything.
- **Too little reading:** "Not enough yet" in `faded`, with what fills it in ("Shows after three sessions with the timer.") in place of the chart.
- Each chart is one element to a screen reader, with its numbers as the summary.

**What others see (`WhatOthersSeeScreen`, 0.10.0)**
- Live `ShareCardView` of the active profile, then a **Shown in {label}** group of `Switch` rows for each filled field (`haptics.tick()`), with footer "Circles and friends who see this profile see this card. Your name, @handle and look are always shown." When "Past names" is on and versions exist, a **Past names** group lists each `{name}, until {date}` switch.

**Profiles (`ProfilesScreen`, 0.10.0; from `+` or Settings → your profile → Profiles)**
- Each profile with its 12 pt colour dot, label, and `{name} · @{handle}`, plus **New profile** ("Name it for where you use it, like Work or Climbing. Only you see the name.") while under 5. Footer: "Up to 5. They all share this phone, so someone who sees two of them can tell they're you. The main profile can't be deleted." The first row is the main profile and has the value **Main**.

**Edit profile (`ProfileEditScreen`, 0.10.0)**
- Avatar preview, then **Profile** (private label), **Name**, **Handle** (`@{handle}`), and **About** rows (each opens `TextPrompt` and saves immediately, creating a past version on name or colour change and syncing circles and active friends).
- Inline **Emoji** grid (the ten emojis since 0.11.1), **Colour** swatches (colours used by other profiles are shown at 25% opacity and disabled, with "A colour another profile wears can't be picked."), **What you read**, **Formats**, **Pace**, **Languages** (`LanguagePicker`), **Interests** (`ChipGrid`s), **Favourites** with Remove, **Used by** (circles and friends seeing this profile), (on the main profile, once there are two or more) a **Main profile** row with a `buckram` check mark and the footer "To delete this profile, make another one main first.", (on any other) a centred accent row **Make main profile** with the footer "It also becomes the profile you're on. Circles and friends keep seeing the one they see now." (a choice haptic, no confirmation), and **Delete profile** (hidden on the main profile; confirmation reads "Delete {label}? {n} circles and {m} friends will see {first} instead.").

**Friends (`FriendsScreen`, `AddFriendSheet`, `ReviewScreen`, 0.10.0)**
- **Add a friend** row, and **Review friends** with its count badge when `reviewDue > 0`.
- **Waiting:** outgoing requests ("Waiting for them to accept") and incoming requests ("Wants to be friends", with **Accept** and **Decline**).
- **Friends:** active friends with `{lapseLabel}` (`Ends today`, `Ends tomorrow`, `Ends 3 Dec`) and, with multiple profiles, `· sees {label}`.
- **Ended:** lapsed friends with `HoldToConfirm` ("Hold to renew" here, "Renew" on Person/ProfileSheet: a 1 s linear fill with haptic ticks at 25/50/75%, `ease.out` drain on early release, `haptics.celebrate('circle')` on completion, instant `activate` for screen readers), enabled only when nearby, else "Renew when you're nearby."
- **Add friend sheet (an `ActionSheet`, 1.2):** the people nearby as large pictures, **Scan their code** and **Show my code**; then one page with `{name} will see` (your card, and which profile when you have several, with "⚠ {name} can tell these are both you." if shared circles already see another), **Friends for** (`1 day`, `1 week`, `1 month` default, `6 months`, or `Custom` 1–365 days) and **Ask {name}**; then "Waiting for {name}…" with **Take it back**, and "You and {name} are friends" with **Write to** and **Lend a book**.
- **Review friends (`ReviewScreen`):** every active friend past 182 days since `lastReviewed`, each with **Keep** and **Remove** (in `danger`; removing notifies them).

**Settings** (`SettingsScreen`, 2026-12-01, user's request: "it should follow the iPhone settings menu"; replaces the one long list of 0.10.0 to 0.16.0)
- **Search** first: a `leaf` field, at least 44 pt, with the magnifier, "Search" and, once typing, ×. It sits in the page, not the header, so both phones match. While typing, results replace everything below: the setting's name with its page under it and a chevron; a tap opens that page. "No Results" when nothing matches.
- **Your profile card:** your picture at 48 pt, your name, "Profile, Bloom", a chevron. Opens **Profile**.
- **Categories** in two groups, each row with a 30 pt rounded square (`radius.sm`) in its colour from `tiles` (the bindings' cloth) holding a 20 pt `onBinding` icon, and a chevron: **Notifications** (bell, oxblood), **Appearance** (palette, buckram), **Haptics & Celebrations** (shaking phone, plum); then **General** (gear, moss), **Reading** (book, ochre), **Privacy & Security** (shield, marbled teal). Separators start at the titles.
- **Demo** and, in development builds, **Debug** last, as before. One card (user's request 2026-12-19): **Add the demo**, which becomes **Remove the demo** (`danger`) while any of it is here; under it **Add Stoddle picks**, which becomes **Remove Stoddle picks** while an untouched one is left. While the demo is added or removed, its row reads "Adding the demo…" or "Removing the demo…" over a large `ProgressBar` with the percentage, and the picks row is disabled. Removing asks first. The demo fills the library, five circles, a list, Messages, People and loans, and ends with sample notifications where the phone allows them. See "Demo circles" in `DEVIATIONS.md`.
- **What the demo shows** (1.2) is a page under it: everything the demo adds and where to try it, by place. The text under the card says how much is added before it is. The demo adds no more than shows each thing once, asks for nothing, and celebrates nothing; its covers come after it is in.
- Every page below scrolls in the same frame (`SettingsPage`): 16 pt sides, 24 pt between groups, ending above the dial. A row has a chevron only when it opens a page; its current value sits on the right.

**Profile** (`ProfileSettingsScreen`)
- **Picture** (Initials or Emoji), **Name**, **About** ("None" until you write one), **My code** (a sheet); then **Profiles** (with the count) and **What others see**; then **Bloom** with the balance.

**Notifications** (`NotificationSettingsScreen`)
- Only when the phone refuses them, first: a group with "Notifications are off for Stoddle" and **Open Settings** (`buckram`, centred).
- **From your circles and people:** switches **Messages**, **Circle chats**, **Meetups**, **Friend requests and invites**, **Show previews**, all on.
- **From you:** **Reading reminder**, off. On, a **Time** row (8 pm) with the system's time picker, as in the meetup editor.
- **In the background:** **Listen for messages in the background**, on. Footer: "Message alerts arrive while Stoddle is open or syncing in the background near your circles. Swiping the app away stops them. Reminders always arrive. Off also pauses circle sync while the app is closed."
- Android only, its own group: **Allow background activity** (`buckram`, centred; opens the app's system settings), footer "Some phones stop apps to save battery."
- Turning a switch on (other than Show previews) asks the phone's permission if it still can.
- **The notifications themselves:** a message is titled with the sender ("Chani · Arrakis Readers" in a circle) over its text, "Spoiler" or "New message"; requests read as in the bell; a meetup, its title over "In 1 hour · place · circle"; the reminder, "Time to read" over "Log what you read today." Android's status bar icon is an open book (`ic_notification`).

**Haptics & Celebrations** (`FeedbackScreen`)
- **Haptics** and **Celebrations**, each in its own group with a footer saying what it does.

**General** (`GeneralScreen`)
- **About** and **Storage**; **Opening tab** with its value; **Reset**.
- **About** (`AboutAppScreen`): **Version** "0.16.0 (31)"; **What leaves your phone**, a card of seven sentences matching the project's privacy rule; **Licence** "AGPL-3.0-or-later" with the reserved names in the footer; **Credits**: Open Library, the two fonts and the eight paintings. No links.
- **Storage** (`StorageScreen`): **Used by your data** with the database's size, then **Reading** (Books, Reading sessions, Words, Covers) and **Circles and people** (Circles, Messages, People) as counts, "…" while they load. Nothing here deletes.
- **Send feedback** (`SendFeedbackScreen`, 1.1, user-approved mock-up 2026-12-19): its own group on General. "Something broken, or something you'd like? Tell us." over a group of rows with an icon in the accent, a line under the title and a chevron: **Google Play** (Android; "Private during the test", or "Reviews there are public"), **Email** (the address) and **GitHub** ("Public, and needs a GitHub account"). With no mail app: "No Mail App Found", with **Copy Address** and **OK**.
- **After a crash** (`CrashAsk`, 1.1): the sheet from the bottom, "Stoddle closed unexpectedly", "Send a report? You'll see exactly what's in it first.", **See Report** and **Not now**. It waits for a second with nothing else showing. **Crash report** (`CrashReportScreen`) shows the whole text in a card in the phone's fixed-width font, then **Email Report** and **Don't Send**. Leaving the page counts as Don't Send.
- **Opening tab** (`OpeningTabScreen`): Log and the other tabs on your dial, a `buckram` check on the chosen one (radio buttons; a choice haptic).
- **Reset** (`ResetScreen`): **Reset settings** and **Reset this phone** in `danger`, centred, each in its own group with a footer, each confirmed from the bottom sheet (**Reset Settings**, **Reset Phone**).

**The goals questions** (`goals/GoalsFlow.tsx`, 1.2)
- A full page with no dial. Back at the top left, the question in `ceremony`, the number in the middle with its neighbours fading above and below, and a small line in `caption` at the left.
- At the foot, four gems of 48 pt, each a circle of its own, 14 pt apart: the current one has a `gilt` ring, answered ones are filled with the accent, later ones are `leaf` with a faded icon. Under them **Next**, then **Skip this one**.
- A tap on an answered gem goes back to its question.
- The end lists the chosen goals. The gems stand round the tick at 88 pt from its centre, 48° apart.
- **Me's card** (`GoalsCard`, under the calendar): the short year at the left, and a ring for each goal that is set, with "3" over "of 7" inside. A ring has a step for each book, author or day up to 12, and fills in `gilt`.

**Reading** (`ReadingSettingsScreen`)
- **Reading goals** ("4 set" or "None"): opens the goals questions.
- **Your library:** **Import a library** ("Goodreads, StoryGraph or a Stoddle export") and **Export your data** ("Stoddle, Goodreads or StoryGraph").

**Export your data** (`ExportScreen`, 0.16.0)
- **Format:** three rows, a `CheckIcon` in `buckram` on the chosen one: **Stoddle** ("Everything about your reading, ready to bring back into the app on another phone."), **Goodreads** ("Books, shelves, dates, ratings and reviews. Import it at goodreads.com."), **StoryGraph** ("Books, statuses, every read, ratings, reviews and lists as tags."). Footer: "The file is saved where you choose. Nothing is sent over the internet."
- **Profiles**, for Stoddle only: a `SwitchRow` per profile ("Label · Name"), the active one on. Footer: "Your books, lists, words and Bloom are on this phone for every profile, so they're always included."
- **What's in it:** one row of counts ("12 books · 9 reads · 2 lists · 40 sessions · 6 words"). Footer by format: Stoddle "Circles, chats, messages and friends stay on this phone."; Goodreads "Goodreads keeps whole stars and one read date, so half stars round up and only the latest read is dated."; StoryGraph "Sessions, notes, quotes and words stay out: StoryGraph has no place for them."
- **Export**, a full-width `Button`, opens the system's Save dialog with the file named "Stoddle export 2026-11-28.json" (or "Stoddle for Goodreads … .csv", "Stoddle for StoryGraph … .csv"). Saved: a success haptic and "Saved." above the button. Cancelled: nothing. Failed: an alert "Unable to Export", "Your file wasn't saved. Try again.", with Cancel and Try Again.

**Import a library** (`ImportScreen`, restore since 0.16.0)
- **The list** (1.1): "Where are your books?" with Goodreads, StoryGraph, Another phone and Any other file, each with an `InfoIcon` in `buckram`; then "No file?" with **Paste a list**; then **Choose files**. Tapping a source opens a `GrowSheet`: its export page as a plain button, "Get your file" and "Bring it into Stoddle" with numbers running on, what comes across and what stays. The words are in `importSources.ts`.
- **Paste a list** (1.1; one page since 1.2, user-approved pictures 2026-12-26, `PasteListScreen`): "Which books?", and one `leaf` card. The line being typed is at its foot, "Next title"; return puts it in the list, and a pasted list becomes a line a book. A row is "Looking…", then a 50 × 74 cover, title and author with a round cross (`buckramSoft`) and tick (`buckram`), 46 pt. Ticked, the cross closes and the cover draws in to 30 × 44, with its shelf under the author (Want to read to start with). Crossed, the match leaves to the left and the next comes in from the right. With none left: "None of those? Add the author." and a field.
  - **Long lists:** the card grows until there is no more room, then the list scrolls inside it. The line being typed is under the list, never in it, so it stays over the keyboard; the list goes to its end with each book entered. An author being typed is brought into the middle. The buttons make room while the keyboard is up; an empty line, or a drag on the list, puts it away.
  - Tapping an answered book opens the five shelves, **Choose another match** and **Leave it out**. One kept as typed has a dashed box with "?". Then **Add 7 books**, which goes to the first book with no tick or cross instead, if there is one. **Join** (1.2, user-approved pictures 2026-12-26): a book already on the shelf whose pasted ISBN or page count is new to it can be tapped, and Choose another match offers **Join with my copy** ("On Finished · 99 pages"). Then it is ticked, "One book, with both ISBNs. Tap to undo.", and the row says "Joined with your copy, on Finished" in `buckram` beside the join icon. It is written only by the button, which then reads **Add 2 books, join 1**; after that it stays. Edit book lists "Joined from 2 copies": each ISBN, its pages, and "yours" or the day it was joined. A merge from Shelf is listed the same way.
- **Importing** (1.1, `ImportingPage`): over the whole app, dial included, while the covers Shelf shows without See all come (all of Reading now, the first 10 of each other shelf). Since 1.2 its covers are at most 176 pt tall, 44 pt apart both ways so no sticker reaches another, wear their tabs, and always lie flat. They pass at 40 pt a second. The rows only drift: a touch does nothing (user's requests, 2026-12-27). Open Stoddle runs both rows off the screen, 620 ms.
  - **The mist** (`WaveMist`): the dial's mist at 1.8 × 2.6, with its two waves in `buckram`, behind everything.
  - **Two rows of covers** (`CoverRow`), top left to right, bottom right to left, at 26 pt/s, up to 252 pt tall, 16 pt apart, dimmed by half of `dim`. Reading now, Reading next and the last finished, fetched first of all; Want to read joins when there are fewer than three of those. They start at three covers, each comes in once it is here, and no cover is in both rows. Never a binding.
  - **Under them:** the time left in `title1`, "Getting your shelf ready. 16 of 42 covers.", a thin bar, and room for **Open Stoddle**, which comes when each has been tried, or after 20 s with nothing new, or offline.
  - Reduce Motion: mist and covers stand still. Screen readers skip the covers and hear "Your shelf is ready". Android's Back doesn't leave it.
  - Afterwards Shelf has a line, "Getting 78 more covers, about 1 min left", that opens the page again.
- A Stoddle export shows **From a Stoddle export**: rows with counts for New books, Books already here, Reading sessions, Earlier reads, Words, New lists and Profiles (only those above 0). Footer: "Books already here keep everything they have and get only what they are missing, such as sessions, quotes and words. Nothing is overwritten or deleted." plus "1 profile stays out: five is the most." when so. When a profile is being added, a **Main profile** group follows: a row per profile ("Label · Name", or the name alone when they match) with "On this phone" or "From the file" under it and a `buckram` check mark on the chosen one (a tick haptic; screen readers hear "selected"). Footer: "You'll be on this profile after restoring, and it can't be deleted. All profiles are kept, and any with the same name gets a number. You can delete the others in Profiles, from your profile in Settings." Then **Restore**. With nothing to add: "Everything in this export is already on this phone." Done: "Added 3 books" and "2 books were already here and got what they were missing.", with a success haptic.
- Log's empty state button reads **Import a library**.
**Bloom pages**
- **Bloom** (2026-11-30, user's request: "make the bloom screen a moving gradient, full screen… the text are on bubbles"; replaces the 0.10.0 hero and four sections). Opened from the chip on Me and from Settings (in Me's stack), and from the book view's "How to earn" and a Bloom notice (in Log's stack, so back returns to the book or to Notifications). Each Bloom page draws its own **Back** button, on a bubble at the top of the sky (`BackButton`), instead of a system header. In Log's stack it opens the way the book view does (`containedTransparentModal`, fading in), because anything pushed after the book view is otherwise an iPhone sheet that covers the dial and has no back button. **Edit book** draws the same Back button in its header for the same reason.
  - **The sky** (`BloomSky`): a diagonal gradient over the whole screen (`gradients.bloomSky.light` / `.dark`) with three soft patches of colour, each 130% of the screen's width, drifting straight there and back over 7, 9 and 11 s (a 14, 18 and 22 s loop). Only transforms move. It rests while the screen isn't in front. Reduce Motion: still.
  - **Bubbles:** everything written sits on one: `bubble`, `radius.lg`, 16 pt padding, no shadow or border.
  - **Top to bottom:** the balance in a round 192 pt bubble (flower, number in `display` `bloom`, "Bloom"), counting up from what it last showed in 500 ms; a pill "36 of 40 everyday Bloom left today"; **Recent**, the newest 4 rows ("+10 Started Middlemarch" with "2 hr ago" under it), or "Nothing yet."; **Ways to earn**, the 4 that pay most; **What it opens**, "Open a new cover for 20 Bloom. Each is a real edition of your book, with a rarity of its own." and "Bloom stays on this phone. It can't be bought, sent or traded."
  - **View more** (a 52 pt row in `buckram` with a chevron, said as "View more history" or "View more ways to earn"): under Recent only when there are more than 4 rows; always under Ways to earn. Each opens its own page over the same sky, headed in a pill. **History:** every row, one bubble per day ("Today", "Yesterday", then the date). **Ways to earn:** a **Reading** bubble and an **Every day** bubble, with what is left of each daily limit ("Chat messages: 6 of 10 today"), "Everyday use: 36 of 40 Bloom left today" and the daily cap in words.
- **On the book view:** under the carousel "Unlock for 20 Bloom", and "or 40 for better odds" while you have 40. The locked card holds a "Better odds · 40" switch once you have 40. With too little, the card says "You need 20 Bloom. You have 12." with a "How to earn more" link to this screen, and holding it plays a short "no" haptic instead of starting.
- **Bloom earned shows on the dial** (2026-11-30, user's request: "I want the navbar to function as an indicator"; replaces the "+5 Bloom" pill). For 1.5 s the dial's face cross-fades (`duration.quick`) to the flower over "+5" in `bloom` `headline`, while a round gradient, `bloom` into `gilt` into clear, glows out from under the dial: it grows from 80% to 240% of 128 pt as it fades in and out. The dial, ribbon and gems don't move. A light haptic, and screen readers hear "+5 Bloom" once (the welcome's words too). It never takes a touch. It waits while the dial is hidden (keyboard, Chat, a full-size cover), open, or under the launch reveal and intro; earnings that land close together merge. Opening the dial puts it away. Reduce Motion: the gradient only fades, at one size. Celebrations off: no signal and no haptic; Haptics off: no haptic.

**Debug** (development builds only).

**Privacy & Security** (`PrivacyScreen`, 0.9.2; renamed 2026-12-01)
- **Internet lookups:** Ask each time, Always allow, Never, with the footer saying what is sent to Open Library.
- **Visible nearby**, as below.
- **People nearby:** **Remember people nearby** (on by default) and **Clear nearby history** in `danger`, with "People keeps the phones that come near yours, with when, on this phone only. Off, new ones aren't kept." Clearing asks first.
- **Blocked people** (with the count) and **Permissions**.
- **Blocked people** (`BlockedScreen`): each name, or short address, with **Unblock** in `buckram` (44 pt) on its right. Footer: "A blocked person's messages don't reach this phone.", or "No one is blocked."
- **Permissions** (`PermissionsScreen`): **Bluetooth** ("Location (for Bluetooth)" before Android 12) and **Camera**, each Allowed, Not allowed or Not available, then **Open phone Settings** as a centred accent row. It reads again when you come back to the app and never asks.

**Name** (0.8.0)
- One field, "Name", focused, with "Your circles see this. They get the new name when they next sync with you." under it, or "Use 2 to 32 characters." in `danger` while it is too short. **Save** is enabled once the name is valid and different.
- Saving keeps the name on this phone and writes it to your profile in every circle. A circle that can't be written just then keeps the old name until the next rename.

**Picture** (Profiles and Bloom)
- A large preview of your picture.
- **Emoji (`EmojiPicker`, also in Edit profile and onboarding):** Initials and the ten emojis as 44 pt discs on your colour, the chosen one ringed in `ink`. On iPhone the ten are scaled and centred to look the same size (`EmojiFace`). Last, a dashed **+** opens, in place, a field for any one emoji from the keyboard, or up to three letters (1.2), and **Add**: it joins the others and is picked at once. Anything else says "It takes one emoji, or up to three letters. Try again." The last 12 of your own stay in the picker. Footer: "Your circles see your emoji or letters."
- **Colour:** the eight bindings as discs, the chosen one with a check; the footer names it. Until you choose, your colour is the one hashed from your address.
- No photos since 1.1. Every choice saves at once.

**About** (Profiles and Bloom)
- One field, "About", focused, placeholder "Slow reader, loves Russian novels", up to 80 characters. The footer explains it, and shows "{n} left" in the last 10 characters. **Save** is enabled once the text has changed. Circles get it when they next sync with you.

**Appearance** (`AppearanceScreen`; Look and feel from 0.8.0 to 0.16.0)
- **A preview card** on `highlight` (the leaf in Old book, the Welcome colour in the other themes): a small dial ringed in the accent with the Me icon, "Chapter One" in `title2`, and one line in `bodySerif`. It redraws as you choose.
- **Theme** (2026-12-01): five radio rows, **Old book**, **Sky**, **Mauve**, **Sage** and **Lavender**. Each starts with three overlapped 24 pt dots (page, accent, Welcome), ringed in `faint`; the picked row has the check. A tap changes the whole app at once. Outside Old book the footer reads "Sage has its own accent. Your profile keeps its colour, which friends still see." (with the theme's name).
- **Appearance:** System, Light and Dark, as before (moved here from Me).
- **Accent** (Old book only): the eight accents as 32 pt discs in a row, the chosen one ringed in `ink` with a check in `onAccent`. **Since 0.11.1 the accent is the colour of the profile you're on** (user's decision): switching profile on Me recolours the whole app, and a pick here recolours that profile. Colours other profiles wear sit at 25% and can't be picked. Footer: "{Colour}, the colour of your {label} profile. Each profile wears its own; a colour another profile wears can't be picked."
- **Dial**, with the number of gems on it ("3 gems"), opens **Dial**.
- **Intro animations** (called "Show the dial on launch" until 0.9.3), with the footer "After you first set up, the dial fans out once to show it holds the tabs." Haptics and Celebrations moved to their own page on 2026-12-01.
- Everything here is saved on this phone only and read before the launch layer goes, so the app opens in it.

**Dial** (0.9)
- **Your gems:** each earned gem in the dial's order, with its tab icon (accent when on, `faded` when off), its name, Move up and Move down arrows, and a switch "Show {gem} on the dial". Me has "Always on" instead of a switch. Footer: "The dial shows the gems that are on, in this order, left to right. Me always stays. Kept on this phone only."
- **Still to earn:** gems not earned yet, faint, with how to earn them ("Earned once you are in a circle with someone else, or someone invites you to a meetup.").
- Screen readers get Move up and Move down as actions on each gem.

**Debug** (development builds only, not restyled)
- Address, transports, neighbours, BLE peer count, the document name test, the raw reading document, the open circle's document sizes (largest first, those over 24 KiB marked), and the last 50 mesh events.

## 3. Loading

### Launch (0.5.0)

1. **Native launch screen.** The three readers, 160 pt and centred, on `paper`, on both platforms (white on the dark paper in dark mode). Android 12+ draws the same from its splash theme. The home-screen icon is the same picture in small, so icon, launch screen and app share one set of colours, and the launch screen stays over the app until the app draws the same picture itself.
2. **The reveal.** React draws an identical paper layer with the logo in exactly the same place, so the hand-off doesn't show. It stays while the app opens its storage and reads the identity.
3. When that finishes (and at least 300 ms after first paint; on a phone that has set up, also once the library has loaded and the Reading now covers in view have drawn, 3 s at most; the intro's large cover is gone since 0.11.1), the paper layer **fades** over 200 ms (1.0.0, at the user's request; until then the logo zoomed toward you and spun). Log's covers are already in place under it (0.11.1).
4. **With Reduce Motion:** the same fade.
4a. **First launch, onto Welcome (0.6.1, at the user's request):** no zoom. Welcome draws its logo exactly over the launch logo (centred, at the launch size), the layer goes, and the logo glides 750 ms with an ease-in-out curve, after a 150 ms pause, into its place above the title, shrinking to 120 pt. The title fades up 8 pt over 600 ms about 500 ms in, then the tagline and the line, 350 ms apart. "Get started" is there from the start (1.0.0, at the user's request). If Welcome hasn't placed its logo within 1.5 s, the layer leaves anyway. With Reduce Motion the layer fades as in step 4, the logo stays put, and the words only fade, 150 ms apart.
5. **If storage fails to open:** the logo stays, and under it: "Stoddle couldn't open its storage. Restart the app to try again." Screen readers read the message; the logo alone is hidden from them.

Today, until the restyle, the paper launch screen gives way to the grey app background. The restyle makes them match.

### Sync starting

The app opens before the mesh is running. One quiet indicator covers that:

- A thin `faded` line under the header of Home and Room, "Starting sync…", with a small spinner. It disappears when the mesh is up.
- If the mesh fails, the same line turns `danger`: "Sync isn't running. Tap to try again."
- Actions that need the mesh while it starts wait for it instead of failing. Today they show "You're not connected to them yet", which is wrong in this case.

### Waiting for data from other phones

Data in a room arrives from other phones, so "loading" can mean waiting for a friend to come near. Those states say so instead of spinning forever:

| Waiting for | Shows |
| --- | --- |
| The book details in a room you just joined | A cover skeleton, then "Waiting for the book details to sync. Stay near someone in the room." |
| A member's name | Their short address (`off1abcd…wxyz`) until the name arrives |
| A member's reading | "Not synced yet" in Members, and they are left off the board until it arrives |
| Events in a new room | The usual empty state. Nothing distinguishes "none" from "not synced yet" (see section 5) |

### Skeletons and busy states

- **Skeletons** are `rule`-coloured shapes in the layout's real sizes: a cover and two lines for a room row, three bubbles for chat, a square for the QR. There's no shimmer; a single 1.2 s opacity pulse is enough, and none with Reduce Motion.
- **Buttons** that start work show a spinner in place of their label and stay the same width, so nothing jumps. Today this is missing on: Create room, Invite while sending, Save in the sheets, Bluetooth's "Try Again", Accept on Home.

## 4. Walkthroughs and user flows

> The main flows as first written, before circles and the library; names such as Home and room are from then. The in-app walkthroughs that shipped in 1.0.0 follow `docs/SPEC.md` F10.

0. **Moving between tabs.** Hold the dial, turn your thumb toward a tab until it lights, and lift. Or tap the dial and tap a tab. Lift at the centre, or tap outside, to stay where you are.
1. **First launch.** The logo reveal, then Welcome ("Get started"), then why the phone asks, then choose a name and "Continue". The system asks for Bluetooth, nearby devices (Android), notifications (Android) and the camera. Then the empty Home.
2. **Create a room.** Home: "Create a room". Fill in the name, book, pages and dates (and, after the restyle, the binding). "Create room" opens the room as admin.
3. **Invite a friend: the admin.** Room: "Invite", then scan the friend's code on their Me tab, then "Invite sent". When their phone accepts, the app adds them to the room. Each phone has to be near the other.
4. **Invite a friend: the friend.** Me: show your code. A card on Home: "{admin} wants to add you to {room}". Accept, and the room appears on Home within about 2 minutes. The book arrives when it syncs.
5. **Chat and spoilers.** Room, then Chat, then send (with an optional chapter) and Reply. A friend who is behind sees "From page {n}. Tap to reveal".
6. **Log reading by hand.** Home's "Log" pill, or Room's "Log" tile, or the Log tab. The sheet comes up: end page, minutes, Save. Progress, streak and the board update.
7. **Log with the timer.** Log reading: Start timer; the minutes wheel moves. Read (lock the phone if you like), then turn the page wheel and Save.
8. **Fix a mistake.** Log, then History, then tap a session. Change it and Save, or "Delete session" and confirm.
9. **The board catches up.** Two members read apart, then meet. Within about 2 minutes both phones show the same board.
10. **Plan a meetup.** Events: "+" (or "Plan a meetup"). Choose the room, title, place, time, an optional cap, an optional repeat, and the host. Save. Every member's phone shows it once synced.
11. **Answer a meetup.** Events, then the meetup, then Going, Maybe or No. Going is blocked when the meetup is full.
12. **At the meetup: the host.** 30 minutes before, the banner says to keep the app open. At the start, the host taps "Open check-in" and watches the "Checked in" list fill. They tap "Close check-in" when done.
13. **At the meetup: a member.** The banner says "Check-in is open". Open the meetup and tap "Check in" while near the host's phone. You get a stamp, and Me's "Events attended" goes up by one.
14. **Change roles, remove, leave.** Members, then tap someone (admins), then the action sheet. Or Room, then "Leave room". The last admin must promote someone first.
15. **Bluetooth turned off.** The "Bluetooth Access Is Off" screen, then "Open Settings", then come back and "Try Again".
16. **Reset this phone.** Me, then "Reset this phone", then confirm. You get Welcome and a new address.
17. **A message through a middle phone (M5).** A and C are out of range of each other, with B between them. A's message and logged session reach C within about 2 minutes. Members shows each person's "Last synced" time.

## 5. Questions to settle

Settled questions are recorded in `docs/DEVIATIONS.md`; parked ones are in `docs/IDEAS.md`.

1. **Events tab: "nothing planned" vs "not synced yet".** Should a room you just joined show "Events from this room appear once it syncs"? This needs a signal that the room's events doc has synced at least once.
2. **Wi-Fi Direct on iOS** is still undecided (see `docs/DEVIATIONS.md`). It doesn't change any screen, only how fast iPhones sync with each other.
3. **Chapter field in Chat.** Keep the chapter after sending (handy when chatting through one chapter) or clear it? Today it stays, which may be an accident.
