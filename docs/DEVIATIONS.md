# Deviations from the spec

Where the code differs from `docs/SPEC.md`, and why.

## Session pruning uses whole ISO weeks

The spec says to drop sessions older than 8 weeks. The code keeps every session from the ISO week containing the date 56 days ago onward, so up to 9 weeks can be retained. Week rollups and day totals are recomputed from retained sessions on edit and delete, and cutting a week in half would lose minutes from its rollup.

## Project setup (M0)

- Jest, ESLint, TypeScript and Prettier stay at the versions the React Native 0.88.1 template pins (Jest 29, ESLint 8, TypeScript 6, Prettier 2.8.8). The spec's `npm install -D` would install newer majors than `@react-native/jest-preset` and `@react-native/eslint-config` support.
- `react-native-nitro-modules` and `react-native-nitro-image` are added as direct dependencies because `react-native-vision-camera` 5 needs them and autolinking only sees direct dependencies.
- The Podfile raises any pod target below iOS 15.1 to 15.1, because Xcode 27 rejects the 9.0 and 13.0 that `RNDeviceInfo` and `MeshSdk` set on their resource bundles.
- The generator was run with `--package-name com.dankat.stoddle` so the native identifiers match `APP_ID`.
- The tab names come from the design doc in the repo root, because the spec says "five tabs" without naming them: Home, Room, Log, Events, Me.
- iOS adds `UIBackgroundModes` with `bluetooth-central` and `bluetooth-peripheral`, which the SDK's iOS guide marks as required for reliable BLE and the spec does not list. It omits the guide's `NSBluetoothPeripheralUsageDescription`, which only applies below iOS 13, while React Native 0.88 requires 15.1.
- Android declares `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` up to API 32. The SDK manifest leaves them to the app. Android ignores a fine-location request without coarse on API 31 and 32, so `permissions.ts` must request both in M1.
- `targetSdkVersion` is 36, so the SDK's `ACCESS_LOCAL_NETWORK` requirement for API 37 does not apply yet.

## Mesh core (M1)

- `OfflineProtocol` is created with `data: { enabled: true }`, which the spec's config omits. The SDK's data layer is off by default and every `DataStore` call fails until it is on.
- `MeshService` gains `wipe()` for "Reset this phone", and `debugInfo()`, `probeDocName()` and `onDebug()` for the debug screen. The spec's interface has no way to reach them.
- `MeshError` gains `BLUETOOTH_DENIED`, so the app can show the screen the spec asks for when Bluetooth is denied.
- Migrations are numbered TypeScript modules holding SQL, not `.sql` files, because Metro does not bundle `.sql`.
- `@react-native-clipboard/clipboard` is added for the Me screen's copy button. React Native core has deprecated its own clipboard.
- `POST_NOTIFICATIONS` is requested with `requestNotifications`, because `react-native-permissions` has no constant for it.
- `group_message_partial_failure` carries no message id, so it cannot map to `chat_status` directly. M2 decides how to attribute it.

### Confirmed against SDK 0.32.0 types

- `DataValue` is a subset of the SDK's type. `mapGet` rejects the SDK's `float`, `bytes` and `attachment` kinds, which the app never writes.
- `mapDelete`, `acceptConnectionRequest` and `rejectConnectionRequest` exist with the signatures the spec assumed.
- `neighbor_discovered.peer_id` is the peer's `off1…` address, per the SDK's peer-discovery guide.

### Still to confirm on phones

- Confirmed on phones (2026-11-11): the SDK accepts `p.<address>`, so the spec's name stays. The debug probe at first reported "Refused: document rc-doc-name-probe/p.off1… was removed; create it again to reuse the name". That came from the probe itself: each run removed its space with `removeSpace`, which leaves a tombstone, so the next run was refused. Member names and update times, read from the same documents, worked in real rooms. The probe now calls `createDoc` first and cleans up with `deleteDoc`, which leaves no tombstone. Nothing in the app removes a member document.

## Rooms and chat (M2)

- `setInterest` is called while the mesh runs, and the mesh is not restarted when a room is added. SDK 0.32.0 documents that a call after `start()` applies immediately and asks peers for what it adds. A phone test confirms it.
- (Since 1.1 Android uses ZXing instead: see "No metrics to Google".) QR scanning uses Vision Camera's core detector on iOS and `react-native-vision-camera-barcode-scanner` on Android, because the core detector is iOS only. That package is unlinked on iOS in `react-native.config.js`, because its Google ML Kit dependency stops the app building for Apple Silicon simulators. ML Kit is proprietary, so M6 must replace it on Android or drop F-Droid.
- `MeshService` gains `roomInfo()` and `watchRoom()`. `member_added` carries the room name when the SDK gives one.
- Connection requests and acceptances carry MLS key packages, and the receiver imports them, as the SDK's peer-discovery guide shows. The SDK refuses an invite with "No key package available" otherwise.
- Migration 002 adds `outbound_ids.failed`, so "failed only if every recipient fails" can be tracked, and `messages.quote_sender` and `quote_text`.
- `ChatEnvelope` gains an optional `quote` with the replied-to sender and text. Each recipient gets a different SDK message id, so a reply cannot be matched to its original by id on other phones.
- A reply's `page` is the higher of the sender's page and the quoted message's page, so a quote cannot leak a later page past the spoiler guard.
- Chat is ordered by `ts`, then `id`, always. `group_message_received` has no Lamport clock in the 0.32.0 types.
- `rooms.last_read` stores the highest SQLite `rowid` read, not a time. Mesh messages can arrive hours after their sender's timestamp, which would make a time comparison miss them.
- The spoiler guard replaces the text with a tap-to-reveal block rather than visually blurring it. React Native has no built-in text blur.
- Dates on the new-room form are typed as `YYYY-MM-DD`, because the spec's package list has no date picker.
- Pending connection requests are held in memory, so one that arrives and is not answered before the app closes must be sent again.

### Confirmed against SDK 0.32.0 types (M2)

- `group_message_received.timestamp` is a string with no stated unit, so seconds, milliseconds and ISO text are all accepted. There is no `lamport` field.
- `group_message_partial_failure` has `failed_members` and `succeeded_members` but no message id, so it cannot be tied to one message. Delivery status comes from the per-recipient `message_delivered` and `message_failed` events instead.
- `group_message_delivery_report` reports relay broadcasts only, so it does not apply to a nearby-only app.
- `group_member_added` fires on all participants, including the invitee when the Welcome lands, and carries an optional `group_name`.

### Still to confirm on phones (M2)

- Confirmed on an iPhone and an Android phone (2026-11-11): `setInterest` after `start()` works (a joined room showed its book without a restart), and a connection request to someone already connected still shows the card and joins the second room. The three-phone part of the M2 gate is still open.

### Open questions

- The spec has no rename screen, so `renameRoom` is unused and the app does not listen for `group_renamed`.
- Whether to enable the `wifiDirect` slot on iOS. The SDK's `mesh-networking` skill (registry 0.32.0) settles what it does: Wi-Fi Direct groups form only between Android phones; on iOS the slot is a Network framework peer stream between iPhones over the local network or AWDL; an iPhone and an Android phone meet over Bluetooth LE, or on a shared Wi-Fi network where Android also advertises `_offlineprotocol._tcp`. So enabling it on iOS adds only iPhone-to-iPhone LAN/AWDL sync and cannot affect the mixed-phone gates, which run with Wi-Fi off. The code keeps the spec's config (Android only) until the user decides. Note that an Android phone with the slot on advertises its address to every device on a shared Wi-Fi network.

## Platform parity

iOS and Android are meant to look and work the same. These were aligned on 2026-11-11:

- Light and dark on both (since 0.6.1, at the user's request): both follow the phone, or the System / Light / Dark choice on Me, which `src/stores/appearance.ts` saves on the phone and hands to `Appearance.setColorScheme`, so native pickers, alerts and the keyboard match. iOS no longer sets `UIUserInterfaceStyle`; Android uses a DayNight AppCompat theme with `values-night` and `drawable-night-*` resources. One navigation theme per palette from `src/ui/navigation.ts`.
- The launch screens follow the phone's own setting, not the choice on Me, which the app only knows once it is running. With the phone dark and Me set to Light (or the other way round), the launch screen and the app differ for a moment at start.
- iOS gives React's root view and the window the launch screen's paper (`LaunchPaper` in the asset catalog), so no white or black frame shows between the launch screen and React's first frame.
- React Native's Appearance module reads light or dark once, from the key window, and on a fast (release) launch it does so before the scene is in the foreground. It then settles on light, and the app drew light on a dark phone. `SceneDelegate` sends it the window's real style when the scene connects, enters the foreground and becomes active. Following the phone sets no override at start-up.
- `SceneDelegate` lays the launch screen itself over React's root view until React mounts its first view (the reveal layer, drawn the same), then removes it 0.2 s later, once the reveal's logo image has decoded. Without it the logo blinked out for a few frames between the launch screen and the app.
- The launch reveal waits for both storage and the saved Appearance choice, so the theme never changes after the logo has gone.
- Dev builds turn off Metro's "Downloading…" banner (`RCTDevLoadingViewSetEnabled(false)`), which is white in either theme. A dev build now opens like a release one, only slower.
- In the simulator, a Debug build's launch screen showed light on a dark phone; a Release build showed the dark one. Judge the launch on a Release build or a phone.
- Android keeps `uiMode` in `configChanges`, so choosing Light or Dark on Me doesn't restart the activity; the system navigation bar takes the new colour on the next launch.
- Launch: the round blue icon on white. Android 12+ draws this itself from the adaptive icon; iOS uses `LaunchIcon`, cut from the app icon to the same circle.
- Stack headers are centered with a back arrow and no back title on both. The tab bar hides while typing on both.
- Chat lifts its input with `KeyboardAvoidingView` padding on both, offset by the real header height, because Android draws edge to edge and `adjustResize` no longer resizes the window.
- Both platforms ask for the camera at onboarding, as the spec's setup section says. Refusing it never blocks sync; the Invite screen asks again or opens Settings.

These differences remain because a platform requires them:

- `wifiDirect` is on for Android only (see the open question above).
- Android 13+ asks for notifications, for the SDK's keep-alive notification, and for nearby devices.
- The QR detector: Vision Camera's core on iOS, ML Kit on Android. Both hand the raw text to the shared `parseInviteCode`, so the result and the error are the same.
- The system font and the system alert dialogs follow each platform.

## Look and feel (2026-11-11, restyled in 0.6.0)

- The layout follows Apple's Human Interface Guidelines on both platforms, so the two apps match: inset grouped lists, Apple's text sizes, 44-point tap targets, safe areas on every screen, and a custom action sheet (iOS style) for member actions instead of each platform's own. Since 0.6.0 the look is the old-book one from `docs/DESIGN.md` (see "Restyle" below); the structure did not change.
- Dates use each phone's own picker (`@react-native-community/datetimepicker`): Apple's inline calendar on iPhone, the system calendar dialog on Android. The user chose this over an identical custom calendar. Dates are still stored as `YYYY-MM-DD`; the start defaults to today.
- `react-native-keyboard-controller` moves screens clear of the keyboard the same way on both platforms; Android draws edge to edge, where `adjustResize` no longer works. It needs `react-native-reanimated` and `react-native-worklets`, with the worklets Babel plugin.
- Chat hides the tab bar, as Messages does, so the composer sits on the keyboard.
- The Room screen shows a schedule bar from the book's start and target dates (`domain/readingWindow.ts`). This is a view of existing data, not the M3 stats.

## Logo and launch (0.5.0, 2026-11-16)

- The user's new logo, a brushed circle with three readers, replaces the blue book icon. `assets/brand/logo.png` is the source; `scripts/make-icons.sh` makes every icon and launch image from it.
- Home-screen icons show the logo as drawn, white on black. Android's adaptive icon puts the cut-out circle inside the 66 dp safe zone on black.
- Launch shows the cut-out circle at 160 pt on the design's paper colour (`#EFE6D2`) on both platforms: the iOS storyboard, the Android 12+ splash (an inset drawable keeps it at 160 dp), and a layer-list window background before Android 12.
- On a first launch (0.6.1, at the user's request) the reveal hands the logo to Welcome instead of zooming: `LaunchReveal` takes `handoff` and exposes `useLaunchHandoff()`; Welcome measures its logo, starts it at the screen's centre and the launch size, calls `release()`, and glides it into place once the layer is gone. The tagline "Read near the people you read with." is new, written for this change.
- `src/ui/LaunchReveal.tsx` draws the same logo in the same place over the app while it opens storage, then zooms it toward the reader to reveal the app. It only fades with Reduce Motion on. A storage failure keeps the logo up with the message. The user asked for this animation; the spec doesn't mention one.
- Jest uses Reanimated's resolver (`jest.config.js`), because Reanimated 4's mock otherwise loads the native worklets module.
- Since 0.6.0 the app's background is the same paper as the launch screen, so the reveal no longer changes colour.

## Restyle (M4.5, 0.6.0, 2026-11-16)

Built from `docs/DESIGN.md` and the Stoddle design system. The user asked for it before the M3 and M4 phone checks had run, so those checks now run in the new look.

- **Theme.** Every colour, radius, padding, text style and shared size is in `src/ui/theme.ts`. The debug screen keeps its own text sizes, because the design leaves it alone.
- **Literata** Regular, Italic and SemiBold are bundled as static TTFs (508 KB together, under the design's 1 MB limit, so they are not subset). They sit in `assets/fonts/` with their licence, are copied to `android/app/src/main/assets/fonts/`, and are listed in the Xcode project and `UIAppFonts`. The files have lining figures by default and a tabular set, which numbers that change use.
- **Bindings.** `meta.palette` in the room doc, as the spec's data model says. `src/domain/bindings.ts` holds the eight names and the title hash; the order of the list is fixed, because the hash indexes it. New room writes the key only when the admin picks a binding, so a room nobody picked for keeps following its title.
- **Avatars** use the eight binding colours, picked by a hash of the address, in place of the old bright palette. The avatar picker in the design system is a parked idea and is not built.
- **Headers** keep the centred inline title, now in Literata. The design system's mock-ups show large left-aligned titles on the tab roots; that would change the layout, which the milestone says stays.
- **Room.** The actions are a group of rows, as in the mock-ups, instead of four tiles. The admin alarm stays above the title page, as DESIGN.md lists it; the mock-up shows it below.
- **The other room's timer** keeps "Stop that timer". Since then, starting a timer while another book's runs asks first ("Stop the Timer for …?") and says its minutes are not logged.
- **Chat's chapter field** still keeps its text after sending (`docs/DESIGN.md`, section 5, still open).
- **Invite** keeps the camera screen up after sending and reports "Sending the invite…" and "Invite sent" in the panel, with "Scan another".
- **New room** opens the new room when it is created, as DESIGN.md asks, instead of going back to Home.
- **Sync starting.** `meshReady()` in `src/stores/identity.ts` makes every action that needs the mesh wait while it starts (up to 20 seconds) instead of failing. If sync is not running at all, the error says "Sync isn't running. Check Bluetooth is on, then try again." in place of "You're not connected to them yet".
- **Home** reads the rooms from the phone before sync is up, and shows the shelf skeleton until that read finishes.
- **Motion.** The check-in stamp, the leaderboard's 250 ms move and the timer's gilt dot use Reanimated. With Reduce Motion on, the stamp only fades, the dot and skeletons stay still, and Reanimated skips the layout move.
- **Tab bar (0.6.1).** The user asked for per-tab icon moves and live badges; neither is in the spec. `src/ui/TabIcons.tsx` draws each tab icon as stacked layers so one part can move with Reanimated; the paths are shared with `src/ui/icons.tsx`. `src/features/MainTabs.tsx` counts plays per tab from `tabPress` (the open tab) and `focus` (a new tab), skipping the first focus under the launch reveal. The badges use React Navigation's own badge, which pops in with a 150 ms fade and scale even with Reduce Motion on; that small scale is accepted. The user decided against a Nearby tab and a floating Log button.
- **The dial (0.7.1).** The user asked to replace the tab bar with one round button that fans the tabs out when held and picks one as you turn your thumb around it, with haptics. This changes the locked look in `docs/DESIGN.md` §2 ("no floating button"), which now describes the dial. It is a custom `tabBar` for the same bottom-tab navigator (`src/features/NavDial.tsx`), so tab state, `tabPress` listeners, pop-to-top and the jumps from Home and Circle work as before. The geometry is pure and tested in `src/domain/dial.ts`.
  - **Two native packages.** `react-native-gesture-handler` 3.4.0 tracks the hold and the turn on the UI thread; 3.5.0 was under two weeks old. `react-native-haptic-feedback` 3.0.0 plays the ticks through `src/ui/haptics.ts`, the only file that imports it; React Native's `Vibration` can only buzz on iOS. Neither talks to the network. The haptics package adds Android's `VIBRATE` permission, which needs no prompt. Both need a reinstall on the phones.
  - **Space.** The dial floats over the screen, so every tab's `sceneStyle` keeps its space clear at the bottom. Chat sets that padding to 0 while it is open and puts it back by hand: `setOptions` overrides the navigator's options key by key, so `undefined` would drop it.
  - **Android touches.** The dial's layer fills the screen with `box-none`, so the fan's tabs sit inside its bounds, where Android delivers touches.
  - **Screen readers.** The dial is one adjustable control (swipe up or down to change tab) with named actions, in place of five tab buttons.
  - **Jest** stubs Worklets' `getUIRuntimeHolder`, which the JS build of Worklets that Jest uses doesn't support, and mocks the haptics package.
  - **Seen on the iOS simulator (2026-11-17), light and dark:** hold, turn and release to each tab, cancel at the centre, the sticky tap, and tapping a tab on the open fan. The hold activates about 220 ms after touch-down. Haptics, Android and VoiceOver are not checked yet. To drive the dial with Appium, use XCUITest's `mobile: dragFromToWithVelocity` (or `dragFromToForDuration`): W3C pointer actions are cancelled by the system before the hold activates, which real touches are not.
- **Not built:** the cloth grain over a binding (optional in DESIGN.md), and the four M4 icons (calendar check, location pin, clock, repeat), which no screen in section 2 uses.
- **Invite not delivered.** The SDK's `connection_request_undeliverable` event now turns the Invite panel's "Invite sent" into "Invite not delivered yet" until the other phone accepts. The SDK calls it a status, not a final failure, and keeps retrying, so the app does not offer a resend. Checked against the 0.32.0 types; not yet seen on phones.
- **Copy.** Changed as the design's examples show: "From page {n}. Tap to reveal", history rows on two lines ("28 minutes, with the timer"), "pages an hour" and "pages a day", "Not enough yet" where a figure can't be worked out, and group headers in sentence case.

## Privacy: nothing leaves the phone (2026-11-11)

The spec's promise is that no data leaves a device except to nearby room members' phones. How the app keeps it:

- **No server traffic.** The internet and Nostr transports are off, and the SDK's telemetry, which uploads only after `enableTelemetry` is called with a key, is never enabled. A test in `__tests__/mesh/OfflineMeshService.test.ts` locks this in.
- **Keys.** The SDK keeps identity and encryption keys in the iOS Keychain as "after first unlock, this device only", so they are never in a backup, and keeps its own state out of iCloud backups.
- **App data on iOS.** Rooms, names and chats live in `Library/Stoddle/`, which `AppDelegate.swift` marks as excluded from iCloud and computer backups before React starts. Builds up to 0.3.0 kept the database directly in `Library/`, which backups include; 0.3.1 moves it on first launch.
- **App data on Android.** `allowBackup="false"` stops cloud backup up to Android 11, and `data_extraction_rules.xml` stops cloud backup and device-to-device transfer from Android 12.
- **Logs.** Release builds only log error messages, never message text. The debug screen and its event log exist only in development builds.
- **In git.** `scripts/check-sensitive.sh`, through `.githooks/`, refuses commits with signing material, keys, tokens, personal emails, iPhone UDIDs or real device addresses. All commits use the GitHub noreply address, and the history was rewritten to it on 2026-11-11.

## Logging and stats (M3)

- The Log tab is where logging lives: book progress, the timer, every personal stat, the weekly chart and the editable history. The log sheet also opens from a **Log** button on each Home row and on the Room screen, as the spec asks ("opened from Home or Room").
- The SDK has no typed reader for list items or map keys, so a member's sessions, weeks and days come from `docJson`, documented only as "plain JSON". `memberLogFromDoc` accepts values either typed (`{ kind, value }`, as written) or plain, and the debug screen shows the raw doc so a phone run confirms the shape (M3 step 1).
- Editing or deleting a session rewrites the whole `sessions` list (delete all, push all). Only the member's own phone writes that list, so a rewrite cannot race another writer; a plain log only pushes.
- The reading timer is kept in the `kv` table, so it survives the app closing. Stopping it rounds to whole minutes, at least 1.
- Stats recompute 300 ms after the last `doc_changed` for the open room, and whenever the room's members or book reload.
- The three-phone gates (M2 and M3) were postponed by the user on 2026-11-12 and are run with two phones for now.


## Events (M4)

- **Check-in needs the host to open it, with the user's approval (2026-11-16).** F6 says check-in enables only if a `neighbor_seen` for the host arrived in the last 5 minutes. The SDK announces a neighbour once, when the link comes up (SDK 0.32.0 README, "Identity contract"; the iOS and Android peer sessions announce once per address), so a host who stays in range all evening would lock check-in after 5 minutes. Instead:
  - The host taps **Open check-in**, which writes `<eventId>.<n>.<host>.open` (epoch ms; `0` once closed) in the `rsvp` doc. Only the host's own key counts, so the "own keys only" write rule holds. Opening is allowed from 30 minutes before the start, the event-mode window. Opening also writes the host's own `.in` key, since the host is at their own meetup.
  - A member can check in while it is open, inside the occurrence's start and end, and while the host is near: linked to this phone now, or lost no more than 5 minutes ago (`domain/presence.ts`, fed by `stores/nearby.ts`).
  - Any link counts, as the user chose: Bluetooth, Wi-Fi Direct, or the same Wi-Fi network (the SDK's LAN discovery). Someone on the venue's Wi-Fi but elsewhere in the building could check in.
- **The Android foreground service needs no app code.** M4 asks to run the SDK's foreground service during event mode. SDK 0.32.0 starts `MeshForegroundService` itself whenever the mesh starts on Android and stops it on `stop()`. It has no JS API, its notification text is fixed ("Mesh Active"), and its manifest entries (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CONNECTED_DEVICE`, `WAKE_LOCK`, the service) merge from the SDK's own manifest. The notification's **Stop** button stops the mesh; the app starts it again the next time it comes to the foreground.
- **Event mode** keeps the mesh running rather than starting anything new: a 30-second clock (while the app is open) shows the banner from 30 minutes before a meetup until it ends, and restarts the mesh if it has failed. Phones at the meetup then catch up on every room document by themselves.
- **The Events tab lists every room's meetups**, as the user chose; the spec doesn't say. Planning asks for the room when you are admin of more than one.
- **Editing a repeat.** The spec says changing a repeat's start or interval creates a new event id. The old series then ends at its last meetup that has started (its `until` moves to that date), or is cancelled if none has, so past check-ins keep counting. A one-off keeps its id when its time changes.
- **Cancelling a repeat cancels the whole series.** Cancelling one occurrence is a parked idea. The list shows only the next occurrence of a cancelled series, marked Cancelled.
- **Events and RSVPs are read with `docJson`**, like member docs, through readers shared in `domain/docJson.ts`; values may be typed or plain.
- **`validateEvent` takes the time zone**, so it can check that a repeat's end date isn't before the first meetup. It also requires a host.
- The spec's `MeshService` listing is out of date: the code also has `wipe`, `debugInfo`, `probeDocName`, `onDebug`, `roomInfo` and `watchRoom` (see M1 and M2 above).

## Rooms are circles (0.7.0, 2026-11-17)

- **The user renamed rooms to circles**, in on-screen text and in code: `useCircle`, `useCircles`, `CircleId`, `MeshService.createCircle`, `features/circle/`, the Circle tab, and the `circle` field on mesh events. The spec still says room.
- **Stored names stay**, so phones on 0.6 keep their data: the SQLite `rooms` table and `room_id` columns, the migrations, and the replicated `room` doc (`CIRCLE_DOC` is still `'room'`). `MeshError` still matches "room full" in SDK error text.
- **Joining by circle code reverses the invite handshake.** The joiner sends the connection request and the admin accepts it. The admin's phone already holds the joiner's key package, imported when `connection_request_received` fires, so it calls `invite` straight after `acceptConnection` and needs no `connection_accepted` back. To confirm on phones: that the SDK delivers the request to an admin the joiner was never connected to, and that `invite` works right after accepting.
- **Which admins a code names.** The circle code names up to three admins, this phone first if it is one, and the joiner asks all of them. The first to accept adds them; the others see the person already in the circle and only accept the connection.

## Demo circles (2026-11-17)

Not in the spec; the user asked for demo circles and logs on their phone. Me shows "Add demo circles" until it has run once on a phone (a Reset clears the mark). It makes three real circles through the same store calls as the screens: Arrakis Readers on Dune by Frank Herbert with a week of back-dated sessions and a meetup four days ahead, Sunday Classics on Pride and Prejudice with two sessions, and Night Owls on The Left Hand of Darkness, starting in three days. Only the phone owner's own reading is added: other members can't be faked without their phones. `useLog().log` takes an optional `endedAt` for the back-dating. Take the row out, or hide it behind a flag, before a tester build.

1.0.0 (2026-11-30): the demo also adds messages (`demoMessaging`): direct conversations, circle chats from the demo members, friends in every state, a blocked phone and phones seen lately, written to this phone only and marked with `demo_messages_added`. A phone that ran the demo before gets **Add demo messages**. Sending to a demo person is stored and marked failed, since no phone exists; Nearby now still shows only real phones.

1.1 (2026-12-19, user's request): one button adds the whole demo and then removes it, with a progress bar, and the Stoddle picks button sits under it. Add Stoddle picks on an empty Shelf and Remove Stoddle picks in Settings → Reading stay.

- **What it made is written down** (`demo_made` in `kv`) as it goes, so a run that failed or was stopped can be removed too. The separate marks and the Add demo messages and Add demo notifications rows are gone: a phone with an older demo gets newer parts by removing it and adding it again. An older demo has no record, so its circles are told by name, and its books by title and author, and only those made within an hour after a part of it ran.
- **A demo book you used stays** with what you added; the made-up reading, words, rating and review go (`demoBookUsed`). A quote kept from one counts, and so does anything in doubt.
- **One book is there twice**, The Left Hand of Darkness, so Shelf offers to merge it. Removing the demo takes both copies, or the merged one. With a copy of your own on the shelf, no third one is added.
- **Demo circles are hidden, not left.** The SDK lets no last admin leave a group and has no call to delete one, and at launch the app picks up every group the SDK holds. So the ids are kept in `circles_removed` (`kv`) and skipped. The empty groups stay in the SDK, not synced, until Reset this phone. A circle a real person joined stays, with its book; only the made-up messages go.
- **It ends with Dune in the middle of Shelf**, so its circle's painting shows behind Reading now (user's request). It used to end on the last book added, which is in no circle. Hail Mary Crew has a painting too: its book has the session waiting on the dial, so the next launch opens Shelf on it.
- **Your yearly goal stays.** The demo used to replace it with 24. It now sets one only where there is none, and takes back only its own.

## Look and feel on Me (0.8.0, 2026-11-17)

Not in the spec; the user asked for customizations on Me for 0.8.0.

- **Kept on this phone only.** The accent, font, "Show the dial on launch" and "Haptics" are `kv` rows next to the display name (`look_accent`, `look_font`, `look_dial_intro`, `look_haptics`), read before the launch layer goes. Nothing about them goes over the mesh, so other members see a circle's binding, never your accent. Reset this phone wipes them with the rest of `kv` and puts the defaults back.
- **The accent token keeps its name.** `buckram`, `buckramPressed`, `buckramSoft` and `buckramSoftPressed` now mean "the accent", so 50-odd files needed no renames. `paletteFor(scheme, accent)` swaps them per accent.
- **One font for every word.** The user chose that the picked font sets all text, controls included, not only "the book" as in the 0.6.0 restyle. Style builders get the text styles from `makeStyles((colors, type, fonts) => …)`, so a font change redraws every screen; `type` and `fonts` are no longer module exports. Bold comes from each font's SemiBold (or Bold) file instead of `fontWeight`, which Android ignores for bundled fonts. The phone's own alerts, pickers and keyboard keep the system font.
- **Renaming.** The spec stores the display name once at onboarding. 0.8.0 lets you change it: the new name is saved in `kv` and written to the `profile` collection of your `p.<address>` doc in every circle (`changeMyName` in `stores/circles.ts`). Connection requests already send the name per call, so they pick it up with no SDK change.
- **The launch intro** is a second orchestrated motion after the launch reveal; `DESIGN.md` used to allow only one.

## 0.9: library, ISBN lookup, several books per circle, dial gems (2026-11-17)

The user signed off on these changes to locked decisions and asked for all of 0.9 to be built in one go, then tested on phones together.

- **A personal library.** Logging moves from "a circle's book" to "a book in your library". The library lives in local SQLite (`books`, `book_sessions`, `book_links`) and never leaves the phone. A library book linked to a circle's book is synced into your `p.<address>` doc there after every log, edit or delete, and when sync starts: sessions from the last 8 weeks are added, rewritten or removed to match (`syncCircleLog`), so a circle that missed a write catches up. Linking a book that already has sessions shares those too. Leaving a circle keeps the book and drops the link; removing a book leaves what the circle already has.
- **The one internet call.** After a scanned ISBN, if the phone is online and the user agrees, the app sends the ISBN alone to Open Library's Books API (`https://openlibrary.org/api/books?bibkeys=ISBN:<isbn>&format=json&jscmd=data`, one GET) to fill in the title, author and pages. No identifying headers, no device or SDK data, no cover image. NetInfo checks the phone's own network state with its reachability pings switched off, so checking sends nothing. The mesh's internet and Nostr transports stay off. The ISBN can only come from the camera.
- **Several books per circle, without a doc migration.** The book the circle was created with keeps its 0.8 keys under the fixed id `main`. Added books go in the `room` doc's `books` collection, and members log them in per-book collections (`sessions.<bookId>` and so on). 0.8 phones keep working on the main book and don't see the others. Only admins add books, enforced like every other `room` write.
- **The first 0.9 launch imports each circle's main book** into the library, linked, with your retained sessions copied from the circle (older weeks are already folded into `pageFloor`, so the library starts at that page). A running 0.8 timer moves to the imported book.
- **Chat's spoiler guard reads the main book.** A message still carries one page number, compared with your page in the circle's main book (the one it was created with). Messages don't say which book they are about, so added books have no spoiler guard yet.
- **Home is gone as a tab.** Its screens are the root of the Circles tab, with the circle's own screens on the same stack. The Log tab opens first. Joining a circle adds nothing to the library (you choose "I'm reading this"); creating one adds its book, linked. "I'm reading this" links a library book with the same title and page count, if there is one, instead of adding a second copy.
- **Gems are earned from data already on the phone.** Events: any circle with two or more members, or a meetup whose host isn't you, in the events store. Demo circles hold only you and your own meetup, so they earn nothing.
- **Dial gems.** The dial shows only the gems you have earned and kept on (Me → Dial). Unlocks latch in `kv` (`gems_unlocked`); the order and the hidden ones are `kv` too (`dial_gems`), on this phone only. Hidden tabs stay registered with the navigator, so jumps from other screens still work. The launch intro was made quicker and stays in place: the dial and ribbon no longer vanish and pop back in at the start (which made the ribbon seem to disappear), the half-page fades instead of rising and shrinking, and the gems fan straight out. The user tried a spiral intro and cut-stone gems and chose round gems instead (2026-11-18).
- **Seen on the iOS simulator (2026-11-18), dark, EB Garamond:** a new install opens on Log with the empty library; the fan holds Circles, Log and Me over 75°; Add demo circles fills the shelf with the three books, linked, Dune with its week of reading (page 197); Circles lists the circles and opens one on the same stack; an admin adds a second book, chooses "I'm reading this", logs it from the circle, and that book's board shows 7%; Me → Dial hides Circles and moves Me first, and the fan then holds Me and Log; the intro brings the gems out. Two bugs were found and fixed: `ulid()` without a random source fails on React Native ("Failed to find a reliable PRNG"), and the Dial screen's arrows didn't line up. Not seen: Events being earned (needs a second member), the camera and the Open Library lookup, and sync between phones.

## 0.9.1: the iPhone lookup, and library covers (2026-11-18)

- **The iPhone always looked offline.** On iOS, NetInfo's native module never reports `isInternetReachable`. NetInfo then falls back to its own reachability ping, and because the app switches that off, it sets the value to false. So every scan said "You're offline". The app now counts the phone as online from `isConnected` alone, on both platforms. A network with no real internet ends in "Couldn't reach Open Library".
- **Library covers (user's decision, 2026-11-18).** This changes the 0.9 entry's "no cover image". With the same consent as the ISBN, once Open Library knows the book, the app makes one more GET for its cover: `https://covers.openlibrary.org/b/id/<cover id>-M.jpg`. The app builds that URL from the numeric cover id in the answer and never fetches a URL it was sent. Some covers come from the Internet Archive (`*.us.archive.org`, which runs Open Library) after a redirect, and the app allows that host and no other. The request carries no identifying headers and no ISBN. The cover is kept only if it is a JPEG or PNG under 300 KB. It is stored as a `data:` URI in the local `book_covers` table (migration 004), which goes with its book and is wiped with the rest, and SQLite is already out of backups. It replaces the cloth binding on the Log shelf, the Finished rows and the Add a book preview; the progress bar keeps the binding colour. Covers never reach a circle, and books in circles keep their bindings.

## 1.0.0: the Edit menu, a calm launch, covers from every edition (2026-11-18)

At the user's request.

- **No floating buttons.** The action circles round the book view's cover, and round a held cover, are gone. Every choice for a book is in one Edit menu (the action sheet), opened beside the title in the book view, beside Log reading on Log, and by holding a cover.
- **A calm launch.** On a normal launch the launch layer only fades, and the only motion is the reading book's cover settling from filling the screen into its shelf place. The dial's intro plays only straight after onboarding.
- **Other covers from every edition.** Other covers sends what Get details sends (the ISBN, or the title and author), then the work's Open Library id for its editions list (`/works/OL…W/editions.json`), and shows a random dozen unseen covers each time. This is one more call by the work id, which the user asked for; the list stays in memory for the launch.
- **Default tab order** is Log, Circles, People, Events, Me. Me → Dial still reorders.

## 1.0.0: details and editions with the lookup, cover unlocks (2026-11-19)

The user's decisions of 2026-11-19 (the motion and cover unlocks design).

- **Details and editions come with the lookup.** An ISBN lookup, or picking a title-search result, now also fetches the book's details and its editions list (cover ids and years) by its Open Library work id, in the same allowed lookup. Under "Ask each time" it is one ask naming all three. **Get details** and **Other covers** are gone; **Fetch details again** is in Edit book. A book already in the library without details or an editions list fetches them the first time its book view opens each launch, under the Internet setting (builder's call). The editions list is kept in `book_editions` (migration 010) on the phone only.
- **Gem rims read the cover with `jpeg-js` 0.4.4, not `react-native-image-colors`.** The spec suggested `react-native-image-colors`, but it is an Expo module (it needs `expo` installed), which this bare React Native app doesn't have. `jpeg-js` is pure JavaScript (BSD-3-Clause, no dependencies, no native code), so iPhone and Android read the same colours. Covers are JPEG `data:` URIs on the phone; a PNG cover or a cloth binding gives the binding's two colours.
- **The reveal uses `lottie-react-native` 7.5.0** (7.5.1 was under two weeks old), for two original animations made in this repo by `assets/lottie/*.json`'s generator: the lock dropping away and the edge glowing, both drawn white and tinted in the app (the lock in `faded`, the glow in the tier's colour). The tier name stamps on with the app's own `Stamp` in Literata rather than in Lottie, so it is set in the book font. The flip of the real cover is Reanimated. A Debug screen switch forces every unlock to one tier, for the phone check. *Later replaced:* the unlock redesign (2026-12-02) draws the reveal itself, and `lottie-react-native` and the two files were removed on 2026-12-14.
- **Book gems.** Log reading takes you back to Log with its sheet open, as before, and Edit and Move to open the native action sheets; only Details grows out of its gem (builder's call, to keep the Log reading sheet on Log where saving it routes to an unlock).
- **Cover unlocks.** Reading earns tokens per book and per read (a scan, each quarter with a page count, finishing with better odds, a 7-day streak, a meetup check-in); a token unlocks one edition cover with a random rarity. Unlocking fetches that one cover image by its cover id, the same call as library covers. Tokens and unlocked covers (`unlock_tokens`, `cover_unlocks`, migration 010) stay on the phone and never reach a circle. Each book's cover from before 1.0.0 is kept as "Your cover", with no tier.

## 0.9.3: shelves, the book view, People (2026-11-18)

Asked for by the user, built before 1.0.0 (the 0.9.3 plan).

- **People before 1.0.0.** The spec has no people list; the user asked for a People tab in 1.0.0. It is built from what the phone already hears: circle members, chat senders, connection requests, and neighbour events.
- **Nearby addresses are saved.** Until now `neighbor_seen` lived in memory only. The `people` table (migration 009) keeps each address seen nearby with when it was last near, on the phone only, never replicated, out of backups with the rest of SQLite. A stranger has no name, only an address (user's call). Settings can turn this off and clear it.
- **The timer leaves Log.** The timer card is gone from Log; the timer is in the Log reading sheet, and a running timer shows as a small pill on Log.
- **Book details from Open Library.** The book view's Get details sends the ISBN (or, for a book without one, its title and author, as the title search already does), and then the work's Open Library id, for the publisher, publication date, subjects and description. Only when you tap it, through the Internet setting. Stored in `book_details` (migration 008) on the phone only.

## 0.9.3 build 16: the page dial and the minutes wheel (2026-11-21)

- **A session can last up to 24 hours.** The spec allowed 1 to 600 minutes. At the user's request (2026-11-21) the most is 1440 minutes (24 hours), in `validate.ts` (`MAX_SESSION_MINUTES` in `domain/minuteOptions.ts`) and the data model. The least is still 1 minute, so a short timer run keeps its time. A phone on an older build that gets a longer session from a circle mate checks nothing on receipt, so it shows it as it is.
- **Pages and minutes are not typed.** The Log reading sheet sets the start and end page on a turning dial and the minutes on a wheel with stops: every 5 minutes from 5 to 90, then every 15 to 2 hours, every 30 to 4 hours and every hour to 24 hours. Times from the timer or an older session that fall between stops get a stop of their own. The wheel starts on 15 minutes when nothing gave a time.

## Profiles and Bloom (2026-11-21)

The user's decisions of 2026-11-21 (the profile and Bloom design).

- **Me, laid out again (user's design, approved 2026-12-19).** It differs from F16 and step 8 of the 1.1 plan as first written: the calendar comes before current reads; Reading stats open in place under the calendar, from View more stats, and have no screen of their own; and Friends and What others see are behind an edit button on your picture, which sets your default profile. The row of profile pills is gone: choosing a default also switches to it, so the profile you're on and the default no longer drift apart.
- **Any emoji can be your picture (user's request, 2026-12-19).** The ten still travel by name. Any other travels as itself in the same `symbol` field, to the same people and nobody new. Only a single emoji is taken, typed or from another phone (`domain/emoji.ts`). A phone with an older version doesn't know it and shows initials.
- **No profile photos since 1.1 (user's decision, 2026-12-18).** A picture is initials or an emoji. Migration 032 puts a profile that showed its photo back to its emoji, or initials without one, and deletes every photo; this can't be undone. An export file from before restores without its photo. Book covers can still be photographed, with the same picker. The points below about the photo describe 0.9.5 to 1.0.
- **The profile photo uses `react-native-image-crop-picker` 0.52.0** (MIT; released 2026-09-29), builder's call. It is one library for all three things the photo needs: the photo library, the camera and a circular crop (`cropperCircleOverlay`), with the crop saved at 256 × 256 as a JPEG and handed back as base64, so the photo is kept as a `data:` URI in `kv`, out of backups like the covers. Its README requires 0.50.0 or later for the New Architecture; 0.52.0 is a TurboModule (codegen spec `RNCImageCropPickerSpec`) and needs no Expo. Its peers are only `react` and `react-native`. On iOS it uses TOCropViewController (pod 2.8.0); on Android, uCrop and the system photo picker, so Android asks for no photo permission. Other candidates: `react-native-image-picker` has no crop, so it would need a second library for it; `expo-image-picker` needs Expo. On iOS the data comes back in memory (`writeTempFile: false`), and the picker's temporary files are cleaned after each pick, so the data URI is the only copy.
- **Permissions.** Taking a photo asks for the camera through the same `react-native-vision-camera` permission the ISBN and QR scanners use; when it was refused, an alert offers Open Settings, as the scanners do. iOS reuses `NSCameraUsageDescription`, with one sentence added for the photo, and gains `NSPhotoLibraryUsageDescription`. Android already declares `CAMERA`; the library's manifest adds the `IMAGE_CAPTURE` query and `WRITE_EXTERNAL_STORAGE` up to Android 10 (API 29) only, for the camera's file on those versions.
- **The data model changes, at the user's request.** Each member's `profile` collection gains `symbol`, `colour` and `about`, written to every circle the way a rename writes `name`. Readers ignore names they don't know, so older and newer phones keep working together. The photo is never synced; the locked "profile pictures" out-of-scope line now reads "sending profile photos".
- **Bloom replaces per-book unlock tokens** (user's call, 2026-11-21). 50 to start; each unspent 1.0.0 token becomes 20 Bloom (40 for better odds) once, under its milestone's key, so it is never paid again; spent tokens become 0-Bloom rows. `unlock_tokens` and `cover_unlocks` are only read, never deleted. Bloom is never sent over the mesh and can't be bought.
- **Reading badges need no new mesh keys.** A member reads a circle book once their synced log of it has a session or a page; "I'm reading this" alone doesn't count until their first log.
- **People rows keep opening the Person screen**, not the profile sheet (the sheet's View in People would lead back to it). The sheet opens from Chat, Members and check-in; admins reach it from the member action sheet's View profile, since their tap already opens that sheet. Opened from check-in, it has no "Reading in" section.
- **No avatar on your own chat messages.** The spec lists your own chat bubbles among the places your photo shows; your messages have no sender line (as before), so the photo shows on Me and on your own rows (Members, the leaderboard, check-in, readers).
- **The demo earns and costs nothing.** While Add demo circles runs, every earning it would make is kept at 0 Bloom under its usual key, its cover unlock is free, and the back-pay of one-time actions waits for the next launch, so the demo's circles, sessions and milestones are never paid, then or later.

## SDK 0.32.0 to 0.34.0 (2026-11-21)

Read against the 0.33.0 and 0.34.0 type definitions, README and native sources in the package. No SDK type the app uses changed or was removed, so `src/mesh/` needed no change.

- **0.33.0 adds helpers the app does not use.** `requestMeshPermissions` and `requestMeshPermissionsForConfig` (Android runtime grants), `forScenario` presets, `parseProtocolEvent` and `looksLikeMeshAddress`. The app keeps its own `src/mesh/permissions.ts`, which also asks for the camera and notifications, and its own config; the SDK's `requestMeshPermissions` has the same name as ours, but `src/mesh/` imports ours from `./permissions`.
- **Development warnings.** In `__DEV__` builds the SDK now logs once when a peer id is not an `off1…` address, when calls come in the wrong order around `start()` (such as a `setInterest` after `start()` that narrows interest), and for some transport diagnostics. They never block a call, and release builds stay quiet. The app's order (listeners, then `setInterest`, then `start()`) and its widening-only `setInterest` while running should raise none; a debug run on the phones confirms it.
- **Fast links (0.34.0).** The `wifiDirect` slot gains `requestFastLink`, `closeFastLink`, a `fast_link_changed` event and a `fastLink` option (`off`, `requestedOnly` or `any`), which defaults to `any` on both platforms: the phone accepts a faster Wi-Fi link a peer asks for. The app never asks for one and does not set the option. The slot is on for Android only, so only two Android phones could form one, and the app's debug log shows any `fast_link_changed` through its `all` listener. If phone checks show unwanted links, set `fastLink: 'requestedOnly'` or `'off'`.
- Internet and Nostr stay off and `enableTelemetry` is still never called.
- Nearby sync on 0.34.0 between an iPhone and an Android phone is covered by the 1.0.0 TestFlight betas.

## SDK 0.34.0 to 0.35.1 (2026-12-23)

Read against the 0.35.1 type definitions, README, release notes and native sources in the package.

- **`appId` is now `appLabel`.** The value is the same (`com.dankat.stoddle`) and must never change: the stored identity and the phones already using the app depend on it. Where the spec says `appId` in the SDK's config, read `appLabel`.
- **The SDK can word its Android notification** (`androidNotification`). Our words moved from the patch to `src/mesh/OfflineMeshService.ts`, unchanged. The patch now only makes a tap open the app, which the SDK has no setting for.
- **WebRTC Direct is not used.** `openWebrtcDirect` lets a browser connect to the phone from a code it shows. It opens only when called; the app never calls it, and `__tests__/mesh/webrtcDirect.test.ts` checks that.
- **Ephemeral sends are not used** (`ephemeral` on a message or a group message).
- **Fixes that reach the app:** a removed member's queued group messages are retired, a failed resend waits the right time for the message's age, and frames for a neighbour go ahead of frames carried for others.
- Internet and Nostr stay off and `enableTelemetry` is still never called.
- Not yet checked on phones, including a phone on 0.35.1 beside one on 0.34.0.

## 0.10.0: the cover pull, the Me page, direct messages (2026-11-25)

The user's requests of 2026-11-25 (the 0.10.0 plan for the cover pull, Me and Messages).

- **The launch waits up to 8 s for the reading cover** (was 3 s), with the logo turning slowly meanwhile, so the cover is never missing when the reveal starts.
- **The cover pull replaces the locked cards.** The book view no longer lists each locked edition; one sealed card opens a screen of up to five posters picked at random from the locked editions, plus a "Coming soon" poster kept for a cover by the Stoddle team. Each poster's rarity is drawn when the posters are laid out, and the unlock is given that same draw, so the odds are unchanged (`TIER_ODDS.normal`). Posters are sealed foil rather than blurred covers: showing a cover before it is opened would fetch it, which the Open Library rule allows only on an unlock.
- **Me is a profile page; its settings moved behind a gear.** The groups of rows are on **Settings**. The circle stats stay on Me, under the shelf wheel. Lists you make yourself are new (migration 013): a name and its books, on this phone only, never synced.
- **Direct messages to anyone nearby** (user's call, 2026-11-25; PR #14's spec suggested only circle mates or people who wrote first). They use the SDK's `sendMessage({ recipient, content, replyToMsg })` and `message_received` (read against the installed types: `MessageReceivedEvent.timestamp` is a number, normalized like group timestamps). Encryption stays at SDK defaults: keys are exchanged automatically when phones meet, and a message waits in the SDK's outbound queue until the session is ready. Still nearby only: internet and Nostr stay off. The body is the same chat envelope as circle chat, so quotes and spoilers work; plain text from another app shows as text. Stored in `messages` with `peer` set and an empty `room_id` (migration 014). Blocking writes `blocked_peers` (kept apart from `people`, so forgetting someone never unblocks them), drops their messages before they are stored, and calls the SDK's `blockUser`. Needs a two-phone check.

## 0.10.0: onboarding, profiles and friends (2026-11-25)

Built from the user's onboarding, profiles and friends design of 2026-11-25.

- **All profiles share the phone's one mesh address.** The SDK runs one `default` profile per process, so up to 5 reader profiles (`Personal` plus up to 4 more) share one `off1…` address and one library. Choosing a different profile for a friend whose shared circles already see another profile warns `"⚠ {name} will know these are both you."`, and Profiles reminds you that all profiles share this phone.
- **`@handle` is local until Offline ID.** Handles follow Offline ID username rules (`3–20` lowercase `a–z`, `0–9`, `_`, unique on this phone) and are saved in `profiles` and shared cards now, because `@offline-protocol/id-react-native` requires email or phone verification and a server (`registerUsername`). Claiming handles globally stays parked for after the TestFlight betas.
- **Friend signals ride `sendDirect`.** `ask`, `yes`, `no`, `card`, `renew` and `end` messages travel as tagged JSON (`{ rc: 'friend', t, ... }`) over `MeshService.sendDirect`, adding no new `MeshService` method. `persistIncomingDirect` (`App.tsx` → `stores/friends.ts`) intercepts valid signals from unblocked peers before chat storage so they never show in chat; malformed or unknown signals fall through safely. If both phones send `ask`, the second phone starts the friendship immediately with its chosen days to avoid deadlock.
- **Legacy `kv` migration without losing data.** On first launch of 0.10.0 (`migration 015` + `migrateKvProfile`), an existing `display_name` and its `profile_about`, `profile_picture`, `profile_symbol`, `profile_colour` and `profile_photo` move once into the `Personal` profile and every existing circle points at it, so upgrading phones never re-run onboarding or lose profile data. Photos still never leave the phone (`shareCard` sends only symbol or initials).
- **Card display stays gated by circle or friendship.** Nearby strangers with no shared circle and no friendship stay name-only (`"Someone nearby"` + short address); showing cards to unconnected peers in range needs a BLE broadcast check on phones.

## 0.11.0: circle backgrounds and circles with no book (2026-11-25)

- **Backgrounds are bundled paintings, shared by number** (user's decision, 2026-11-25). Eight public-domain paintings ship in `assets/circles/`. An admin picks one; only its number goes in the room doc (`meta.background`). Nothing image-shaped goes over the mesh, so the rule that covers and photos never travel still holds. Photos people take can't be backgrounds. New paintings (later chosen by competitions, the user's idea) come with app versions and take new numbers; an older phone shows the circle's binding for a number it doesn't know.
- **No SDK attachments.** Attachments are fetched from a named member who must be nearby to provide them; sharing a number needs none of that.
- **A circle can have no book**, for chat and meetups only. Create circle has a **Read a book / Chat only** switch; a chat-only circle writes no `meta.book`, adds nothing to the library and has no Log pill. Admins can add a book later as before.
- **Sharing with a circle goes in the giver's own member doc** (`p.<address>`, collection `shared`): members can't write the room doc, which admins own. Each item is small JSON: a quote or thought (text, page) or a cover's Open Library id. Each phone keeps what arrives in `circle_shared` (migration 017), so it stays after the giver leaves; it goes when this phone leaves the circle.
- **A shared cover travels as its Open Library cover id**, and each member's phone fetches that one image by its id, the same Open Library call as a cover unlock, only when the Internet setting allows (Always, or Get cover under Ask each time). It then wins over the ISBN cover. Photos people take never travel.
- **Owned** (migration 016) stays on the phone: a scanned book starts owned, a cover photographed with the camera makes it owned, and the Edit menu switches it.

## 0.11.1: placed paintings, no Log intro (2026-11-26)

- **The painting's place in each view is shared** (user's decision, 2026-11-26). The admin drags the painting into place in the picker's three previews (Reading now, the card on Circles, the chat's header); the place travels in the room doc as `meta.background_place`, a short text value of whole percents (`"50,40;50,50;50,30"`, `domain/paintingPlace.ts`). Choosing another painting deletes it, so the new one starts centred. A phone before 0.11.1 ignores the key and shows the painting centred.
- **Reading now's painting is sharp** (user's request): no blur. It reaches from the top of the screen to the bend under Reading now, under a paper wash (`theme.painting.wash`) and fading into the paper at its sides and foot (`theme.painting.feather`), so text over it reads. The fades went in 1.2: see "Shelf shadows". It still comes only from a circle the middle book is read in.
- **No Log intro** (user's request): the launch waits for Reading now's covers to load and shows them in place.
- **Profile pictures are emojis** (user's pick, 2026-11-26): ten names (`book, owl, cat, moon, flame, wave, tea, blossom, rocket, headphones`) travel in the same `symbol` field as before; each phone draws the emoji in its own font. Older line symbols are read as the nearest emoji. A phone before 0.11.1 doesn't know the new names and shows initials until it updates.
- **The accent followed the profile** (user's decision, 2026-11-26). Replaced on 2026-12-01: see "No accent to pick" below.

## 0.12.0: People as the hub, friends by code, Visible nearby, the bell, gems (2026-11-26)

- **What leaves the phone, reviewed (user's request).** The app broadcasts nothing to every phone in range: strangers learn only the `off1…` address, through the SDK's own discovery. Direct messages and friend signals go to one person, encrypted; friend signals carry your card (name, handle, emoji, colour, and the fields you switched on), never your photo or Bloom. Connection requests also carry your display name, and an admin's invite carries the circle's name, to someone who isn't a member yet. Circle data goes only to members. SPEC M6's "only to nearby circle members" has been wrong since direct messages (0.10.0); it now reads "to the nearby people you choose".
- **Visible nearby (user's choice, off by default).** The one new thing that leaves the phone. While it is on, each phone that comes into range (`neighbor_seen`) and doesn't know you yet (no friendship, no shared circle, not blocked) gets one direct message at most every 10 minutes: `{ rc: 'hello', v: 1, name, symbol, colour, at }`, using the profile chosen in Settings (default: the active one). Received hellos are kept only while yours is on (reciprocal), in new `people` columns `nearby_name`, `nearby_symbol`, `nearby_colour` and `nearby_at` (migration 018), apart from `name`, and are wiped when you switch it off. A hello is never stored as chat: `takeHello` (`stores/hello.ts`) takes it first in `App.tsx`'s direct sink, before friend signals.
- **The SDK has no message expiry.** `SendMessageParams` (0.34.0) has `recipient`, `content`, `priority`, `replyToMsg`, `contentType`, `replyContext`, `mediaMetadata`, `forwardInfo` and `appId`; nothing for a time to live. A hello is sent only straight after `neighbor_seen`, and the receiver drops one older than 10 minutes (or more than a minute in the future), so one that waited in the queue for a phone that had left is ignored.
- **Friends without a circle, by code.** The personal QR code (`readingcircle:<off1…>`, unchanged then, so old codes worked; `stoddle:<off1…>` since the rename) now opens Add friend, Message or Invite to a circle (People → Scan a code). The friend ask still travels as a direct message, so it reaches them when the phones are near. `useCircle.invite` takes an optional circle id so People can invite into a circle that isn't open.
- **Notices.** The bell on Log and People's "Waiting for you" read one list built on the phone from what it already knows (`domain/notices.ts`); nothing new is sent. Seen ids are kept in `notice_seen` (migration 019, wiped by Reset this phone). Meetup changes are noticed by a fingerprint of title, place, start, end and cancelled. Friendships and Bloom from before the first 0.12.0 launch (`kv` `notices_since`) are not news. Unread conversations and Bloom are in the bell only.
- **Screen actions are gems (user's rule).** Header buttons and "Create…" rows moved onto the dial as each screen's gems; Circle chat keeps its Info button, since the dial hides in chats. `useDialPageGems` treats a screen with no navigation listeners (tests) as focused.
- **The new logo.** `assets/brand/logo.png` is the user's new art; the icons show it whole (paper disc, brushed border, black), and the app and launch screens keep the readers alone, cut from it. Android's adaptive icon background is now black in both modes.

## 0.13.0: the Log reading page, new words, the phone's dictionary (2026-11-27)

- **No page dial (user's decision).** The dial "is not working" and the sheet "looks very off". Pages and minutes are typed again, on the number pad, which this reverses from 0.9.3 build 16. `PageDial` and `LogSheet` are gone; the minutes wheel (`WheelPicker`) stays in `src/ui` for now but nothing uses it.
- **Log reading opens in place.** It is no longer part of Log: `MainTabs` mounts `LogPage` once over the tabs, opened by `openLogFor(bookId, { from, as })` (`stores/logPage.ts`), so the book view, Home, Circle and Chat open it where you are. Log's `openSheet` route param is gone. A book without a page count now opens Log reading with the total field ready, instead of going to Edit book.
- **The total pages are edited on the page**, through `useLibrary.editBook`, which refuses a total below the page reached, so no session is lost.
- **Words (user's decision: one list per book).** `book_words` (migration 020): id, book, word, meaning, page, created. Kept on the phone, never sent to a circle. Deleting the book deletes its words.
- **Looking a word up (user's decision 2026-11-27: the phone's dictionary and a web search).** A local native module, `modules/dictionary` (autolinked in `react-native.config.js`): iOS `UIReferenceLibraryViewController` (on the phone, offline) and `SFSafariViewController` (replaced 2026-12-14 by the Safari app itself, through `Linking`, so Stoddle has no in-app browsing: Apple rates unrestricted web access 18+); Android `ACTION_PROCESS_TEXT` to a dictionary app on the phone (with a `<queries>` entry) and `ACTION_VIEW` to the browser. The app itself makes no internet call: **Search the web** hands `https://www.google.com/search?q=define <word>` to Safari or the browser, only when the reader taps it, so the word reaches Google from the browser. CLAUDE.md and SPEC say so.
- **The pace** uses the existing `speed` (median pages an hour this week, sessions of 5 minutes or more) and a new `minutesLeft`.

## 0.14.0: Log reading full screen, wheels, dial gems (2026-11-27)

- **Wheels again (user's decision 2026-11-27).** The page you reached and the minutes are turned on `WheelPicker` drums with haptics, side by side; the keyboard is left only for the total pages, notes and a word to look up. This reverses 0.13.0's typed fields.
- **The nav dial over an overlay.** `MainTabs` mounts `LogPage` inside the tab bar slot, just before the dial, so the dial draws over it. The dial's page gems are now a stack (`dialPageGems.tsx`): the Log page pushes its own with `useSetPageGems` and hands the screen's back on close. `stores/logPage.ts` has a `leave` guard the dial calls before going to a tab.
- **Looked-up words are kept (user's decision 2026-11-27).** Look up on the Log page adds the word to the book's words on the wheel's page before opening the dictionary; nothing new leaves the phone.

## 0.15.0: the Log reading screen reworked (2026-11-28)

- **Sideways wheels (user's decision).** `WheelPicker` is horizontal: five slots, drawn no further. The old drum formula brought far rows back into the middle. Tapping the middle number types it, so the keyboard is back for pages and minutes when wanted. This replaces 0.14.0's upright drums.
- **What the reading timer counts (user's decision).** The Log screen showing, the phone locked from it, and apps opened from it. Minimized, or in an app you switched to, it doesn't. The rules are in `domain/readingTimer.ts`; a gap away is judged on return. The screen is not kept awake. **Changed in 1.1 (user, 2026-12-19):** see "Locking never stops the timer".
- **Telling a lock apart** (removed in 1.1, see "Locking never stops the timer") needs native code (`RCPhoneLock` in `modules/dictionary`). iOS only offers data protection (`UIApplicationProtectedDataWillBecomeUnavailable`, about 10 s after locking, heard inside a short background task), so it needs a passcode required at once; without one, locked time doesn't count and the page says so. Public APIs only. Known edge: lock, unlock straight into another app, then return, and the whole gap may count. On Android, a screen off at pause or within 2 s of it is a lock.
- **The session stays (user's decision).** A page with typing or a timer is minimized, still mounted, by a tab, a swipe down or Android back; Cancel discards. Typed fields don't survive the app being closed; the timer does. The way back is a gem **beside** the dial (`SessionGem.tsx`) with a gilt ring and a minutes badge, not a gem in the tabs' fan or a ring round the dial, which keeps it one tap away and apart from the secondary rings. **Since 1.0.0 (user, 2026-12-02)** the gem is gone: the dial itself shows ⏸ and a tap returns, a hold opens the tabs; the typed fields now survive the app being closed (`stores/logDraft.ts`).
- **Timed Bloom (user's decision):** 1 per 10 timed minutes (never more than the minutes saved), 10 a day, inside the everyday 40, new sessions only.
- **A second font (user's decision, 2026-11-28).** UnifrakturMaguntia sets the onboarding titles and Log's logo Easter egg; Literata still sets everything else. This changes 0.9.2's "one font". The file is Google Fonts' `UnifrakturMaguntia-Book.ttf`, unmodified, renamed to its PostScript name; its name is reserved under the OFL, so it must not be subset or edited.

## 0.16.0: export your data (2026-11-28)

- **Export your data (user's decision).** Settings → Reading → Export your data saves one file through the system's Save dialog (`saveDocuments` from `@react-native-documents/picker`, already a dependency, so no new library). The text is written first to a cache file by `RCExportFile` in `modules/dictionary` (the caches are out of backups) and removed after. The file goes only where the reader saves it, which may be a cloud drive; the app sends nothing. This is the one way app data leaves the phone other than to nearby people.
- **Three formats (user's decision).** The Stoddle export, a JSON file (`format: "reading-circle-export"`, version 1; `"stoddle-export"` since the rename), is named for the app (user, 2026-11-28). Goodreads and StoryGraph get CSV files in each site's own export layout; both read back through our own import, which the tests check. Goodreads has whole stars and one read date, so half stars round up and only the latest read is dated; Reading next goes on `to-read` with an `up-next` shelf, Didn't finish on a `did-not-finish` shelf. StoryGraph keeps every read, quarter stars, and lists as tags. Sessions, notes, quotes and words have no place in either CSV.
- **What a Stoddle export holds (user's decision).** The library and the reader's own profiles, never other people: books, earlier reads, sessions with notes and quotes, lists, words, covers, details, edition lists, unlocked covers, the Bloom ledger, the yearly goal, and the profiles the reader picks (the active one by default, photo included). Books, lists, words and Bloom belong to the phone, not to a profile, so they are always in it. Circles, chats, messages, friends, people seen nearby, circle links and addresses are left out. Bloom rows whose key names a circle, a message or a person (`chat:`, `circle_create:`, `circle_join:`, `nearby:`) keep a one-way hash of the key, with no reference, so a restore can tell them apart without the file naming anyone.
- **Restore only adds (user's decision).** Import a library takes the Stoddle export too. A book new to the phone comes in whole under its own id. A book already here (same id, import key, ISBN, or title and author) keeps its own pile, dates, rating and review, gets the file's rating, review, page count, ISBN, owned mark, cover and details only where it has none, and gets the file's sessions (by id), earlier reads, words (by id), list places and unlocked covers that it lacks, under the phone's id; its page count grows if a restored session goes past it. Lists come by id, Bloom rows by key, the yearly goal only when the phone has none, and profiles by id up to five, with a handle made free if taken (since 2026-11-30 also a label and a colour, and the reader's choice of main profile, below). A merged book in a circle sends the circle its new sessions, without their notes, as any logged session does. It is one transaction: all or nothing. Restoring the same file again adds nothing. A Bloom row restored under a hashed key can be earned again on the new phone for the same person or circle.

## Main profile, and second-ring picks (2026-11-30)

- **The main profile can change (user's request).** Before, the first profile was the one made at setup, for good, and it couldn't be deleted. After export, reset, setup and restore, that left the new "Personal" stuck beside the old one. Any profile can now be made main from its page. Circles with no profile chosen followed the first one, so they are given the old main by name first: choosing a main never changes what others see.
- **A restore asks which profile is main (user's decision).** Both are kept and the other is renamed "Personal 2"; the user didn't want the setup profile removed or replaced for them. This is the one thing a restore changes on the phone, with the label, `@handle` and colour that would otherwise be on two profiles (before this, a restore could give two profiles one colour). A profile a circle or friend sees keeps its `@handle` and colour.
- **A tab's stack is not in the navigation state until something navigates inside it.** `@react-navigation/core` 7.5 skips the first state report of a navigator mounted after the container (a lazy tab). The dial looked for a tab's gems through `route.state`, so right after launch a second-ring pick opened the tab and did nothing. It now also lists gems by tab (`dialTabLayout`). The tabs stay lazy: preloading them doesn't make the state appear. The old dial tests faked the state; `NavDialTabs.test.tsx` runs the real navigators.

## Bloom redrawn, Bloom on the dial, and a way back (2026-11-30)

- **Bloom page (user's decision).** One page with short lists over a full-screen moving gradient, text in bubbles; View more opens its own page. Not chosen: three tabs, tiles, expanding in place. The four empty animation slots are gone. History's page shows every row (before, the latest 50).
- **Dial signal (user's decision).** The dial's face shows the flower and the amount while a gradient glows out of it, replacing the "+5 Bloom" pill. Not chosen: a ring sweep, petals, a glow with no number. The dial shows only the number; the welcome's words are announced to screen readers and are in History as "Welcome" and the token rows.
- **Where Bloom opens.** In Log's stack from a book and from Notifications, in Me's from Me and Settings, so back returns to where you were.
- **A way back from every link.** `@react-navigation/core` makes a nested `navigate` into an unmounted navigator its only route unless `initial: false` is passed, so a linked page had no back arrow and its tab couldn't pop. Every jump into a tab now goes through `nested()` or `goTo`, and a test refuses the bare form.
- **Screens the book view opens draw their own way back.** The book view is a modal, and native-stack makes every screen pushed after a modal one too; on iPhone such a screen's header has no back button, and a plain `card` there would sit behind the modal. Bloom's pages draw their own Back (and, from Log's stack, present as the book view does); Edit book, which had only a swipe down since 1.0.0's book view, has Back in its header. Found in review; not yet seen on a phone.
- **Edit book opens as Bloom does (2026-12-02).** A header Back wasn't enough: left to native-stack, Edit book opened over the book view as an iPhone sheet that came up blank and covered the dial, so Shelf and the other tabs couldn't be reached (user's report). It now opens with `EDIT_BOOK_OPTIONS` (`containedTransparentModal`, fade, no system header) from the book view and from Log alike, and draws its own title and Back, which also stay when the book is gone.
- **No demo change.** The demo earns and costs nothing (2026-11-21), so it can't make history or play the signal.

## Empty library and Stoddle picks (2026-11-28)

- **Three ways in (user's request).** Log's empty library is the first screen after onboarding. It offers Scan your first book, Import a library and Add Stoddle picks, with Or type a book in as a text link. This breaks DESIGN's "at most one button" for empty states, on this screen only; the buttons now stack `spacing.sm` apart, where before they touched.
- **Stoddle picks (user's decision).** A starter set bundled in `src/domain/picks.ts`, added onto Want to read through the import path (`planImport`), so a book already in the library is skipped. The list is a placeholder (six public-domain classics) until the user picks the real set before launch. Picks have no ISBN, so no lookup runs for them; their covers and page counts come later through the usual consented lookup. They pay no Bloom, unlike an import: they are suggestions, not books read, and removing and re-adding them would otherwise farm points.

## Prompts and errors as iOS writes them (2026-11-30)

- **Apple's guidelines (user's request).** Permission questions and unexpected problems are system alerts; confirmations of something just tapped, and menus, are the bottom sheet. Alert, sheet and menu buttons are in Title Case while pages stay in sentence case, so one action can read "Log Reading" in a menu and "Log reading" on a page. The rules are in `docs/DESIGN.md`.
- **Red confirmations.** Apple's Alerts page keeps the destructive style for actions the reader didn't choose. The confirmation sheet's button stays red, as Apple's own apps draw Delete there.
- **Keep Meetup** replaces Cancel on the cancel-meetup sheet.
- **Don't Allow (user's decision)** answers once. Unlike an iOS system permission it isn't remembered; Never is chosen in Settings.
- **Name (user's decision).** Prompts use the app's own name, as iOS does: "Stoddle" since the rename (2026-12-01). "The Stoddle team" makes the covers kept for the team poster.
- **Spec wording.** The spec quotes "That's very fast, save anyway?"; the alert now reads "Save This Session?", then the pages and minutes "is very fast."
- **Purpose strings.** The React Native template's empty `NSLocationWhenInUseUsageDescription` is removed: the app asks for Bluetooth and the camera, and no CoreLocation use was found in the mesh SDK. Not yet confirmed on a phone (check 128).

## Messages tab (user's decision 2026-11-30)

Not in the spec. The People tab becomes **Messages**: one inbox with filters (All, Unread, Direct, Circles), every circle in it even before its first message, a strip ending in Add friend with See all, and a New message screen that holds the old People list in sections, with a Nearby tab. The dial gem's stored id stays `people` (it is in `kv` and Bloom keys); only the route is `Messages`.

Circle rows and circle chats wear the circle's cloth as a second accent, by the user's decision. This is a deliberate exception to one accent per screen: the cloth tones are the AA-checked accents in `theme.ts`, used through `clothTone` and `ThemeChoiceProvider`.

## Settings laid out like iPhone Settings (user's decision 2026-12-01)

 Spec F8 was added for it.

- **Reset this phone moved** from Privacy & data (now Privacy & Security) to General → Reset, beside the new Reset settings.
- **Notification choices before notifications (user's decision).** The switches save to `kv` (`notification_prefs`). Sending came next: see "Notifications" below.
- **Opening tab.** Saved with the look (`opening_tab`), so it is known before the tabs mount; `App` now holds the tabs back until the saved look and gems are read, because the tab navigator reads its first tab only once. On another tab the launch doesn't wait for Log's covers.
- **Fixed:** Reset this phone left Visible nearby on in memory until the app was restarted.


## Notifications: the library

- **`react-native-notify-kit` 10.10.2, pinned.** `@notifee/react-native` is archived (last release December 2024); this is its maintained fork, with one maintainer.
- **It contains download code.** Read on 2026-12-01: iOS fetches remote attachments (`NSURLSession`), and Android loads remote icons and pictures (Fresco). Both run only for a notification that carries a web address. No analytics, Firebase or other network use was found. The user accepted it on condition that the app never passes an address: `src/notify/` is its only importer, and `__tests__/notify/NotifyKitNotifier.test.ts` checks the fields. Read a new version the same way before changing the pin.
- **Permissions removed from its manifest:** `SCHEDULE_EXACT_ALARM`, `ACCESS_NOTIFICATION_POLICY` and `RECEIVE_BOOT_COMPLETED`. Reminders are inexact, so a few minutes late. On Android, after the phone restarts, they come back only once the app has been opened.

## Notifications: listening in the background

- **The SDK's Android notification is worded by the app and patched for the tap.** Since SDK 0.35 the words are set in `src/mesh/OfflineMeshService.ts` (`androidNotification`). The patch (`patches/`, applied by `postinstall`) only makes a tap open the app. patch-package warns when the SDK version moves: check the patch at every upgrade.
- **Its words (user's decision 2026-12-16):** "Stoddle · Keeping your circles in sync nearby", the button **Stop**, the channel **Nearby sync**. It no longer says "listening". The channel id is unchanged.
- **Importance stays Low,** not Minimum: Android raises a foreground service's channel. It is silent and shows a small status bar icon.
- **Stop** is the SDK's Stop. It also switches "Listen for messages in the background" off. Opening the app starts sync again, as before. (Changed 2026-12-28: it is Stop sync, and sync stays off.)
- (Removed 2026-12-28: sync never starts by itself.) **The wake after a kill is opted into** (`com.offlineprotocol.MESH_WAKE_ENABLED`, `registerMeshWakeTask` in `index.js`). Every store attaches when `App.tsx` is imported, so a message is stored before `start()`, as the SDK requires. With no screen, Android's permissions are checked, not requested.
- **iOS gets no such wake.** React Native starts in `SceneDelegate`, which a background Bluetooth relaunch never runs. Alerts come while the app is open or suspended, not after iOS or the reader has closed it. No `BGAppRefreshTask`: it needs native code and can receive nothing unless a phone happens to be near.
- **With the switch off,** the app stops the mesh on leaving the screen and starts it on returning, so circle sync pauses too.

## Themes (user's decision 2026-12-01)

 Not in the spec; the user asked for it.

- **Five whole themes, no colour editing** (user's choice): Old book, Sky, Mauve, Sage and Lavender. The values and what each changes are in `docs/DESIGN.md`, "Themes".
- **Kept on this phone only** (`look_theme`). Reset settings and Reset this phone go back to Old book. Nothing about it goes over the mesh or into an export.
- **Each theme has its own accent;** none is picked (see "No accent to pick").

## No accent to pick (user's decision 2026-12-01)

- **The accent is no longer a choice.** Each theme has its own, and Old book's is buckram. `look_accent` is no longer read; the eight accent palettes stay for circle cloths (`paletteFor(..., cloth)`).
- **The profile colour is the picture's.** It is the circle behind a profile's emoji or initials, picked in profile settings (the profile editor, Picture, onboarding's Look), unique among your profiles, and sent to circles, friends and Visible nearby as before. It colours nothing else of the app's own.

## Shelf, and tabs on Log reading and the book view (user's decision 2026-12-01)

- **The Log tab is called Shelf.** Only the name on screen changes (`tabLabel`); the route stays `Log`, so the saved opening tab, notifications and links work as before. The spec and older docs still say Log. "Log reading" keeps its name.
- **Log reading and the book view use tabs** for words, quotes and notes (plus Cover in the book view). Long lists show three and open in place.
- **The Bloom pulse** is one soft circle in the theme's colour, replacing the pink-to-gold gradient and the earlier "random colour" note. The +N on the dial stays.

## Name: Stoddle (user's decision 2026-12-01)

- **The app is Stoddle.** Every screen, prompt, notification, export file and doc says Stoddle; the earlier name and its publisher are no longer mentioned. README and About carry "Offline Book Club & Reading Log". The name and logo are reserved, naming no owner (`TRADEMARKS.md`). Lowercase "reading circle" stays as an ordinary noun (a circle's default name), and circles keep their name.
- **New IDs (user's decision).** The iOS bundle ID, Android applicationId and the mesh SDK `appId` are `com.dankat.stoddle`. The Xcode project, target and scheme, the React Native module and the Android root project are `Stoddle`; the native module is `stoddle-dictionary` (`com.dankat.stoddle.dictionary`). Stoddle installs as a new app beside builds with the old ID and doesn't see them on the mesh.
- **Storage.** The database is `Library/Stoddle/stoddle.db` on iOS and `stoddle.db` on Android. A new app ID starts with no data, so there is no migration.
- **Codes.** QR codes start `stoddle:` (people), `stoddle:circle:` (circles), and join requests `stoddle-join:`. Old codes aren't read: old builds can't reach Stoddle on the mesh anyway.
- **Exports.** New exports are `Stoddle export <date>.json` with `format: "stoddle-export"`. Import still restores `reading-circle-export` files (`LEGACY_EXPORT_FORMAT_IDS`), so a library moves from an old build by Export there and Import here.
- **Kept.** The two-letter `rc` tag in friend and hello messages is an opaque wire key, not a name, and stays. The GitHub repository keeps its name until the public repository is made.

## Header: no bar, a faint top veil (2026-12-02)

- **No bar anywhere (user's rule).** The blur bar of 0.16.0 read as a near-white block on a 6.1-inch iPhone, hid the status bar text and cut paintings off below it. Stack headers are now see-through on both platforms: the title and buttons float, and a picture runs to the very top. Forms and cameras keep a header the colour of the page, with no border, so it reads as no bar.
- **One faint veil.** `TopFade` is drawn once above the navigator (`App.tsx`): paper at about half strength behind the status bar, thinning to nothing just below it, so the clock and battery stay readable over a picture or scrolled text. It replaces the per-screen fades in `Screen` and Log.
- **Android makes the room itself (2026-12-03).** `contentInsetAdjustmentBehavior` is iOS only, so screens under a see-through header scroll with `ui/PageScroll.tsx`, which adds the header's height on Android.
- **Status bar text** is set by the native stack (`statusBarStyle`), because the app's status bar follows the view controller; RN's `<StatusBar>` alone did not change it.
- **Circle chat** floats its header over the circle's painting, which now starts at the top of the screen; the thread's keyboard offset drops the header height (`ChatThread` `floating`). Not yet seen on a phone.
- **Circle info's cloth runs to the top** (user's decision): the strip of books and the title page share one block of the binding's cloth that rises behind the bar to the screen's top edge; the title, Back and status bar turn to a fresh page over it.

## Lending (user's decisions 2026-12-01 and 2026-12-02)

- **A friend can borrow a book you own.** Only a scanned, owned edition can be lent, only to an active friend, and both phones keep the loan (`loans` table, migration 021).
- **Owned travels with a lend.** The spec said `books.owned` is never replicated. A lend sends the friend the book's details (title, author, pages, ISBN, edition year and publisher, Open Library cover id), the loan's state and Return by; the borrower sends back their progress (page, pages, pile, last read). Signals are direct messages (`{rc:'loan', …}`, `domain/loans.ts`), never shown as chat, resent when the two meet.
- **One attachment over the mesh (changes a locked decision).** v1 sent no attachments. The lent edition's cover JPEG goes phone to phone with the SDK's `sendFile` (`MeshService.sendFile`), with a progress bar for the lender. Only the scanned edition's cover travels, never an unlocked or worn one. If it doesn't arrive, the borrower's phone fetches it by cover id from Open Library, only online and with Internet set to Always Allow; otherwise the cloth cover shows.
- **Give back** sends only what the borrower ticks (rating, review, quotes, notes, words; all off). It shows on the lender's book as "From <name>", read only, outside their own stats and Bloom.
- **Exports** carry loans without the friend's address (user's decision 2026-12-02); a restored loan is history and never syncs.
- **Reminders** are local: the lender 3 days and the borrower 7 days before Return by, at 10:00. None after; no "overdue".

## Sub-gems wait for a hold (user's decision 2026-12-03)

- Since 0.15.0 the open dial put the open screen's sub-gems on the outer ring at once, and resting the thumb on any tab swapped in that tab's ring. Now the fan opens with no outer ring. Resting the thumb on a tab's gem for 0.33 s (`SUB_GEM_HOLD_MS`; 0.75 s until the user shortened it on 2026-12-04), or long-pressing it in the tapped-open fan, brings its sub-gems out with a firm haptic; the open tab works the same way. Once one ring is out, sliding onto another tab shows that tab's at once, with the usual tick, until the fan closes.
- Before a hold, lifting anywhere beyond a tab picks the tab, since there is no ring to pick from.
- Screen readers get a "Show <tab> gems" action on each tab's gem in the open fan; the dial's per-gem actions are unchanged.
- The gems resting round the closed dial are unchanged: they rest for five seconds, hide on scroll down and come back on scroll up. (Since 2026-12-26, at the user's request, they no longer go by themselves: only scrolling down hides them.)

## Log reading disc: tinted rings and an arced button row (user's decision 2026-12-03)

- The two rings are the accent over the leaf at two strengths (`discRings` in `theme.ts`), not `buckramSoft`, which outside Old book is the theme's Welcome colour. Each has a soft shade drawn as arcs, so iOS and Android match.
- The disc grows from about 18% of a 6.1-inch iPhone to about 22% (24% on an SE), still under the quarter limit, and the buttons drop along the rings' curve. This replaces the flat row and the wide ▶ Start reading pill of the 2026-12-02 design: the button is round, with its words under it.


## Sync and permissions, hardened (user's decisions 2026-12-03)

- **Refusing Bluetooth no longer blocks the app.** SPEC's startup step 1 ("if Bluetooth is denied, show a screen explaining the app cannot sync without it") is replaced: the library is the app's first use, so the full-screen `BluetoothDeniedScreen` is gone. Onboarding's Permissions step says so once in the phone's own alert and goes on, `completeOnboarding` saves the profile whether or not sync started, and the sync line, the dialog on a nearby action and Settings → Permissions & Sync lead back to it.
- **The sync check owns restarts.** `OfflineMeshService` no longer restarts itself on return to the foreground (`reconcile`) and no longer stops wanting sync after a refusal. `stores/syncHealth.ts` reads access, the radio and the connection while the app is in front (on return, every 10 s, and on iOS's Bluetooth diagnostics), starts sync once access is allowed, retries a failed start after 2, 5, 15, 30 then 60 s, and restarts a mesh that stopped by itself. It leaves an idle mesh (paused by Listen in the background) and the background alone; `keepMeshUp` in `stores/events.ts` still retries during a meetup in the background.
- **Bluetooth's state.** The SDK reports the radio only through `isBluetoothEnabled()` (an instance is needed; null before the first start) and, on iOS, untyped `diagnostic` events ("Central manager state changed", "powered off", "unauthorized"), which become the app's `bluetooth_changed`. Android has no event, so the check polls. iOS reports refused access as "not enabled" too, so the app calls the radio off only when access is allowed.
- **Turning Bluetooth on.** Android: the SDK's `requestEnableBluetooth()` throws when its context isn't an Activity, so the app falls back to Android's own `ACTION_REQUEST_ENABLE` intent, then the Bluetooth settings page. iOS has no public way to turn the radio on or open its Bluetooth page, so the dialog there says to use Control Centre and has OK only (the SDK's `ShowPowerAlert` also makes iOS ask on its own).
- **Permission states.** `react-native-permissions` says DENIED for "can ask again" (on iOS: not asked yet) and BLOCKED for "only Settings can change it"; the app keeps the two apart (`askable`, `blocked`) so a tap shows the phone's prompt when it can and Open Settings when it can't.
- **One dialog for nearby actions** (the phone's own alert, as DESIGN.md asks for access that is off). In-person actions (invite by code, join a circle, add a friend, meetup check-in) stop on Not Now; messages, loans and give-backs wait and go later, so they go on and each problem shows once per visit.
- **Internet errors by cause.** A failed lookup is sorted from what the request threw (too slow, Open Library's answer, no request possible), with no extra request: NetInfo's reachability pings stay off. iOS can switch off mobile data per app, which looks like "connected" but fails; on mobile data the message points to Settings.
- **iPhone only, portrait** (user, 2026-12-03): `TARGETED_DEVICE_FAMILY = 1` and no iPad orientation key. The test that checked the plist had failed on `main` because of the iPad key.

## Missing covers (user's decision 2026-12-04)

- **No book should keep the plain binding when Open Library has its cover.** Before, a library book's cover was fetched once, when it was added, and its cover id was not kept; a failed or later cover never came. Now a book with no cover is looked up again: by its ISBN, or title and author, in the same search the details use (which now also asks for `cover_i`), then by the cover id it finds (the work's, else one of the first three edition covers).
- **When.** With Always Allow: on Shelf, when the phone comes back online, and when the app comes to the front. With Ask Each Time: one question on Shelf per launch (`missingCoversConsent`). With Never: nothing. Each book is tried once per launch, and again after coming back online; an unreachable Open Library ends the run. The book view's details lookup also fills a missing cover with the cover id it already gets.
- **Never replaces a cover.** A cover the book has, including a photo taken while the lookup ran, stays. A cover the reader takes off in Edit Book is not fetched back in that launch (there is no stored "no cover" choice, so a later launch may find it again). Since 2026-12-16 a cover taken off makes way for another ("Covers always arrive"). Stoddle picks keep their own cover fetch.

## Covers everywhere (user's decisions 2026-12-05)

- **Covers are fetched by themselves unless Internet is Never.** Ask Each Time no longer asks before a cover: missing library covers, Stoddle picks, a lent book's cover and circle covers are looked up on Shelf, on coming back online and on coming to the front, under Ask Each Time as under Always Allow. Ask Each Time still asks before a book's details and editions. Never sends nothing. This replaces the one question per launch of "Missing covers" above.
- **The binding is the last resort.** Every book with no cover is looked up (ISBN, else title and author). A cover the reader removed in Edit Book is remembered on the book and not fetched back.
- **Open Library is told who asks.** Requests carry `User-Agent: Stoddle/<version> (<repository>; <report email>)` since 2026-12-16 (user's decision): the public repository and the report address, both already public, and nothing about the reader. Open Library allows 3 requests a second to an app that gives a contact, else 1. The reader's API calls are at least 400 ms apart; the cover sweep, the import fill and circle covers go 1 a second and behind them, and ask about ISBNs 20 to a request (2026-12-16). No key or sign-in exists or is needed.
- **Circle covers travel over the mesh**: SDK data attachments, sent only to that circle's members. This lifts SPEC's "a lent book's cover is the one exception" for circle books' covers; profile photos still stay on the phone. SDK types win over the plan: `fetchAttachment` is refused for group spaces, so each phone names a holder with `fetchAttachmentFrom` and tries the next itself. The chosen cover is the newest one chosen, not an admin's first, so a cover shared on purpose takes over. Shared covers are keyed per circle book (`cover.<bookId>`); the old single `cover` key still reads.

## Covers page (user's decisions 2026-12-05)

- **Settings → Reading → Covers.** It counts your books with a cover and those still showing their binding (Stoddle picks left out, as their covers have their own fetch). **Find missing covers** looks every coverless book up now, even one already tried in this launch. With Never it is off and says so; offline it says so and sends nothing. Reading's Covers row shows "N of M".
- **Shelf keeps trying.** Each time Shelf opens, books that found nothing are looked up again, but not one tried less than ten minutes ago (`COVER_RETRY_MS`), so Open Library isn't asked over and over. This replaces "once per launch" in "Missing covers".
- **Bring back removed covers.** (Removed 2026-12-16: a book never goes back to its binding, see "Covers always arrive".) Covers taken off in Edit Book still stay off by default. When any are, the Covers page offers Bring back removed covers: after a confirm it forgets every removed mark and looks those books up with the rest.
- No new internet call: the same cover lookup through `src/data/bookLookup.ts`. A cover a book already has is never replaced.
- **A binding is never done (user's decision 2026-12-15).** "A binding is never appreciated; it should always have a cover." Both counts and Reading's "N of M" now include Stoddle picks. Under the button, every book still on its binding is listed with why (`domain/coverStatus.ts`): not on Open Library yet (Stoddle keeps looking), Open Library couldn't be reached, waiting to be looked up (or Internet lookups is Never), or you took its cover off. Tapping one opens the book, where Edit Book can add a photo or an edition's cover. Find missing covers also fetches picks' own covers, and a pick whose own cover doesn't come is looked up by ISBN or title like any other book. Its result never says every book has a cover while one is left: it counts the bindings still left (`CoverRetry.left`), including when an import's fill was running. What each lookup found is kept for the launch (`coverOutcomes`) and forgotten when the phone comes back online, like the tries.

## Mist behind the dial (user's decisions 2026-12-07)

- **A soft dome of mist sets the dial apart.** It is the page's own colour, tallest round the dial (162 pt on a 6.1-inch iPhone, 122 pt at the sides), thick at the bottom edge (about 1% shows through) and thinning all the way up. The sides are that high so the mist can sit behind a button at the left and right in a later version; no such buttons are built. It shows and hides with the dial. This replaces "nothing behind the dial".
- **It clears at the speed of the scroll**, up or down: all of it over 120 pt. It starts to gather 0.3 s after the page stops and takes 6 s (user's choice), wisp by wisp from the bottom. A first version that slid up as one solid bank was turned down on the phone as a bar.
- **Pages end 24 pt higher** (`dialInset`), so their last row is clear of it.
- **No new package** at first: five pictures from a script, tinted and swayed with Reanimated. Replaced by one Skia shader on 2026-12-14 (see "Tide mist and its capsule").
- **Lending pages end above the dial.** Pick a book, the scan questions and Lend to left no room for it, so their last button could sit under it.

## Tide mist and its capsule (user's decisions 2026-12-14)

- **The mist never stops moving.** The coloured billows that swayed back and forth over the paper mist are gone. The paper mist drifts left, layer by layer, and its colour lives inside it as two ribbons in one band that ripple left, cross and swell together ("Tide", chosen from moving demos over drift, wander, living fog and five other ribbon styles, and over three ribbons). Every colour moves, red included.
- **A new package: `@shopify/react-native-skia`** (MIT, user's choice over a masked view). A dome that stays put while the mist flows through it needs a mask or a shader; the mist is one runtime shader (`src/ui/mistShader.ts`) fed by Reanimated, so it is drawn on the GPU on both platforms. Its movement repeats exactly every 10 minutes, so the clock wraps without a jump. `scripts/make-mist.mjs` and its pictures are gone.
- **A capsule says why.** On a nearby screen, while the mist has a colour, a small capsule above the dial names the reason, and tapping it opens the sync line's alert with its fix. "Back in sync" and a retry that is starting have nothing to fix. It fades with the mist and so stays on red.

## Numbers down the dial (user's decisions 2026-12-07)

- **Each notification counts once, on the tab where it opens** (`noticeTab`). Shelf and its bell count Bloom and unlocked covers; the bell's list still shows everything. Unread chat in every circle counts on Circles, not just the open circle's, and no longer on Messages. Me can now have a number: friends to review.
- **The number moves with you.** While a tab's gems are out, what one of them holds shows on that gem and not on the tab. Messages' gems hold nothing, so its number stays. A number hides the timer's or meetup's dot; the dot is back when the number moves on.
- **A tab that isn't on the dial** (hidden, or Events before it is earned) counts on the bell.
- **The closed dial keeps its dot**, and shows it on Shelf too once the bell has tucked away with something on it.
- **Leaving Events or a meetup marks its news seen**, as leaving the bell and Messages already did.

## Source code link (user's decision 2026-12-14)

- **Settings → General → About → Source code** (GitHub) hands the public repository's address, `SOURCE_URL` in `src/config.ts`, to the browser when the reader taps it, as Words → Search the web does. The app itself sends nothing, and the address is never put in a request header. The AGPL asks that the source of every shipped build be public; this row is where a reader finds it. The repository is `tanay-o/Stoddle` for now; if it moves to an organisation, GitHub's redirect keeps older builds' link working, and `SOURCE_URL` changes with the next build.

## Import any file (user's decision 2026-12-15)

- **What it reads.** "No matter what kind of file you get, you should be able to deduce the book name and the ISBN number from it." The picker takes any file, several at once. Goodreads and StoryGraph CSVs keep their own reader (`domain/importCsv.ts`); everything else goes through `domain/importAny.ts`: JSON of any shape (every object with a title or ISBN, however deep, grouped by the list it is in; a list with no sure book in it, such as a list of people, is left out unless nothing else is found), tables with any delimiter (`,`, `;`, tab, `|`) and any header names, or none (then the column of valid ISBNs, the text column with the most different values for titles, and the one to its right for authors), XML and HTML (elements, attributes, tables), Excel `.xlsx` (every sheet; `data/readImportFile.ts` unzips with `fflate`, `domain/xlsxRows.ts` reads the XML), and anything else as lines (bullets and numbering dropped, an ISBN anywhere, "Title by Author" or "Title – Author"; a first line that only names something, followed by a blank line or over a bulleted list, is a heading). Field names match ignoring case, spaces and punctuation. UTF-16 text (Excel's "Unicode text") is read too. PDFs, Numbers files and pictures say to save as CSV first. As a last resort every valid ISBN in the file becomes a book.
- **Values.** Empty, `null`, `(not provided)` and the like are absent. A rating of 0 is none. Dates are read when they begin year, month, day, or are an Excel day number or seconds or milliseconds since 1970; each is kept as noon that day. Piles: read, finished, completed are Finished; reading is Reading; anything naming did-not-finish is Did not finish; else Want to read. A finished date with no pile means Finished.
- **ISBN only.** Such a book is titled `ISBN 978…` (`placeholderTitle`), so no schema change. Get covers and page counts becomes **Get titles, covers and page counts** and, by the same ISBN lookup under the Internet setting, replaces only a placeholder title and an empty author. A title the reader has is never replaced. No new kind of internet call.
- **Several files.** Records of one book are merged: the same ISBN, else the same title and first author, or the same title when one has no author. A shelf beats a reading state, every finished read is kept (the latest is the book's own when it is finished), and otherwise the first value found wins. A Stoddle export must be picked on its own.
- **Telling a Stoddle export apart.** It is a JSON object with `"format": "stoddle-export"` (written first), no longer any file starting with `{`.
- **Non-Latin titles.** `normalise` kept only `a-z0-9`, so every non-Latin title became empty, and two such books with no author shared the key `title:|`; the second was skipped. It now keeps letters, marks and digits of every script. Keys with an empty title part, stored by older imports, are ignored when planning, so they block nothing; the ISBN or the recomputed title does the matching.

## Covers always try (user's decisions 2026-12-15)

- **Why.** Testers saw "Open Library couldn't be reached" on many phones, on Android and iPhone alike, with the internet on. On 2026-12-15 `openlibrary.org`, the API server behind search, the Books API, works and editions, refused every connection from two unrelated networks, while `covers.openlibrary.org` kept answering. Every cover lookup started with a search, so no book could get a cover. Covers also ran only when Shelf opened, when the app came back to the front, or when the phone came back online: never at a cold start. One failure ended the run, and nothing tried again by itself.
- **Covers by ISBN.** A book with an ISBN asks the covers server first: `https://covers.openlibrary.org/b/isbn/<isbn>-M.jpg?default=false`, which gives the cover or a 404. It is the same ISBN to the same Open Library, through `src/data/bookLookup.ts` only, and it needs no search. Without a cover there, the search and the work's or an edition's cover follow as before.
- **Every launch, and again on its own.** `sweepCovers` runs at launch once the library has loaded, on coming to the front, on coming back online and when Shelf opens. It fetches Stoddle picks' own covers, then every other coverless book. A book Open Library refused no longer ends the run, because the next book's ISBN cover may still come. Busy, a timeout or no network still end it. While some book is left unreachable and the app is open, the sweep runs again after 30 s, 2 min, 5 min, then every 10 min. It stops in the background.
- **A picture on the phone always replaces a binding.** A book with no cover wears the newest cover the phone already holds for it: an unlocked cover, a kept "Your cover", or its circle's cover. This runs at each library refresh (`wearKeptCovers`). An unlock puts its cover on a book that shows its binding, in the same transaction as the Bloom, and clears a "took it off" mark. A cover the book already wears is never replaced. A book whose cover the reader took off stays bare until they set or unlock one (until 2026-12-16; since then it never does).

## Import fills what is missing (user's decision 2026-12-16)

- **Why.** A Goodreads account data download (`shelvings.json`) has titles and piles only. Importing the website's library export afterwards skipped nothing it should have and filled nothing in. A book with no author matched neither by ISBN nor by title and author, so it came in a second time.
- **Matching** (`planImport`). Each book in the file is matched to one already here: by ISBN first (scanned, or imported, which lives in the import key), then by import key, then by title and first author, then by title alone when one side has no author and only one book here has that title. When two books here share the title and nothing tells them apart, the file's book is counted as already here and left alone, never added. Anything with no match is added once, however often the file repeats it.
- **Filling** (`fillFrom`). A matched book gets only what it lacks: its real title (only in place of an `ISBN 978…` placeholder), an author, an ISBN (as its import key, never the camera's `isbn`, and not one another book here holds), a page count (not below the furthest page logged, a page floor or a stopped page), a rating, a review, and dates. Dates come only where the reader's own pile has room for them: a finish date for a book on Finished or Didn't finish with none, a start date for one past Want to read and Reading next with none (never after the finish date), and earlier reads only for a book with none kept. The pile, binding, added date, sessions, cover and anything the reader has stay as they are. An untouched Stoddle pick is never filled. A book matched twice in one file is filled once.
- **One transaction.** New books, their reads, filled books and their new reads are written together, or not at all (`data/library.importBooks`). The Import screen plans the file for its preview, and the store plans it again against the library as it is when Import is tapped.
- **What the reader sees.** The preview says how many books are already here, how many get what they're missing, and which kinds of detail ("author, ISBN, rating and reading dates. Nothing you have is changed."). A file with nothing new but more to say offers **Fill in N books**. Afterwards: "N books already here got what they were missing." Books that gained an ISBN show up for **Get covers and page counts**.

## Cover order, the background, and never giving up (user's decisions 2026-12-16)

- **Why.** Covers came picks first, then newest added first, with no regard for what Shelf shows. Nothing paused off screen: iOS froze the app mid-lookup, and the book in flight was marked "couldn't be reached" or ended the run. Picks had their own run with no guard, so two could fetch the same cover. Covers from the import fill showed only every 10 books. A book that found nothing was skipped for the rest of the launch.
- **One run, Shelf's order** (`runCovers` in `stores/library.ts`, `coverOrder` in `domain/coverStatus.ts`). Every trigger (launch, the foreground, back online, Shelf, a new book, the retry timer, Settings → Covers, Add Stoddle picks) joins the one run. It looks for Reading now's books first, then the books each pile below shows (Reading next, Want to read, Finished, Didn't finish, up to 10 each), then the rest of each pile. It picks the next book again after each one, so a book moved or added mid-run takes its place. A pick asks for its own cover id first, then by ISBN or title like any book. Each cover shows as it comes; the import fill's too. The run waits for an import fill rather than giving up, and circle covers go after it.
- **Server problems always retry; "not found" pauses.** A book Open Library couldn't be reached for (busy, down, too slow, no network) is tried again at every sweep: after 30 s, 2 min, 5 min, then every 10 min while the app is open, at every launch and when the phone comes back online. A book it has no cover for (by ISBN, or by title and author) is paused for a day, kept across launches in kv `covers.notFound`, and looked for again at once when its ISBN, title or author changes or on Find missing covers. Circle covers follow the same rules. A cover the reader took off stays off (until 2026-12-16).
- **Off screen.** iOS: the run waits at the book boundary and goes on when the app comes back; a lookup cut off by the app leaving is asked again, never marked. Android: a run of 3 books or more shows a quiet progress notification ("Getting covers", "4 of 40", with a bar) as a foreground service of type `dataSync` (`FOREGROUND_SERVICE_DATA_SYNC`, declared on notify-kit's `ForegroundService`), which keeps it going off screen. It comes down the moment the run ends, however it ends; it is never left behind. The import fill shows the same notification ("Getting book details"). It can only start while the app is on screen. Shorter runs wait off screen as on iOS. The notification is local: it sends nothing.

## Why a binding, and a typed ISBN (user's decisions 2026-12-16)

- **Why it is still a binding.** Settings → Covers and, new, the book view under the title say why a book shows its binding: waiting to be looked up (or Internet lookups is Never), Open Library couldn't be reached (Stoddle keeps trying), no cover for its ISBN yet (Stoddle looks again tomorrow), no ISBN and no cover under its title (add the ISBN in Edit Book), or you took its cover off (`bindingReason` in `domain/coverStatus.ts`). An ISBN an import brought counts as one.
- **The ISBN can be typed in Edit book.** It was read only and came only from the camera. Now the ISBN row is a field for every book, showing the camera's ISBN or else an import's. It takes an ISBN-10 or 13 (kept as ISBN-13), or empty to clear it. A wrong one says "Enter a 10- or 13-digit ISBN, or leave it empty." Another book with the same ISBN is said under the field but allowed. Save asks first ("Change the ISBN?": its cover and details may change; reading, dates and notes stay). A book wearing a cover gets **Change and Find Cover**, which wears the new ISBN's cover once it comes and keeps the old one in Your covers, or **Change, Keep Cover**. The app can't tell an Open Library cover from a photo or a picked edition, so the reader chooses. Then the details and editions are looked up again by the new ISBN, as Internet allows, and a book with no cover goes back in the cover run at once. A typed ISBN pays no scan Bloom and doesn't mark the copy owned.

## Report (user's decision 2026-12-14)

- **Report**, beside Block on a person's page and in a Messages conversation's long-press menu, answers App Review guideline 1.2 (a way to report people in an app with user-generated content). It asks first, blocks the person (as Block does, if not already blocked), then opens a `mailto:` draft to `REPORT_EMAIL` with "Report: <name>", a prompt and the app's version. The draft never holds a device address. With `REPORT_EMAIL` null, Report only blocks. Since 2026-12-15 it is `report@getdankat.com`, forwarded by Cloudflare Email Routing.
- Stoddle has no server, so a report can't take anything off other phones. Reporting one message rather than a person is in `docs/IDEAS.md`.


## Picks by genre, a required genre, and Open Library IDs (user's decisions 2026-12-16)

- **Two genres are required.** Onboarding's "What do you read?" lost Skip; Continue needs two genres (`MIN_GENRES`), since some genres have only a few picks (Philosophy 4) and two make a fuller starting library. The profile editor won't go below two (`toggleGenre` in `domain/profiles.ts`). Profiles made before, or brought back by a restore, may still have none: their picks come from every genre.
- **Picks come from the reader's genres.** The catalog (`domain/picksCatalog.ts`) is generated by `scripts/resolve-picks.py` from the user's list (`docs/picks/source.md`). The script checks each book against Open Library at build time, once a second as Stoddle, keeping every answer in `.picks-cache/` (gitignored). The work: the search by title and author (an exact title before a longer one; by title alone, with the author's first four letters, when that finds nothing) and the list's own work (when its author matches, whatever its title) compete, and the one with most editions wins. The ISBN is kept only when Open Library files it under that work, else an ISBN of any of the work's editions, any language or format, since only the cover matters (user's decision 2026-12-16); an English print edition with a cover comes first. The cover and page count come from that edition, else from the work's other editions. The hand-written list's IDs were mostly wrong. A book is left out when Open Library has no edition with an ISBN, cover or page count for it, and also when the match is not sure (user's decision 2026-12-16): found by title alone, under another title, or a work with fewer than 10 editions, which may be a minor copy. `docs/picks/report.md` lists both and every correction. 192 of the 264 books are in; each genre has 4 (Philosophy) to 13 (Classics). Covers are still not bundled.
- **Choosing** (`choosePicks`): the first book of each of the active profile's genres, then the second of each, until 50 (`MAX_PICKS`). A book in two genres comes once. **Shelves** (`spreadPicks`), as before: four on Reading now, four Finished and rated 4 to 5, four on Didn't finish, the rest on Want to read; the made-up pages come from a hash of the title, so they never move. Picks still come only through Add Stoddle picks, whose question names the genres ("Curated for you from Fantasy, Sci-fi and Horror"). A profile added later adds no picks. Picks now carry their ISBN, so an import or scan of the same book finds them, and the cover sweep can ask by ISBN.
- **Each book keeps its Open Library work ID** (`books.ol_work`, migration 027): from the picks catalog, from the first details lookup that finds the work (a scan, a title pick, Fetch details again, a book view's first open), or typed in Edit book (the ID, `/works/OL…W`, or a link to its page; `parseOlWork`). A lookup never replaces one. A new ISBN typed without an ID clears the old ID, so the new ISBN's work takes its place. With an ID, the details search asks for that work by its key (`search.json?q=key:/works/OL…W`) instead of the ISBN or the title, and the editions list needs no search at all; an ID Open Library doesn't know falls back to the ISBN or title. Covers keep their order: by ISBN first, then the work's cover. Changing the ID in Edit book asks first, as the ISBN does; Change and Find Cover then finds the cover by the work. The ID shows nowhere else. Exports carry it and restores read it back (only when it is an ID). Lending doesn't send it. The cover sweep and import fills don't save the work they find; the book's first details lookup does.

## Covers always arrive (user's decisions 2026-12-16)

- **A slow cover is never "no cover".** Cover images may take 30 seconds (`COVER_TIMEOUT_MS`; API requests keep 10): many come from the Internet Archive after two redirects, which took up to 8 seconds on a good line. A download that fails (too slow, no network, a server error) is asked for again after 2 and 6 seconds, then throws. `cover()` gives null only when Open Library has no image there (a 404, its blank GIF, a file far too big); before, every failure was null, so a book was marked "not found" and paused a day. A limit (403, 429) isn't retried at once.
- **Every edition is tried.** `coverFor` goes through the ISBN cover, the work's cover, then each edition's cover in turn until one downloads (it tried three), then, last, any book of the same title even by another author: a binding is the last option and a wrong book's cover is a risk the user accepts. An ISBN-only import's "ISBN 978…" title is never searched for. Two covers that fail end the lookup, to be tried again.
- **One slow book never holds up the rest.** A book too slow or whose cover failed is marked `unreachable` and the run goes on; only busy or offline end it, or three such books in a row. In the next run, books not tried yet come before those. Circle covers do the same, and one circle's slow book no longer stops every other circle. Settings → Covers says "Open Library was slow or couldn't be reached. Stoddle keeps trying."; "not found" says "Open Library has no cover for this book yet", no longer blaming the ISBN.
- **Never back to the binding.** Edit book's **Remove Cover** (was Remove Photo) keeps the cover in Your covers, then the next cover the phone holds goes on (the newest other kept or unlocked cover, else its circle's, `nextCover`); with none, one is looked up online (the editions' covers, then the usual lookup) unless Internet is Never or the phone is offline; with none found, the cover stays and the page says "No other cover found, so this one stays." `covers_removed` is cleared (migration 028) and no longer written, so covers taken off before are looked for and dressed again. Settings → Covers lost Bring back removed covers and "You took its cover off".
- **A circle cover dresses the library book at once.** `dressBindings` runs `wearKeptCovers` after circle covers arrive (from Open Library or a member), not only at the next library refresh. A mesh request nobody answers for 2 minutes counts as unanswered, so the next holder is asked or Open Library fills in (the SDK answers every request, with a timeout at worst; this is in case it can't). Circle books look up their cover once (`coverFor`), not by ISBN first and then again.
- **Locked covers are on the phone before they're opened.** The cover pull offers only editions whose cover is downloaded (`edition_images`, migration 029, by cover id; not exported), three posters (was five), and an unlock takes the stored image: no `online()` check, no fetch, no Internet question, so it works offline and under Never. A book with none downloaded shows the dotted **Find more covers** card in the pull card's place; a tap downloads its next three locked editions (`editionsToFetch`: in `pickEditions` order, skipping any Open Library has no picture for, one at a time through the 30-second cover download) with a bar in the card, and the details gem shows downloading. Nothing downloads on its own, for any book (user's decision: only on that tap), and nothing tops up after an unlock: when the downloaded ones are all opened, the card comes back. A downloaded cover the book already wears isn't offered; a book on its binding wears the first one. The editions list must already be on the phone for the carousel to show; without one, the box's tap gets it with the details.
- **Get details keeps what it got.** When the details request fails, the editions list it fetched alongside is still kept, and a bare book tries the work's cover then each edition's until one downloads.

## No metrics to Google (user's decision 2026-12-18)

- **What was found.** ML Kit, Android's barcode reader, sends "metrics about the performance and utilization of the APIs" to Google (its terms), through `com.google.android.datatransport`. Builds up to 36 have the sender and internet access in their finished manifest, against "What may leave the phone". ML Kit's terms say images and results are not sent. Nobody has watched the traffic, so what those builds sent is not known. iOS uses Apple's detector and has no Google code.
- **The fix.** `AndroidManifest.xml` removes `TransportBackendDiscovery`, the only place the sender is registered. Read from the library's code (transport-runtime 2.2.6): with no sender, a new metric is refused before it is stored, and the uploader deletes any already stored. `JobInfoSchedulerService` and `AlarmManagerSchedulerBroadcastReceiver` stay on purpose: they run that uploader, and without them the old metrics would stay on the phone and scheduling would fail at every launch.
- **The guard.** `android/app/build.gradle` stops any build whose finished manifest has the sender.
- **ML Kit is gone (2026-12-19).** ZXing (`io.github.zxing-cpp:android`, Apache-2.0) reads codes on Android, as a Vision Camera output of our own (`modules/barcode`). The manifest entry went with ML Kit; the build's check stays, and `no-metrics.test.ts` fails if any package brings ML Kit back. The part that deleted metrics already waiting went too: on a phone updated from build 36 or earlier they may stay in the app's private storage, with nothing left that could send them. ZXing stays at 3.0.2, the last release built for Kotlin 2.2, which React Native 0.88 uses.

## Book scanner (1.1, 2026-12-19)

- **Every code in view is checked** and the first valid ISBN wins; price and shop barcodes are ignored. An ISBN counts once two reads agree. A barcode that isn't a book's is named only after 1.5 s alone in view.
- **Blur and darkness come from the reader's own frames on Android** (`modules/barcode`, the middle of the grey picture), not from snapshots as planned: no extra pictures are taken. The limits (`BLURRED_BELOW`, `DARK_BELOW` in `domain/scanState.ts`) are first guesses until phones have been tried.
- **iPhone has no blur hint.** Vision Camera can't take preview snapshots on iOS and Apple's detector says nothing of blur, so the 4-second "Can't read it yet" stands in, as the plan allowed.
- **Close focus on iPhone:** where there is an ultra-wide lens, the scanner uses it and the normal lens as one camera, so iOS can switch to the one that focuses close up. Android chooses its lens itself.
- **A lookup that fails no longer drops you into the form.** The scanner says what happened, with Try again and Type it in. Trying again after you allowed the lookup doesn't ask twice. Never still goes straight to the form.
- **QR scanning is unchanged**: no light, no tap to focus, the same lens. It shares the camera code (`ScanCamera.tsx`).

## Page scanner (1.1)

Quotes are kept in `book_quotes`, the rules for what a page says are in `domain/pageText.ts`, the reader is `modules/page-text` and the screen is `features/scan/ScanPage.tsx`.

- **PaddleOCR on Android, chosen by the user on real pages (2026-12-20).** Eight photos of English and Marathi pages, curved, shadowed, sideways, with pen notes and parts of the page beside them, read on a Mac: PaddleOCR got 0 to 3.4% of letters wrong, Apple's Vision 0.2 to 2%. The page number was right in every photo that has one, and none was suggested for a page without one. Hindi, hardbacks and the phones themselves are still to be tried.
- **PaddleOCR follows a curved line.** It cut straight strips, which lost words near the fold. Each strip now bends with its line.
- **Vision reads a page twice when it has no Devanagari:** with Hindi first, then in English alone, which is more accurate.
- **Vision is warmed up as the camera opens**, since its first read after an install can take half a minute on a Mac. Time it on an iPhone.
- **Lines of two pages are never joined.** The fold is found from where lines start and end, and the gaps between words split a line read across it.
- **Keeping a quote has no confirm box** (user's design 2026-12-20): the text is corrected in place and Keep Quote saves it.
- **Edit book only fills the Pages field.** Save checks it as it does a typed one, so it is never below a page already logged.
- **In the book view there is no Type it in**: words have their own field there, and quotes are typed in Log reading.
- **One text model on Android, not two.** PaddleOCR's Devanagari model reads Latin letters too, and read a blurred English test page far better than the Latin and English ones (0.3 to 2% of letters wrong, against 26 to 74%). With the smallest line finder that is 10 MB of models; with ONNX Runtime the app's download grows by about 16 MB. It can't read œ.
- **ONNX Runtime stays at 1.23.2.** Version 1.32.0 has a telemetry sender for Microsoft and asks for internet access in its manifest (found 2026-12-19). 1.23.2 has neither. The build stops if the sender is in the finished manifest, and `no-metrics.test.ts` holds the version.
- **Tried first on made-up pages**, on a Mac: an English and a Hindi page, each clean, then dim, blurred and curved. Letters wrong:

| | English, clean | English, dim | Hindi, clean | Hindi, dim |
| --- | --- | --- | --- | --- |
| Apple's Vision | 0.1% | 0.2% | 0% | 0.2% |
| PaddleOCR | 0% | 0.4% | 1.1% | 4.8% |
| Tesseract | 0% | 83% | 0.2% | 74% |

- **Page numbers on Android:** 190 of 192 printed alone in eight fonts were right; the two misses were a lone 1 read as I. On the clean English page it read 47 as "4>", so the reader always confirms the number.
- **Vision is asked for Hindi before English, and not left to detect the language.** The other ways misread the page number १२३, once as "PP3".
- **Vision's first read can be slow.** On a Mac a newly built program took 32 s for its first page and 0.1 to 0.3 s after. Time the first scan after installing on an iPhone.
- **The photo** is saved straight into the module's own cache folder, never the system's shared one, and only files in that folder are read and deleted.

## Moving your page back (user's decisions 2026-12-18)

A tester logged a book to its last page by mistake and couldn't go back: the spec made the current page the furthest one ever logged.

- **You set your page.** Change Page… in the Edit menu, for a book on Reading now with a page count, moves it forward or back. Kept as `books.page_set` and `page_set_at` (migration 030). From then the page is the one you set, or the furthest reached by the sessions logged after it. A book whose page was never set works as before.
- **Sessions stay** as logged, with their minutes, pages and pace. A wrong one is corrected or deleted in History, which the book view now shows too.
- **Logging from an earlier page asks.** A new session that ends before your page offers to move the page to its end or leave it. Never silent.
- **A re-read starts at page 0.** Read It Again sets the page to 0; the first read's sessions, dates and rating stay.
- **Circles** get the page in `now.page`, which may now go down. There is no new field, so older versions read it. The spoiler guard follows it.
- **No Bloom** for moving the page: milestones still count sessions only.
- **The page count** still can't go below the furthest page logged, so old sessions stay valid.

## Log reading from any pile (user's decision 2026-12-18)

- **The gem shows on every pile** (F13; before, only on Reading now). Log reading says "Saving moves this book to Reading now." over the disc, so the move is never a surprise. Nothing moves until Done, and a session that can't be saved moves nothing.
- **A finished book asks first**, "Reading it again?", before the page opens, because the answer decides where it starts. **Read Again** starts at page 0 and moves the book on Done, as Read It Again does; its earlier dates and rating stay. **Keep on Finished** saves the session and leaves the book, for one you forgot to log. It starts at page 0 too, as a finished book sits on its last page, where the disc can't turn.
- **The move comes before the session**, since a re-read's page counts only the sessions logged after it went back to 0.
- The answer is kept in the waiting log's draft (`finished`), which older drafts don't have.

## Circle books from your shelf (1.1, user's decisions 2026-12-18)

- **The bug:** `createCircle` always made a new library book, so a book already on the shelf was there twice. It now links the book picked, or one that surely matches (`matchLibraryBook`).
- **What counts as the same book:** the same ISBN, or the same title and author (case, accents and punctuation aside), with the same page count. Before, title and page count alone decided, so another author's book could match. When the page counts differ or one is missing, the reader is asked. The launch catch-up (`adoptCircleReading`) can't ask, so it uses only sure matches.
- **Finished books:** linking used to move any book to Reading now. Making a circle with a finished book, or adding one the circle has already started, asks whether it is a re-read; Keep on Finished only links it. "I'm reading this" doesn't ask: the tap says so.
- **Adding a book to a circle** links a book picked from the shelf at once, but moves it to Reading now only when its start date is today or earlier. A typed book still touches nothing until "I'm reading this".
- **What travels:** a new circle's book now carries its ISBN in `meta.book`, as Edit book already wrote it, so 1.0.0 phones read it. Which library book it is (`libraryBookId`) never leaves the phone. As with any linked book, the sessions the circle still keeps are sent to it, without notes; the form says so.
- **The demo** always makes its own books, so its made-up reading can't land on a reader's own copy.
- Copies already doubled can be merged since 2026-12-19: see Doubled books.

## Doubled books (1.1, user's decisions 2026-12-19)

- **Why:** #41 stopped circles from doubling a book, but adding one by hand or by scan never looked for your copy, and the doubles already there stayed.
- **Adding a book you have** offers your copy (`copyOnShelf`). The same ISBN, or the same title, author and page count, is a sure match: Open My Copy, or Cancel. When the page counts differ, or your copy is another edition, it asks, and Add as a New Book stays. Your copy gains only what it lacked: the scanned ISBN (and it becomes owned), the page count, the cover.
- **Existing doubles are merged only when the reader says so.** Shelf shows one double at a time. Keep Both is remembered by the two book ids (`kv`, `shelf.doubles_kept`).
- **What counts as a double** (`sameShelfBook`): the same ISBN, or the same title and author, also when the page counts differ, since a book typed in by hand rarely has the scanned copy's count. Two copies with different ISBNs of their own are two editions and are never offered. An import's ISBN can match a copy but never tells two apart: it needn't be the edition held.
- **Not offered:** two copies that both have an open loan, or that are both linked to one circle. Neither can become one book without dropping something.
- **Only the book becomes one** (`planMerge`; the user's decision, in place of asking which rating to keep): nothing is chosen between. Every quote and word stays, and every session, one logged in both once. A second finish becomes an earlier read with its own rating and review, also when both are from the same day but say different things. Where the other copy has no finish date, its rating and review are added to the book's review, so no date is made up. A cover that differs is kept as an unlocked one. When one copy is finished and the other is being read, the page is the new read's.
- **Bloom is never paid twice.** It is paid by book id, so a merge writes rows of 0 Bloom for what either copy was paid for. The balance doesn't change.
- **All or nothing:** one transaction, in Bloom's write queue. It can't be undone, and the sheet says so.
- **Circles** linked to either copy get the merged sessions, without notes; the sheet names them. Nothing new is sent, and phones on 1.0.0 read it.
- **The Lent shelf** showed a lent book a second time, by the user's choice, until 2026-12-27 (see "A lent copy is on Lent alone").
- Quotes kept on their own (`book_quotes`, migration 031) move with the rest. The "every table" test in `__tests__/data/mergeBooks.test.ts` fails when a new table that points at a book is left out.

## Locking never stops the timer, and many quotes a session (1.1, 2026-12-19)

- **The phone locking on Log reading leaves the timer running (user's decision)**, whether it locks itself or you lock it. Leaving the page for another screen of the app pauses it until you are back, as before.
- **Other apps count too, when you go straight from Log reading.** An iPhone can't reliably tell an app whether it was locked or left for another app; guessing wrong is what lost long reads. So all time away from the page in the background counts, the same on Android. One session still counts at most 24 hours.
- **If the phone closes Stoddle while it is locked**, the time until the next launch counts. The timer then waits on the dial, paused, until the page is opened.
- **`RCPhoneLock` is gone**, on both platforms, with nothing left to ask it.
- **Several quotes in one session (user's request).** On Log reading, Enter or **Add quote** keeps the quote with the book at once (`book_quotes`) and clears the field for the next. Quotes added stay if the log is discarded, and can be changed or deleted in the list under the field. One still in the field at Done is saved with the session, as before. Editing an old session keeps its one quote field.

## New fonts (1.1, user's decisions 2026-12-18)

- **Vollkorn for all text, Young Serif for the ceremonial titles.** They replace Literata and UnifrakturMaguntia, picked by the user from samples. The plan's three pairs were dropped: the user asked for another bookish font. The `blackletter` styles are now `ceremony`.
- **Vollkorn's files are changed** by `scripts/make-fonts.py`; its licence allows it and reserves no name. Small caps and other unused alternates are cut, so all four fonts are 905 KB, under the design's 1 MB. Level figures are the default, because its own drop below the line; a style setting would have missed the numbers drawn in the Log disc. Its line box is moved, because text sat about 3 pt high in buttons and rows. Young Serif is unmodified.
- **Larger sizes, same line heights.** Vollkorn's small letters are about a tenth shorter than Literata's, so each style is 1 to 4 pt larger. The ceremonial titles went from 38 to 34 pt, as Young Serif is wider and taller than the blackletter.
- **Ancient Greek falls back.** Vollkorn has modern Greek, Cyrillic and Vietnamese, but not ancient Greek's accented letters, which Literata had. Those show in the phone's own font.
- **Done shows the logo** above "You're in.", fading in with it.

## Reading stats (1.1, user's decisions 2026-12-19)

- **Depth counts timed sessions only** (user's decision). A typed session is stamped when it is saved, so two typed in a row would look like one long sitting. Typed ones still count in Rhythm's days and as points in a book's story.
- **Twelve weeks for all of Reading stats**, Depth too. The plan gave no period for Depth.
- **Hours can run late:** a timed session is stamped when it is saved, not when the timer stops.
- **A day is the day a session ended**, as in the streak. Only the hours are split at midnight.
- **The finish range passes over weeks without reading**, so a holiday doesn't push it out for ever. It is widened to hold the 14-day pace, so it normally holds the Projected finish tile's date. The two can differ for up to two weeks after a log that went too far, or after you finish a book and start it again: the tile counts that reading, the range doesn't.
- **Tapping a sitting** isn't in the plan. Without it the marks would show that you felt something, but not what.
- **Quotes** marked are those saved with a session, and those kept on their own (`book_quotes`) on the day of a sitting, before it ended. One kept at another time has no mark.
- **The demo** has Jane Eyre, 16 timed sessions over six weeks. The approved plan said Middlemarch, but at 896 pages its finish is too far off to show the band.

## Shelf's headings and the dial's label (1.1, user's decisions 2026-12-19)

- **Reading now is the main shelf, and looks it.** The user tried larger headings (21 pt) and a larger book title (26 pt) on a simulator and found both too big. Reading now's heading is now 16 pt semibold (it was 14 pt grey) and its book title 20 pt (was 24). The other shelves are a few sizes smaller: headings 13 pt semibold, book titles 17 pt (were 21). Each heading has a very small icon in its own colour.
- **Reading now is shorter**, by about 64 pt from the logo to the bend. Covers keep their size. `BookShelf` is shared, so Circles' shelves have less room under their covers too; their titles keep their size.
- **The dial's label moved above the gems.** In the middle of the arc it was under the thumb. On a tab's own gem it now names the tab as well.

## Send feedback and crash reports (1.1, user-approved mock-up 2026-12-19)

- **Nothing is sent by the app.** Each row, and Email Report, hands over to another app. Crash services such as Sentry or Crashlytics were left out, as they send data on their own.
- **Asked only once.** The saved report is deleted as soon as the question shows, not when it is answered, so closing the app on the question doesn't bring it back.
- **Only places in the bundle** are kept from the stack: no function names or folders. When the cleaning can't tell what is the reader's, it takes out more.
- **What isn't caught:** crashes in native code, freezes, and errors in animations (they run outside the main JavaScript). Nor is a crash before the database opens, or one while a longer save is under way, whose undoing can take the report with it. Android vitals and TestFlight still count them.
- **Google Play's line** can't tell a test from the public store, so it follows `PLAY_REVIEWS_PUBLIC` in `src/config.ts`.
- **The demo** leaves a sample report, marked as one, for the next launch to ask about. It never replaces a real one.

## The dial's label on the mist (1.1, user-approved mock-up 2026-12-19)

- **The plan asked for a background** behind the name. The user turned down a solid one (too bright) and a blur (like glass), and chose the mist already there, lifted a little and rising slowly.
- **The name can move again**, up over a tab's own gems and back. The lower place is clear of the page's middle, which is what the user asked for.
- **The mist's canvas is always as tall as it can rise**, about 500 pt. Resizing it as the dial opens could flash. The empty part is skipped early in the shader.

## Import a library, Part 1 (1.1, user-approved design 2026-12-20)

- **Fable and Apple Books aren't listed**, where F14 said to show them with a note. No export was found in either's help pages, and the user chose to leave them out. Their entries are commented out in `src/features/log/importSources.ts`, ready for the day one exists.
- **Readwise, LibraryThing, Libby and Kindle** wait for real export files (Part 2).
- **The steps on other services' pages** were checked on 2026-12-20 against Goodreads' help and several guides. Both export pages need a sign-in, so they still need following on a phone, signed in, before a release.
- **A pasted book has a shelf of its own**, not one for the whole list. Its match is taken only when the title, and the author if typed, agree; otherwise it stays as typed (since 1.2 the reader ticks or crosses each one). Open Library's search results carry no work ID here, so a pasted book gets one at its first details lookup, like any other.
- **A comma in a pasted line belongs to the title** ("Eats, Shoots & Leaves"). Only when that finds nothing is it tried as "Title, Author".
- **One download run.** Importing uses the same cover run as everything else, in two parts: the books Shelf shows, then the rest. Details the reader agreed to are kept in `kv` (`import.details`) until each has been asked about.
- **A book with no cover on Open Library counts as tried**, so it never holds the page up. When nothing comes for 20 seconds, or the phone is offline, the reader can open the app anyway.
- **Saying no to the lookup** skips the page. Covers still follow the app's own rule for missing covers.
- **Older Windows files** are read as Windows-1252 when they aren't valid UTF-8. Other old encodings can't be told from it, so those files still need saving as UTF-8.

## Back on every page (1.2, user's decisions 2026-12-23)

- **Log reading's Cancel is now two buttons.** Cancel threw the session away, while Android's back and the swipe down kept it waiting. The Back arrow keeps it, like them. **Discard** throws it away, asks first, and shows only when something is typed or turned, a timer is on the book, or a session was brought back.
- **The full-size cover has no arrow**, though F19 says every opened page: it is meant to show the cover alone. A tap, a swipe down, Android's back and a screen reader's escape close it.
- **Setup has the arrow too**, on every page after Welcome except Done.
- **The arrow has no pill or bubble behind it** in the book view and on Bloom, so it looks the same everywhere.
- **Lend a book opened from the book view** is still a sheet on iPhone, with the stack header's arrow.

## The new voice and fonts (1.2, user's decisions 2026-12-23)

- **Every word was rewritten** to `docs/VOICE.md`. Buttons and alerts are in sentence case, though Apple's alerts use Title Case.
- **The welcome line stays:** "Read near the people you read with."
- **Two lines of the brand sheet aren't used**, because the app does less: "Everything stays on your phone" (what you share leaves it) and "No servers" (Open Library is one). The app says "until you share it" and "no server of ours".
- **Saved words are unchanged:** reasons for stopping a book, genres, interests, export headings, route names and the database's `unlock` names. Settings search still finds the old words.
- **Reset this phone** said only that circles and messages go. It always deleted everything, and now says so.
- **Fonts:** the brand's Loubag and Black Mango aren't free to ship, so headlines use Philosopher Bold (OFL), with Montserrat for text. Philosopher lacks letters such as ą, ł and ő, so names and book titles stay in Montserrat. Montserrat has no Greek, which Vollkorn had: the phone's own font shows it.

## Shelf shadows (1.2, user-approved mock-up 2026-12-23)

- **Medium of three strengths** for both shadows, chosen by the user in light and dark. In dark mode both are faint, because the page is nearly black.
- **The shadow under the bend is 12 faint layers that all hang from the line**, not a gradient: an SVG gradient can't follow a curve. Hairlines side by side showed as stripes on the simulator.
- **The painting behind Reading now has no fades** (user's request; not in F20). It runs crisp to both sides of the screen and is cut along the bend, where the shadow starts. The paper wash over it stays, so the text reads. The preview for placing it shows the same cut.
- **Android before 9** can't draw a `boxShadow`, so books there keep the older shadow.

## Search for a book (1.2, F25, user-approved mock-up 2026-12-23)

- **New things that go to Open Library:** the words typed, only on tapping Search; the cover ids of the books found; and the work id of a book whose preview is opened. Ask Each Time asks once a search, covering all three. Never sends nothing.
- **The phone's language is not sent** (user's decision). Open Library then gives a book's most common cover, which is sometimes a foreign edition's.
- **Covers come by cover id, not by ISBN.** Open Library limits covers by ISBN, and scrolling would soon reach it. Only a typed ISBN with no cover id uses the ISBN.
- **A typed ISBN isn't kept on the book**, because an ISBN stands for a scan and earns Bloom. The book keeps its Open Library ID.
- **A book you have is matched by Open Library ID, then by title and author, whatever its page count.** Open Library gives the middle page count of all editions, so it seldom equals yours. To add another edition, use Add a book, which still asks.
- **Words too vague to search**, such as "the", are refused by Open Library (422) and show as No books found.
- **A book added to a shelf other than Reading now leaves the middle book of Reading now where it is.** Before, every added book was chosen, because all went on Reading now.

## Your copy (1.2, F27, user-approved mock-up 2026-12-24)

- **Which cover is the copy's was never written down**, so migration 033 guesses: the cover the book wears, unless that is an unlocked edition; then the earliest cover kept as its own; else the edition after all. A photo of the front corrects it. New camera covers are recorded as they are taken.
- **The copy's cover is stored again beside the worn one.** They are often the same picture, so an owned book takes a little more room. In return no change of cover can lose the copy's.
- **Lending sent the wrong cover.** The 2026-12-02 decision was that only the lent copy's cover travels, but the code sent the one the book was wearing. It now sends the copy's front. A lent book not marked as owned has no copy on record, so its worn cover still goes.
- **Retaking the front** replaces the photo. The cover first guessed stays among the book's covers.
- **Merging doubled books or restoring an export** joins two copies: a photo wins over a guess, what one lacks comes from the other, and two different notes are both kept.

## Photographing a book (1.2, F27, user-approved mock-up 2026-12-24)

- The photo library's own crop is gone from book photos: its shape was fixed, so a spine of another width or a photo taken at an angle didn't fit. `react-native-image-crop-picker` now only opens the photo library; the camera is the app's own, as in Scan a page.
- **Finding the corners** is our own code (`domain/bookCorners.ts`), the same on both phones. iPhone has a rectangle finder built in, but on Android the usual one is ML Kit, which sends usage data to Google (see "No ML Kit"). Ours looks only near the frame, for straight edges that stop at the corners, and gives up when it isn't sure. It runs once after the photo, not live.
- The photo is held in memory and never written to a file by the app. Only the straightened JPEG is kept, 600 × 900 at most.
- Each side of a copy is saved as soon as its corners are confirmed, so leaving part way loses nothing.
- A photographed spine sets the 3D book's thickness (`spineThickness`), within what 6 to 70 mm of pages would be. Without one it still comes from the page count.
- **Inside your copy** shows only what this phone already has: the copy's note and what borrowers sent back with their loans. Nothing new is sent. Its words are in the phone's own serif (Georgia, or Android's), like the drawn spine, because Skia can't use the app's fonts by name on Android.

## Scanned text as plain text (1.2, F23, user-approved mock-up 2026-12-24)

- **The clean-up is in `domain/paragraphs.ts`**, not in `pageText.ts` as the plan had it.
- **It removes only the page number and the running title** (user's decision). Pen notes that were read stay, without a page number that ran into them. When it can't tell a running title from a chapter's, it keeps the line.
- **Paragraphs start on a new line, with no blank line between them** (user's decision). They are found from indents, larger gaps and short last lines, measured against a margin that follows the page's curve. When unsure, lines are joined.
- **The Quote and Words switch and the Edit button are gone.** What is selected decides the buttons.
- **Known limits:** when the reader misses the hyphen at a line's end, the word stays split ("destruc tion"), and a dash read as a hyphen there joins two words. Both are corrected by typing.

## Your own pages (1.2, step 7a, user-approved mock-up 2026-12-25)

- **The words are edited in our own small native field** (`modules/page-field`), not React Native's `TextInput`, so highlights move with their words and sit in the phone's own menu at the selection. Its README says why.
- **The pages have their own fonts:** EB Garamond Italic for printed words and Caveat for handwriting, with Tiro Devanagari Hindi and Kalam behind them. With these the app's fonts take 2.1 MB; the plan was under 1 MB.
- **The trial is gone.** Pages are added, edited and saved for real (migration 034).
- **A scanned page's photo can be kept** (user's decision, 2026-12-25). Until now it was always deleted. It is kept only when the reader picks **As a photo**, for a book they own: straightened, 1100 × 1600 at most, on this phone. Otherwise it stays in memory while the page is on the screen and is then dropped.
- **+ opens a sheet with two choices**, not the mock-up's shelf of pads in 3D: Scan a page of the book, or Blank page.
- **Left for later** (user's decision): drawing on pages, tabs on the closed book, and picking saved quotes, words and thoughts.
- **Skia reads the page fonts from their files** (`ui/pageTypefaces.ts`), because it can't use the app's fonts by name on Android. Until they are read, Georgia or Android's serif stands in.
- **Notes, tabs and strips come in two packages** (user's decision, 2026-12-25), instead of the mock-up's bound pads: a snap pouch of sticky notes and page tabs, and a see-through paper bag of strips. Stickers and bookmarks are left out for now. Skia draws them, as it draws the 3D book: no new library, no depth buffer, so what hides what is decided by the order of drawing.
- **The + on the page being edited** opens them, and what is picked is stuck on the page. A note goes anywhere; a tab or a strip keeps to the top, right or bottom edge. Notes can't be written on yet.

## The demo, written afresh (1.2, user's decision 2026-12-25)

- **One book has nearly everything**, Pride and Prejudice, instead of a book for each thing: fourteen books became six, five circles two, and two dozen messages seven. Its text is out of copyright, so a whole page can be shown.
- **Nothing in it waits for the internet.** Covers come afterwards, in the background. Its first book has a cloth cover, spine and back painted on the phone (`ui/demoPictures.ts`), so the 3D copy can be tried offline.
- **It no longer asks for notifications**, and sends four instead of seven, only if they are already allowed. The sample crash report is gone: it looked as if the app had crashed.
- **What it made is known by what was written down** (`demo_made`): each thing with a print of how it was left. Anything changed since is the reader's and stays. A demo from before 1.2 is still taken off by its contents (`domain/oldDemo.ts`).

## The 3D book, finished (1.2, user-approved pictures 2026-12-25)

- **The page block is solid.** It was only a ring of edges, and a worn cover bends away from it, so you could see through the book from the side.
- **One flight.** The 3D book itself lifts off Shelf and lands turned. It is prepared while the book rests in the middle of Shelf; if it isn't ready, the flat cover flies as before.
- **A faint light of the cover's colour** comes out from behind a book you own on Reading now. A solid background of that colour was tried first and was too heavy (user's decision).
- **Thoughts are not picked as pages** (user's decision): only quotes and words.
- **Drawings are strokes, not pictures**, in the page's own points, at most 600 strokes and 8,000 points a page. The eraser takes whole strokes.
- **A friend's quote or word taken out of the book** is only marked so. It stays in what came back with the loan, and its tick puts it back.
- **Sticky notes stick out too** (user's decision, later the same day). The pictures had left notes out.
- **Things stick out only while the 3D book's cover is on** (user's rule): only on a book you own, and only with its own copy's cover. Showing them on Shelf with any cover on was agreed, built and taken back the same day.
- **An owned book with a cover always has its 3D book.** A copy could be left without a front when the book was dressed from a cover the phone already held, from a first opened cover, or when the demo was removed. All three now give it one, and books left without one get it at the next launch.

## What goes with a lent book (1.2, user-approved pictures 2026-12-25)

- **The rule** (user's decision): the person who has a lent book can add to it and change nothing. The owner has full control over what happens in the book.
- **More than the cover is sent now.** Until 1.2 only the lent copy's front went. The spine, back and condition go too, and the pages, quotes and words the owner ticks. A page kept as a photo can be one of them, so "the photo is never sent" no longer holds for a page the reader ticks. Where the book came from never goes.
- **The app has its own receipt.** The SDK confirms a file before our code has saved it, and a phone drops some when many arrive at once. So each file is written down first (`loan_files`), goes one at a time, and is done only when the other phone lists it. The list travels in the loan signals as `have`; no new kind of signal was added, because 1.1 would show one as a message.
- **A phone that never sends `have` is on 1.1** and gets the front cover alone, once, as before.
- **What is lent is a snapshot**, as it was when the offer was made. The borrower's phone deletes it when the loan ends; the pages they added stay theirs.
- **Pages coming back can arrive after the loan is closed**, for 30 days.
- **SDK 0.35.1 stayed** for lending. Since 2026-12-28 the app is on 0.36.0 (below).
- Checked with two simulated phones only. The two-phone check is still owed.

### Found in the simulator pass, 2026-12-25

- **Shelf stays under the book view while the book lifts off.** The stack's paper was painted behind the view too, so Shelf went at once and a blank page showed first. That was so for every book.
- **Write and Draw stand over the keyboard.** An iPhone keyboard has no key of its own to put it away, so Draw couldn't be reached while writing.
- **A quote kept with its own quotation marks** no longer gets a second pair.

### A lent book is a book of its own (user's decision, 2026-12-25)

- **Accepting never joins a book you have.** It used to take over your own copy when the ISBN, or the title and author, matched, and that copy kept its cover. Now the lent one is added beside it, marked `borrowed` for good.
- **It wears its owner's cover everywhere, and keeps it once it is back.** The cover replaces one looked up before it came. After that no lookup, edit or removal changes it, and nothing is sent to look for another. With no cover from the owner, a looked-up one stands in.
- **It is never matched with your own copy:** not when adding, importing, searching, restoring or lending, and Shelf never offers to merge the two. A circle's book, or an import, takes a lent book only when you have no copy of your own.
- **The same copy from the same friend again** goes on in the same book.
- Loans open before 1.2 keep the book they are joined to, so no reading history is split.

### The page you're on, and what can go with a book (user's decisions, 2026-12-25)

- **The borrower's page is still shared, with a switch that starts on.** Off, nothing more about how far they are is sent, and the lender's phone is told to forget the page it had. This travels as an extra field on `accept`, not as a new signal: 1.1 ignores it and keeps the last page it was told.
- **Pages, quotes and words are always listed when lending**, each saying so when the book has none. A list that hid its empty kinds left readers not knowing that anything could be sent.
- **Pages still on their way are said on both phones, also after the book is back.** Files go only while the two phones are near each other, and nothing said so once the owner had confirmed. Giving back now also says how many pages come with it, as an extra field that 1.1 ignores.

### The Borrowed shelf, and the lender's copy as the cover (user-approved pictures 2026-12-25)

- **Borrowed books get a shelf**, just above Lent. This replaces "Borrowed books get no shelf" (2026-12-02). It holds only books lent through Stoddle, from Accept until they are back, and each stays on its own shelf too.
- **A borrowed book has one cover, its lender's**, and while it is borrowed its 3D book is the lender's copy. It has no carousel, no covers to open, no Change cover and no Mark as owned. After it goes back it keeps the flat cover.
- **Closing a book flies to the shelf on screen**, now that a book can be on two.

### What came back (user-approved pictures 2026-12-25)

- **A friend's pages, quotes, words, rating, review and notes wait for the owner's yes.** They used to go straight into the book. The page opens after I have it back, with everything ticked. Closed early, it waits in the book's view.
- **What is unticked is deleted** from the owner's phone, after a question that names it. The friend keeps their own. A page that arrives later asks again.
- **Later readers get only what was said yes to.** Books returned before 1.2 stay as they are.
- **An export holds pages that still wait**, as pages of the book, so it never loses one.
- No new column: a waiting page is a `loan_files` row that isn't `done`, and waiting extras carry `ask`, which is never sent.

### Setup asks about the internet and nearby names (user's decisions 2026-12-25)

- **A new step, May Stoddle look books up online?**, before the access step, with Ask me each time chosen at first. Restored phones get it too. Current readers keep their choice and are not asked.
- **Show my name to people nearby is a switch on the access step, on at first.** This replaces "Visible nearby is off by default" (0.12.0) for new readers only: it is saved on Continue, and a phone with nothing saved stays off. Reset settings still turns it off.
- **Once setup ends, phones already in range get the hello** they couldn't have while there was no profile.

### Brighter picture colours (user-approved pictures 2026-12-25)

- **Profile pictures no longer use the cloth bindings' colours.** They have eight light ones (`pictureColours` in `src/ui/theme.ts`), from the brand's yellow and the stationery, with dark initials. Circles, covers, buttons and the accent keep theirs.
- **The saved and sent names stay** (`ochre` is Sunflower, `buckram` is Sky, and so on), so nobody chooses again and 1.1 understands them. A phone on 1.1 shows its old shade.

### Finish a page (user-approved pictures 2026-12-25)

- **A blank page, and a quote typed in the copy's Quotes, is a draft until its tick, Put in the book.** It is saved as it is typed, stays on the phone, and can't be ticked for lending or giving back. An export keeps it as a draft.
- A scanned page, a photo of a page and a quote kept from a scan or a session are finished as they are added. Pages and quotes from before 1.2 count as finished, and editing a finished one doesn't make it a draft again.
- **Quotes in the copy has a +**, to type one there. Putting it in the book also makes it a page.
- The page editor's button for stationery is a note, not a plus. A draft keeps its Delete button, which the pictures didn't show.

### The dial's default order (user's decision 2026-12-26)

- **Shelf, Messages, Circles, Events (once earned), Me.** It was Shelf, Circles, Messages, Events, Me. Only the default changed: an order chosen on Me → Dial stays, and Reset settings gives the new one.

### Reading goals (user-approved draft 2026-12-26)

- **Questions on a full page, not a sheet with four rows.** One goal to a page, its number dragged instead of typed, with a small line that changes with it.
- **New authors instead of pages a year** (user's decision). An import has no pages, so a pages goal would have started wrong for many readers.
- **The year on the dial.** From 25 December to 31 January the button takes turns with the year, 3 seconds of the year and 27 of the icon (user's request 2026-12-26; it was 27 each), by a swipe from its centre with no fade. A tap on the year opens the goals, so for those seconds it doesn't open the tabs; holding does. A screen reader's activate always opens the tabs, with the goals as an action of their own.
- **The year leaves the dial once the questions are finished,** skipped or not (user's request 2026-12-26). `reading.goals_finished` holds the year they were last finished for. A swipe to another tab ends the year's turn; only a tap opens the goals. Me, Shelf's View more and Settings still open them.
- **Never asked by itself** (user's decision after the phone test, 2026-12-27). It was asked in setup, on the first open of 1.2 and each January. Now it waits to be opened: from the year on the dial, Me, Shelf's View more or Settings → Reading.
- **Shrikhand, for the goals' figures only** (user's choice, OFL, bundled). Nothing else uses it. The figures don't grow with the text size, as they fill the page already; every one is also read out.
- **Only books and new authors are celebrated.** Days and minutes come round every week and day, so they just fill up.
- **A finished book with no date counts its author as from before,** so an import never fills the new authors goal by itself.
- `reading.goal` still holds the books goal, so a 1.1 phone keeps it. The other three are JSON in `reading.goals`, and `reading.goals_handled` holds the year last asked for. No migration.

### Menus in one style, and joined copies (user-approved pictures 2026-12-26)

- **Every pop-up menu looks like the book's Edit menu.** Questions, typing boxes and larger sheets are as they were.
- **Condition has five stages on a bar.** `mint` (New) and `worn` (A little worn) are new. The stored words `new`, `good` and `read` keep meaning Like new, Good and Well read, so no copy changed. A phone on an earlier test build shows a lent copy in one of the two new stages as not set.
- **Joining keeps both ISBNs.** A merge used to drop the second one. Now each joined copy's ISBN, page count and day are kept in `books.joined` (migration 042, JSON), in exports, and count when books are matched by ISBN. Copies merged before this can't be listed: nothing was kept of them.
- **Join in Choose another match** is only offered when it would tell your copy something new, and never for a friend's copy. Open Library's matches come without an ISBN, so the ISBN joined is the one in the pasted line; without one, only the page count is.
- **No small covers beside matches.** They would have been extra downloads.

### Richer Stoddle picks (user-approved pictures 2026-12-26)

- **Fewer books, each with a checked line.** Add Stoddle picks used to add up to 50 books from a catalog of 192. Now it adds 14 to 27, only from books out of copyright whose line is word for word in their Project Gutenberg text. There are 24 so far. The old catalog stays only to find the covers of picks added before.
- **Genres still choose, truthfully.** The menu names only genres that have a book among them. Fewer than 14 are filled up from other genres, and it says so.
- **A pick stays Stoddle's.** `books.stoddle` (migration 043) is kept for good; `books.pick` still means untouched. The spec had a touched pick become the reader's book. It still counts in stats and exports from then on, but it is never owned, lent or shared, and importing or scanning the same book adds the reader's own beside it. Its pages can't be scanned.
- **Nothing shows before its cover.** The Importing page waits for every pick's cover. One whose cover doesn't come stays off Shelf and is tried again. With Internet lookups on Never, none are offered in setup, and the menu says why.
- **Two places, for the beta.** On their own shelf comes first; Across your shelves is what picks did before.
- **The page is not the reader's.** Its line and what is stuck on it come from `domain/pickPage.ts` and are never saved, exported or counted. They are scattered at random, the same way for a title every time. No page can be added to a pick.
- **New picks by themselves with app updates** are for a later version.

### The new setup (user-approved plan and pictures 2026-12-26)

- **Fewer questions.** Theme, read style, languages, interests and Who sees what left setup. They stay in Settings and Edit profile. Taking setup again keeps what a profile has in them.
- **The last page waits for covers, not for a set time.** The plan had 5 to 12 seconds. The user chose the Importing page, until each cover Shelf shows without See all has been looked for. Picks further down aren't waited for: this replaces "waits for every pick's cover" above.
- **Books found in a file are shown as numbers only.** The picture had three covers, but none is downloaded before the Internet page.
- **Two quarter circles were tried** for the waiting covers and turned down: two straight rows, with smaller books.
- **One camera at a time.** The barcode camera is unmounted before the page that photographs a book opens, and the 3D book is off the screen by then. Both phones had crashed there before.
- **Visible nearby** starts on only for a phone being set up. Taken again, setup shows the reader's own choice.
- **The tips are as they were.** Their words wait for the separate work that explains the dial.
- **Paste a list looks books up as they are entered** (user's decision 2026-12-26). It used to send nothing before Find books. Now each title goes when the reader goes to the next line, after the same question, asked once a list. The first idea, a page of titles and then a page of authors, was turned down: ticking or crossing comes first and typing last.
- **A list left halfway is kept** until it is added, Stoddle closes, or Reset this phone.

### Fixes from the phone (user's requests 2026-12-26)

- **Search stops at 20 books.** Five still come at a time as the list nears its end, but past 20 only a tap on Show more goes on, 20 at a time, up to 100. Pages holding only books already listed count too, so one scroll can no longer ask for page after page.
- **Joining two copies of a book** keeps the cover of the edition with an ISBN when the other has none or is a Stoddle pick. The other cover is kept to switch to. A cover the reader photographed is never replaced.
- **Things that repeat by themselves have a limit.** A lending file the other phone never confirms goes five times, then waits until the two meet again ten minutes or more later; it went every two minutes for as long as they were near. Sync that keeps stopping starts again at once only the first time, then after 5, 15, 30 and 60 seconds; it used to start again at every check, ten seconds apart. Missing covers keep trying every ten minutes at most while the app is open, as decided on 2026-12-16.
- **Setup's Internet choices keep their own words.** The approved picture's differ, but what is built says more exactly what each choice sends.

### Edge swipes (user-approved design 2026-12-26)

- **Changing tabs is off on Android** (`TAB_SWIPE_ON` in `domain/edgeSwipe.ts`, user's decision). With gesture navigation Android may keep both edges for its own Back. It is switched on once a phone shows that a swipe from each edge reaches the app. Android's own Back is unchanged.
- **The full-size cover closes with the swipe too** (user's decision), and still has no arrow.
- **Where the edge does nothing:** the cover pull while its card opens, the importing page, the ending, and setup's pages while a restore is under way. Setup's native swipe used to work during a restore, though its arrow was off.
- **Each tab's page moves itself** (`TabEdges`). The tab navigator's own animation is fixed and draws nothing: swapping it between the dial's fade and the swipe's slide left pages invisible on a phone, which Jest can't show.
- **Animations on iPhone go straight to the screen** (`reanimated.staticFeatureFlags` in `package.json`, `IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS`). Reanimated holds its updates back while React puts a new page in place, which froze the dial's button for 85 to 170 ms in the middle of a swipe (measured in the simulator); with it, none. It covers every movement and fade in the app, and needs `pod install` and a new build. Android's twin is off until it is tried on a phone.
- **Jest runs without gesture-handler's root view check,** because pages are tested on their own, without `App`'s `GestureHandlerRootView`.

### Adding a book, and photos that are missing (user-approved design 2026-12-26)

- **Type it in opens Search,** not the form or Paste a list (user's choice). The form stays for a book Search can't bring.
- **Books are scanned one at a time,** and nothing is saved before the shelf is picked, so photos taken until then are only in memory.
- **Only scanned books are asked for photos,** because scanning is what marks a book as owned.
- **The front can be skipped** when a whole copy is photographed from a scan or the mark. In Your copy's Edit it still can't.
- **The mark is beside the 3D book too** (user's rule). It replaces the note that a missing photo wouldn't show there. Shelf's small covers never show it.
- **Hand-typed books pick a shelf too.** They always went to Reading now.

### Making a page in steps, and writing on notes (user-approved design 2026-12-26)

- **The Write and Draw switch is gone.** A page goes from writing to drawing to adding things to the whole page, and Back goes one step back before it leaves. A photo starts with adding.
- **Things to add are always shown in their packages** (user's rule), never as icons. The list under the page scrolls sideways, with two for now, and a tap opens the store as it was.
- **What is written on a note is saved inside the page's `stuck`,** so the database didn't change and older notes read as before. A version from before this leaves the writing out of a page it is sent.
- **A note holds 200 letters, 120 strokes and 1,500 points,** so many can be painted and sent with a page. A drawing on one is in the note's own points, two to each of the page's, which makes a pen finer there.
- **The closed book leaves the writing out:** nobody could read it, and Shelf stays quick.
- **Tabs and strips can't be written on.**
- **No privacy rule changed.** A note's writing is part of its page, which leaves the phone only when the reader ticks it.

### The friends bar (user-approved pictures 2026-12-26)

- **Lending is gone from Messages.** Offers and books coming back are on the friend's ring and page. The chat keeps its own lending card, and notifications open what they did.
- **A ring means an answer is wanted.** "You're friends now", a loan accepted or closed, a friendship to review and meetups get no ring and stay under Waiting for you.
- **Only a message opens the chat,** not the page (user's choice).
- **The ring's colours are their own,** the same in light and dark (user's request), so they are never read as somebody's picture colour or as the theme's accent.
- **A swipe answers at once,** as its button does, with no question and no undo.
- **On that page only the left edge goes back.** Elsewhere on iPhone a pushed page goes back with a swipe from anywhere, which would fight with accepting.
- **An offered book has no cover yet,** because the cover comes after accepting. Its row shows the Lend icon.
- **The demo has no circle invite.** Accepting one needs the other phone, and the demo's people have none.
- **No privacy rule changed.** The bar uses only what is on the phone.

### Setup's picture, and your own letters (user-approved pictures 2026-12-26)

- **Pick a look is three steps now** (user's request): text or emoji, which, then the colour. Emoji and colour, the sheet with everything at once, is gone from setup.
- **Letters go where the emoji goes,** as `letters:MO`, in the profile, the hello, circles, cards and exports. Nothing in the database changed. A version before 1.2 doesn't know them and shows initials (user's choice).
- **Letters are cleaned here and on arrival:** three at most, marks that belong to a letter not counted, and no spaces, emoji or characters nobody can see.
- **The keyboard opens on letters, not on emoji.** Neither phone lets an app open the emoji keyboard through React Native, so a line says to use the emoji key.
- **The plus in Picture and Edit profile takes letters too,** so they can be changed outside setup. The approved pictures show only setup.
- **What may leave the phone** now says "emoji or letters" in `CLAUDE.md`.

### Fixes from the phone (user's requests 2026-12-27)

- **Getting your shelf ready lies flat.** The covers no longer turn toward the screen's edges, which 1.2 had added. They pass at 40 points a second, not the 26 chosen earlier so titles could be read: the user asked for faster.
- **The rows only drift.** Dragging one back was built and taken out the same day (user's request): a tap on a book just scrolled. A touch now does nothing.
- **Two arrows on an open book on Shelf.** The first stays where it was tapped, and the one after the details stays too.

### Covers have no rarity (user's decision 2026-12-27)

- **All of it went:** the names, the odds, the stamp, and the colours, confetti and haptics that came with them, and the Debug screen's buttons to force one. The user found them vain. This replaces the rarities under "Cover unlocks" and "The cover pull" above.
- **What an old cover had is kept, and shown nowhere.** The `tier` column of `cover_unlocks` stays, new covers leave it empty, and exports and restores still carry an old value, so nothing is lost and there is no migration.
- **`better_odds` stays** on 1.0's tokens: it is how the move to Bloom knows what each was worth.
- **How a cover is shown was rethought too:** see the next section.

### One cover at a time, peeled off (user's decisions 2026-12-27)

- **The plus gives one cover, with no choice.** This replaces the sealed card, Find more covers, the row of posters and the reveal above. The user turned down a dust jacket, a parcel and a bookshop shelf, and chose to peel the old cover off the new one.
- **One cover is downloaded, not three.** A tap on the plus uses a cover already on the phone, else downloads the next locked edition's. "Find more covers downloads one cover for each of a book's next three locked editions" in `CLAUDE.md` changed with it. Covers downloaded three at a time before stay on the phone and open first, with nothing sent.
- **The Bloom is spent at the first pull,** not when the cover is off: the corner shows the new cover, so what is seen is paid for and kept.
- **An opened cover never goes on a 3D book.** 3D is only for copies the reader owns and photographed, which can be lent.
- **The 3D copy is never merged with the other covers.** It is always a 3D book, by itself, left of the cover the book wears, with the others further left. A copy whose cover was never kept among them shows too.
- **After a save that earned a cover,** the book's page opens with the plus in view, as before, but no longer turned to a card.

### Making a page is one walk (user's decisions 2026-12-27)

- **Every new page goes through the same steps,** also a photo and a scanned text, which were added straight away before. All three are drafts until the last step.
- **"Which page is it?" is gone.** Where a page goes is asked last, and can be the front or the back, for a page with no number. "On a page" is that exact page, not the one after it.
- **The front is kept as page 0 and the back as page 1,000,000.** Everything that sorts by page is then right, and the database, lending and exports need nothing new. No released version has pages of your own.
- **Stationery fills the screen as a step,** in place of the packages in a list under the page (`PackageShelf.tsx`, removed).
- **The pencil on the Write and Add steps is gone:** Draw is always a step, and Back goes to it.
- **Scan the text, from inside the copy, no longer asks text or photo:** Photo of a page is beside it in the menu. **Add to your copy** in the scanner elsewhere still asks, and still needs a number.
- **A quote or word kept from a draft has no page,** since its place is only a guess, unless the page was scanned with its number.

### Genres in Book details (user's decisions 2026-12-27)

- **Every genre that fits, three at most,** in Stoddle's own names, then up to four subjects on labels. The line of eight subjects as Open Library words them is gone. A book nothing fits shows no genre.
- **Worked out on the phone** (`domain/bookGenres.ts`), with no new lookup. The same details lookup now keeps 40 subjects, not 8: the first few are often shelf words. A book looked up before has its 8 until **Look up details again**.
- **A Stoddle pick's genres come from the user's own list,** by its work ID, before its subjects.
- **Checked against that list:** of its 186 books with subjects, the rules alone find the listed genre for 154, and 12 get none. The others mostly get another true one, such as Biography for a memoir.
- **A story or poems first published before 1930 is a Classic,** and a classic isn't also Historical: its past was the present when it was written.

## Both phones agree on a loan (1.2, phone test of 27 December)

- **A yes is answered.** The lender's phone says back that the loan is on, or that the offer was taken back before the yes arrived. A yes nobody answers goes again every 30 seconds while the two are near, five times at most, and when they next meet. No new kind of signal: a phone on 1.1 drops the repeats.
- **An offer taken back after the friend's yes ends their loan too.** The two used to ignore each other: one phone kept a loan the other had ended, and waited for photos that could never come.
- **The same copy lent again goes on as the same book,** also when the borrower's phone never heard that the last loan was over; that loan ends. The same copy means the same friend and the same ISBN, so two copies of one edition lent by one friend at once count as one. A double from an earlier build is tidied at launch, and only a book with nothing logged in it is removed.
- **A photo the SDK refuses goes again by itself,** and one cut off by sync restarting sets out again as soon as the two are linked. The SDK keeps no part of a file through a restart.
- **Measured over Bluetooth, Android to iPhone:** a 96 KB cover took 1 minute 47 seconds.

## Names nearby arrive (1.2, phone test of 27 December)

- **A hello counts once it has arrived.** It counted as said when the SDK took it, and wasn't said again for ten minutes. Now, until the SDK reports it delivered, it goes again every 30 seconds while that phone is near, five times at most.
- **It goes at normal priority,** no longer behind everything else (changes 2026-12-05): a name is what someone looking at who is near waits for. What it holds, and who gets it, are unchanged.
- Why the hellos were lost in the phone test isn't known: the iPhone had taken none from the Android phone in its first minutes near. To be checked again on two phones that aren't friends.

## A gift of 100 Bloom (1.2, user's decision 2026-12-27)

- **Every phone gets it, new or updated, once,** at the first launch of 1.2, outside the day's limit. A new phone's first note says 150: the welcome and the gift together.
- It is a row in the ledger, `gift:1.2`. An export holds the row, so a restore never pays it twice. Reset this phone empties the ledger, so a phone set up again gets it again.

## A lent copy is on Lent alone (1.2, user's decision 2026-12-27)

- **It leaves its own shelf when the friend accepts,** and is back there once it is home. Nothing about the book is changed, so its shelf, progress, dates and rating are as they were. It is off Shelf's piles, See all, and Me's shelves and Reading now. Your own lists still hold it.
- **Said twice:** "It moves to Lent until it is back" on the Lend screen, and in the notification when the friend has it.
- While it is out, its menu has no Start reading and no Move to.

## Holding a cover opens its menu everywhere (1.2, user's decision 2026-12-27)

- **Any cover of a book on your shelf,** flat or in 3D, held for a third of a second, opens the same Edit menu Shelf's covers do (`features/holdBook.ts`, `BookMenuHost`). A screen reader has it as the action "Actions".
- A circle's book has it only when you read it from your own shelf. Pages where you are choosing a book, or changing its cover, don't.
- **Edit book from Log reading** puts that page on the dial first, with what was typed.

## The redesigns from the phone test (1.2, user-approved pictures 2026-12-27)

- **Setup asks again** for the theme, how and how much the reader reads, languages, interests, and which answers others see, which 1.2 had left out. A restored profile is asked only for the theme and what others see. The round steps stay at six: `stepOf` says whose a page shares.
- **My code and Scan are one page** (`features/codes`), opened from Me on your code and from Messages on the camera. The camera runs only on its own side. The address is no longer shown, only copied. A circle's code sits on the circle's colour, or its painting.
- **A name on a code's card is set in Philosopher** when that face has all its letters (`inCeremony`); any other name takes Montserrat whole. Everywhere else names stay out of Philosopher.
- **Add a friend is two pages in the menus' look:** who, then what they will see and for how long. The wait offers **Take it back**, which their phone hears as a no; closing the wait any other way leaves the request. A no is said instead of waited for. A request opens to the asker's card from Friends and from the friends bar; it doesn't open by itself over what someone is doing.
- **A book's other covers rest small and whole at the screen's edges,** level with the book: the stack at the left, with the reader's 3D copy over it when another cover is on, and the plus at the right. A sideways swipe still brings a cover in, growing into the middle.
- **Edit book holds everything about a book,** and Edit your copy is gone: Edit on Your copy opens Edit book at that part. The pop-up keeps Log reading, Mark as finished or Start reading, Move to, Share with a circle and Edit book. Only what is typed, a new photo and a binding wait for Save; the rest is kept at once. A field nobody has touched follows what is saved, so details that arrive while the page is open aren't overwritten.
- **Lending says how much goes and how long it takes** (`domain/loanTransfer`): on the Lend form, in the offer, and on a waiting screen on both phones. The time starts from what was measured on two phones (900 bytes a second over Bluetooth) and follows this transfer once 10 KB have gone. Offer and Accept are the two confirmations.
- **The phones tell each other how far it is.** The SDK reports a file's progress only to its sender. Loan signals now carry `coming` (how many files, their bytes, and that the sender knows all of it arrived), and a new signal, `moving`, says how many bytes have gone, at each fifth of a file. `moving` goes only to a phone that has shown it knows files: 1.1 would take it for a message. The end shows on each phone only once it knows the other has everything.
- **The waiting screen can be left.** The files go on, and a small ring over any page shows it while the two are near. The same screens serve pages going back. **Sent with the book** is gone: the waiting screen lists each part.
- **A circle catching up shows a ring without an amount** (`stores/catchingUp`): the SDK says that a doc changed, never how much is left. It shows after three changes in five seconds and goes after three quiet ones, so one change alone shows nothing.

## SDK 0.35.1 to 0.36.0 (2026-12-28)

Read against the 0.36.0 type definitions, release notes and upgrade guide.

- **Nothing in the app's code had to change.** The raw key storage change is for apps with their own store; the app uses the SDK's.
- **Not used:** real-time links, linked devices and moving an identity. The spec rules out multi-device accounts and identity backup.
- **`destroy()` is now the last write,** so Reset this phone wipes storage that nothing writes to afterwards.
- The patch that makes a tap on Android's notification open the app is still needed.
- Internet and Nostr stay off and `enableTelemetry` is still never called.
- Not yet checked on phones, including one on 0.36.0 beside one on an older version, and the address staying the same after updating.

## No connections to devices that aren't mesh phones (user's request 2026-12-28)

- **What happened:** watches and other devices kept connecting to phones running Stoddle. With the screen on, the SDK connects to strong unknown Bluetooth devices, up to four a minute, to see whether they are mesh phones, and a device may answer with a pairing request. This was read in its Android and iPhone sources (`shouldAllowUnknownBootstrap`), not yet seen in a phone's log. It has no setting, in 0.36.0 either.
- **The patch** sets that limit to none (`patches/`, `__tests__/mesh/strangerDevices.test.ts`). Phones that announce the mesh service, or that this one knows already, are found as before.
- **What it may cost:** an iPhone hides its announcement while the app is in the background, so an Android phone may not find it then. The iPhone's own background scan names the service and should still find the Android phone. A phone check.
- **What it can't stop:** a device that chooses to connect to the phone while it announces itself.

## Sync starts only when the reader taps Start sync (user's decision 2026-12-28)

- **Off at every launch,** and never saved. It stays on until Stop sync or until the app is closed, also with another app in front or the phone locked. It used to start at launch, in setup, once access was allowed, at a meetup, and when Android woke the app; none of these start it now. Android's wake after a kill is gone.
- **The mesh still opens at launch, with its radios off.** Without it there is no address (My code), circles can't be changed, and a message can't wait. `meshStatus` is that mesh; `sync` in `stores/identity.ts` is the radios.
- **How:** the SDK's `start()` always turns its radios on, and leaving Bluetooth out of its config is no way round it: the core refuses a config with no transport, and one added later is dropped without an error. So the config names them and `patches/` holds them back until `enableTransport`. The same patch ties Android's "Listening nearby" notification to Bluetooth being on.
- **What needs a phone nearby asks first:** "Start sync?", then goes on. Not now stops an invite, a scan or a check-in; a message, a loan and accepting someone wait on the phone and go once sync is on, and the question comes once per visit.
- **Stop in Android's notification is Stop sync.** The SDK closes the whole mesh for it, so the app opens it again silently.
- **Listen for messages in the background** stays: switched off, sync pauses on leaving and goes on again on coming back, if it was on.
- **Setup no longer brings up the phone's Bluetooth question.** The first Start sync does.
- **Both phones need it on.** A phone with sync off is silent, so the other can't tell it is there. Where nobody shows (Add a friend, New message, a loan on its way, Settings, and the question itself), the words say the other person has to start sync too.
- **Sync that is off is plain to see** (user, 2026-12-28): on every nearby screen the two ribbons behind the dial are red, also while scrolling, and the capsule over the dial says "Sync is off. Tap to start". Settings → Permissions & sync has Start sync and Stop sync too.

## What SDK 0.36 makes better, out of sight (1.2, plan approved 2026-12-28)

- **Hellos run out after an hour** (`expiresAtMs`), the age at which the other phone ignores them anyway, so old ones no longer wait to be sent. The time goes with the message, unencrypted.
- **How far a lent book is goes once** (`ephemeral`): each word replaces the last, so one that can't go now is dropped instead of waiting behind the files. The word sent when the other phone lists what it has still goes the ordinary way, as it must arrive.
- **Taking back an offer** also drops the copies still waiting on this phone (`cancelOutgoingMessage`; their ids are in `kv`, `loan_offer_<id>`). "Withdraw" is still sent, since a copy may have left already.

## Visible nearby off hides the phone (1.2, plan and pictures approved 2026-12-28)

- **What it does:** off, the phone stops announcing itself (`setBleVisibility`, SDK 0.36). Until now it only held back the hello. It counts as hidden until the saved choice is read, and that is set before the radio starts. A choice made with sync off waits for Start sync, as on iPhone showing the phone can start the announcement.
- **What it doesn't do:** a hidden phone still looks for others, and the Stoddle phones it connects to learn its address. The words under the switch say so.
- **Two hidden phones never find each other,** friends or not. So the first Start sync asks once, if it is off and the reader hasn't chosen since this came: phones set up before 1.2 have it off. A choice in setup or Settings counts, a tap outside the question means Stay hidden, and Reset settings lets it ask again. Nothing that tries again by itself asks.
- **One picture** (`NearbyPicture`): rings reach out from you while you can be found, a dashed ring closes round you while hidden. The switch (`FindMeRow`) is the same in setup, Privacy, My code, Add a friend and New message. Privacy opens with it, over Internet lookups.
- **The note that sync waits** comes once, only to a phone set up before this version, never in the launch of the new setup's invitation, and not to someone who has started sync already (`SyncAskHost`, `stores/syncAsk.ts`).

## Take back a message (1.2, user-approved pictures 2026-12-28)

- **Only between two people,** beside a message of yours that is waiting, or that was given to the mesh while they are out of reach. A circle's message goes to each member apart, so some may have it already: left out.
- **It asks first,** showing the message. If this phone still holds it, it goes from the chat and is never sent; if not, it stays, and the sheet says it is too late.
- **It is no promise.** The SDK drops its own copies, but one being sent, or that arrived without an answer, can't be recalled. The words say so.

## Notifications answer to a swipe (user's request 2026-12-28)

- A row with Accept and Decline (a friend request, a circle's invitation, someone asking to join) can be swiped: right accepts, left declines, as on a friend's page (`AnswerSwipe`). The buttons stay, so nothing needs the gesture. A book offered still opens the friend's chat, where its size and pages show before a yes.

## Rings on the dial, and the button flows into the open tab (user's requests 2026-12-28)

- **What waits shows in colour on the dial**, its gems and their own gems, with one rule for every notice (`kindOf`, `domain/friendsBar`). Meetups and Bloom have two new colours. The number moved from the gem's edge, where it covered the next one, to inside it.
- **The bookmark is gone.** Nothing took its place in the end (below).
- **Notifications are one size**, with a tick and a cross in place of Accept and Decline.
- Add friend lists friend requests, and Join a circle its invitations, since their gems count them.
- The demo has a meetup somebody else plans, for the meetup colour. It has no Bloom to show: the demo never earns any.

## The dial after the user tried it on a simulator (user's requests 2026-12-28)

- **The dial works as before, with the strips added.** It flowing into a gem like liquid, and what was tried on top of that (a neck that parts, a button that shrinks and changes its icon, a colour closing in on the lit tab), were built, tried on the simulator and taken out: "do it like before, only add the notifications around". They are in the history of `feat/dial-rings`, up to 392e27f. The bookmark stays gone.
- **Every button keeps its size**, 52 pt for gems and 64 for the dial, with or without something waiting: the ring lies along the inside of its edge. A friend's ring touches the picture.
- **The label for the mist stands above the gems** and goes up with the tabs. It is over the scrim, so it can be tapped while the dial is open.
- The Circles page ends higher, so its small buttons don't cover "Built with Offline Protocol".

## The dial as it was before the rings (user's request 2026-12-28)

- **The rings, and the numbers inside the buttons, are taken out.** The bookmark, the corner badges and the `gilt` dot are back as they were, so the two sections above no longer describe the dial. The rings are in the history of `feat/dial-rings`, up to 32a5a7f.
- **The colours stay in Messages and on the Notifications page**, whose small rows, tick and cross, and swipes stay too.
- Add friend and Join a circle still list what waits for you, but their buttons on the dial no longer count it.
- The label for the mist still stands above the small buttons.

## Bloom for photographing a whole book (user's decisions 2026-12-29)

- **20 Bloom once a book,** when its front, spine and back are all photographed, outside the day's limit of 40. Taking one again pays nothing. Only books you own: a borrowed book or a Stoddle pick never pays, and a front the app guessed doesn't count.
- **Books photographed before are paid too,** quietly, at the next launch. So is a book marked as owned after its photos.
- It is a row in the ledger, `photos:<book>`. Merging two copies settles it at 0, and a restore brings the row along, so neither pays twice.
- **The demo never pays,** and one already on a phone is left out by its record.
- Ways to earn shows the four that pay most, so this one takes the place of reaching 25%, 50% and 75%, which is under View more.

## Finding little-known books (user's decisions 2026-12-30)

- **Several searches, one after another** (`searchTries` in `domain/bookLookup.ts`): the title and author as given; the title without its subtitle, brackets or an article put last; the title alone; then all the words together, which finds what the title search misses. It stops at the first that finds the book: four at most with the reader waiting, two in the background. A book nobody knows used to take five searches in the background and now takes three.
- **What is sent is the same kind of thing:** the title and author. A title and author now also go when Open Library doesn't know the book's ISBN, for its details as well as its cover.
- **Devanagari goes in Latin letters too** (`domain/romanise.ts`), spelled as library catalogues do, which is how most of Open Library's Hindi and Marathi books are filed. Search asks for both spellings in one request. Other Indian scripts are not done yet.
- **An Indian book is shown in its own script** (`domain/nativeScript.ts`), its title and, where it can be, its author. Open Library mostly has the exact library spelling, which is turned back letter by letter. It needs the book's language, at least one accent, and no letter the spelling never has; anything else is left as it came. The reader's own Devanagari spelling is kept when it is the same words.
  - Checked on 51 titles and names from Library of Congress records that hold both spellings: Marathi 3 of 3, Hindi 2 of 2, Kannada 15 of 15, Tamil 25 of 27, Telugu 2 of 2, Gujarati 2 of 2. Bengali, Malayalam, Punjabi and Odia couldn't be checked, so they stay in Latin letters.
  - A scan or an import asks Open Library for the language by the same ISBN, one request more, only for a title that looks like such a spelling. Search asks for it in the request it makes anyway. The phone's language is still never sent.
  - Books already in the library aren't changed.
- **A hit must have the book's title** before its details or work ID are taken. Open Library answered *The Book of Disquiet* with an unrelated old pamphlet. With an ISBN it doesn't know, the author must agree too. The cover of last resort is as it was (2026-12-16): any book of that title search.
- **Titles in every script are compared.** Only a-z and 0-9 were, so any two Hindi titles counted as the same book, also among favourites.
- **A translated book goes by the edition that answered**, with that edition's cover and pages. Its work ID is still the work's.
- **A book is also known by its publisher**, for journals and guidebooks whose readers give the publisher as the author.
- **ISBN-10 is not asked for as well.** Open Library finds the same books by either (15 of 15 tried).
- **Measured** with `scripts/live/bookSources.live.ts`, run by hand: 26 of its 26 titles are found, up from 18. By ISBN nothing changed, 25 of 74: Open Library doesn't have the rest.

## Books with no author (user's request 2026-12-30)

- **An author is no longer required**, on Shelf, in Edit book, in setup or for a circle's book. Phones on older versions read a circle's book or a loan with an empty author as before.
- **Who published it stands on the author's line** when a book has no author, as library catalogues do. By ISBN that is the edition's publisher. From a search it is filled in only when the book has a single publisher, as the list covers every edition: *Beowulf* isn't "by Penguin".
- **One thing to know:** the New authors goal counts a publisher on that line as an author. A book with the line empty isn't counted.

## Scanning the front cover (user's design, approved 2026-12-30)

- **A barcode Open Library doesn't know** offers **Scan the front cover** or **Type it in**. Try again is gone there, as asking twice doesn't help; it stays, first, when the phone is offline or Open Library doesn't answer.
- **The cover is photographed as any cover is** (`photographCover`), then its words are read on the phone (`features/scan/coverText.ts`) with the page reader. Nothing is sent.
- **The title is the biggest words**, with the lines set like them next to it; the author is the biggest name left (`domain/coverTitle.ts`). Edition notes, quotes and publishers are left out, words read badly count for less, and capitals are written as ordinary letters.
- **It is a guess the reader checks.** Tried on 21 covers from Open Library with Apple's reader, small pictures and not photos: about half came out right, title and author. The rest had the author bigger than the title, or fancy lettering. A tap on the right words, for the field chosen, puts them right.
- **The photo is the book's cover, and the front of the reader's copy**, so the book's page starts with one photo taken.
- It takes the place of reading the title page, which was planned.
- It is also in setup's first book and in Lend, which use the same scanner. With lookups on Never, a scan still goes straight to the form.

## Richer book details (pictures approved 2026-12-30)

- **The reader's own edition** (`domain/editionFacts.ts`): publisher, year, language, format, printed size and translator, from Open Library's record of the book's ISBN. One request more, with the details. Before, a book showed any one of the work's publishers and the year it first came out; that stays for a book with no ISBN, and as First published.
- **The original title** of a translation is the edition's `translation_of`, else the work's own title, which Open Library gives in the first language. **The series** comes with the search already made, else from the edition, there only when it has a number: without one it is mostly a publisher's line, such as Penguin Classics.
- **A tile shows only for what is known.** Nothing here is sent with a loan or to a circle. It goes in the reader's own export.
- **Books looked up before** are asked about once more when opened, only under Always allow, so Ask each time doesn't ask again for every book.
- **The 3D book has the printed book's shape** when its width and height are known. Its thickness is the photographed spine's, else the printed one, else the page count's. Its points keep the usual width and are narrowed as they are drawn, so the open book's pages, with their notes and drawings, stay the usual shape: the book widens a little as it opens. Shelf keeps its one shape for now (`docs/IDEAS.md`, 1.3).
- **A sharper front** (`stores/sharpFronts.ts`): Open Library's large picture of the cover the 3D book wears, kept beside the one it wears. It is used only when a small copy of both looks the same, as an ISBN's picture can be another cover. Shelf, circles and loans keep the medium one, so nothing sent gets larger.

## Other libraries (user's decision and approved pictures, 2026-12-30)

- **Who is asked:** Inventaire, the German National Library (DNB) for ISBNs starting 978-3, and the National Library of France (BnF) for 978-2 and 979-10. By title, Inventaire and then the other two; in the background only Inventaire. Search asks all three at once.
- **When:** only once Open Library has answered that it doesn't know the book or has no cover, or on a tap on **Look in other libraries**. Never because it was slow, busy or down: it may well know the book.
- **What they get:** an ISBN, or a title and author, or the words typed in Search, with the same app name and contact Open Library gets. Cookies are left out, and an answer from any other address is dropped.
- **One setting covers all four.** Nothing goes to the three before the reader was told: in setup, in a question they say yes to, or, for those who had chosen Always allow, by a note shown once. Until then only Open Library is asked, in the background too (`stores/otherLibraries.ts`).
- **Covers from Inventaire** are fetched and kept when Open Library has none (user's decision). No page of theirs that was read says whether their cover pictures may be reused: worth asking them. They call every picture WebP whatever it is, so its bytes decide, and a WebP is made a JPEG on the phone, which circles and loans take.
- **Licences:** Inventaire's and DNB's data is CC0. BnF's is under the Licence Ouverte, which asks for the source and the day it was read: Book details shows both, for all three.
- **Pace:** a request a second to each. One that says it is busy or refuses is left alone for ten minutes.
- **An ISBN found in Search isn't kept on the book**, as with one typed there: on a book it stands for a scan. What the library said about the edition is.
- **"Open Library doesn't know this book"** is now "Stoddle couldn't find this book", as more than one library is asked.
- **Measured** with `scripts/live/bookSources.live.ts`: German ISBNs 10 of 10, up from 3; French 9 of 10, up from 8. The Indian ones are unchanged, 14 of 54.

## A back cover that looks real (pictures approved 2026-12-30)

- **A back nobody photographed is drawn** (`drawnBack` in `ui/bookSkin.ts`): the genre, the description cut at the end of a sentence, the publisher, and a white label with the ISBN and its real barcode (`domain/ean13.ts`). What isn't known is left out, and nothing is made up: no price, no praise.
- **The reader's own photo always takes its place.** The drawn one never counts as photographed, so the ask for a photo and its Bloom stay. A Stoddle pick keeps its own back.
- **The barcode can be scanned.** Each bar is two whole pixels wide. Drawn with Skia on a Mac, Apple's reader read it flat and at an angle; it hasn't been scanned off a phone yet.
- **The drawn spine** sets a long title smaller before cutting it, and finds a font for a title in any script. It had only the serif's own letters, so a Hindi title would have shown as boxes.

## Photos of a copy, in a circle (user's decision and approved pictures, 2026-12-30)

- **Every copy is different** (user), so photos of a copy's front, spine and back go only with a loan, as before, or to a circle when its admin adds the book. The plan's sharing between friends by ISBN was dropped.
- **The admin is asked each time** they add a book whose spine or back they photographed, in a new circle too. Leaving the question adds nothing. **Only the front cover** adds the book as before.
- **Members get them by themselves** (`stores/circlePhotos.ts`; user's decision, later the same day: it was a tap on Get the photos at first). The admin is still asked before anything is shared.
- **How:** the admin's member document lists the photos by their SDK attachment hash, beside the covers' own list, and a member's phone fetches the bytes with `fetchAttachmentFrom`. Only an admin's list is believed. The SDK caps one at 1 MiB; a larger photo is left out.
- **They come from the admin's phone alone.** Members who have them don't pass them on. A photo asked for while that phone is away comes when it is near.
- **They stay apart from the member's own copy,** in `circle_photos`, and earn no Bloom. Where the copy came from and its condition are never sent.
- **Stop sharing** takes them back for whoever hasn't got them yet. Editing the book's ISBN, title or author drops them too.
- A phone on an older version ignores the list. Not run on phones yet: Bluetooth needs two.

## How big a circle's documents get (step 12a, measured 2026-12-30)

- **The limit:** in a circle, SDK 0.36.0 sends a whole document only up to 32 KiB (`MAX_SYNC_BLOB_BYTES`). Past that, someone who joins later never gets it (`data_doc_unsyncable`, `group_space_has_no_media_path`). The spec knew only the 1 MiB cap.
- **How it was measured:** the SDK's own engine on a Mac (its Python package, 0.36.0), with the writes Stoddle makes and made-up data. All of a document was written by one phone, so a real `rsvp`, written by many, may be somewhat larger. Not measured on phones yet.

| Document | Case | Compacted size |
| --- | --- | --- |
| `p.<address>` | 3 books, daily, 2 months | 5.7 KiB |
| | 3 books, daily, 1 year | 11.5 KiB |
| | the same year, 30 shared quotes of 280 characters | 19.4 KiB |
| | the same year, 100 shared quotes | 34.5 KiB, over |
| | 30 quotes of 2,000 characters, alone | 40.0 KiB, over |
| `rsvp` | 8 members, weekly for a year, with check-in | 8.2 KiB |
| | 50 members, weekly for a year, with check-in | 50.7 KiB, over |
| `events` | 52 meetups | 5.0 KiB |
| `room` | 30 books | 3.1 KiB |

- **When it is reached:** a daily reader's document at about 85 shared quotes. `rsvp`, with weekly meetups and check-in, after about 32 weeks with 50 members, 76 with 20, 120 with 12, and not within three years with 8.
- **Deleting makes a document smaller:** 100 quotes took 23.8 KiB, and 5.7 KiB once 90 were deleted. So moving old entries out works. Rewriting the sessions after nine weeks doesn't pile up either.
- **The Debug screen** (development builds) lists the open circle's documents with their sizes, over `docSize`.

## Shared quotes and thoughts in more than one document (step 12b, user's decision 2026-12-30)

- **What:** once a member's document nears 24 KiB, new quotes and thoughts go in `s.<address>.1`, then `.2`, each kept under 24 KiB. In one already too full, the oldest move out until it is under 24 KiB again, aiming for 20. Rules in `domain/sharedDocs.ts`, reading and writing in `stores/sharedItems.ts`.
- **When:** as something is shared, after a session is logged in the circle, and once a launch when a circle opens.
- **Nothing is lost on the way:** an item is saved in its new place before it leaves the old one, and in both it counts once. `save` in `MeshService.ts` waits for the SDK's flush, which `flush` doesn't.
- **Older versions** ignore the new documents. They keep what they had received, and miss only what goes there until they update.
- **The limit itself can't be raised:** it is fixed inside the SDK's compiled engine, with no setting, and the receiving phone would have to agree.
- **Meetup replies stay in one document** (user, 2026-12-30). A big circle reaches the limit there after months: 32 weeks with 50 members, 76 with 20. It needs a design of its own.
- **The fake mesh** no longer sends a whole document over 32 KiB to a phone that has none of it.
- **Measured** with the SDK's engine: a year of daily reading and 150 quotes, 46.7 KiB, became 22.6, 22.7 and 7.5 KiB.
- Not run on phones yet.

## Members suggest a book (F18, pictures approved 2026-12-30)

- **From the 1.1 plan, unchanged:** a suggestion is in the suggester's own document, under the id its book will have. Adding writes the book under that id; declining writes the id in the circle's document. No migration.
- **The suggester's own copy goes with it** (user's decision): "when a 3D book is shared which you own, it shares the front, back and spine covers with it", so its cover isn't looked up. The form says which photos go. This widens "only an admin's photos": a member's list is believed for a book they suggested, and `suggestedBy` keeps it so once it is added.
- **Front, spine and back come by themselves** (user's decision, the same day), and so do an admin's. A phone asks the suggester's when they are near, and doesn't keep asking while they are away. Photos of a suggestion that was taken back leave the other phones.
- **The hold on the cover travels with the suggestion,** so a phone that gets it doesn't look the cover up first.
- **Cover lookups for suggested books** (user's yes): by the same calls and the same Internet setting as a circle's own books, when the suggester's phone has no cover.
- **Never sent:** a friend's copy lent to the reader, a Stoddle pick, where a copy came from, and its condition.
- **Three waiting per member** keeps their document small (step 12). Once added, the suggestion leaves it.
- **Older versions** show no suggestions, and get the book once it is added.
- **In the demo** Wren suggests a book. Wren is in no circle, so made-up people's documents are read for suggestions too.
- Not run on phones yet.

## Every book at its own size (mock-up approved 2026-12-31)

- **What changed:** every cover was drawn in one shape and its picture cut to fit. Now it has the book's own (`domain/bookBox.ts`, `ui/coverBox.ts`). How it looks is in `docs/DESIGN.md`.
- **Where the size comes from:** the library's record of the edition, which the phone had already (`EditionFacts.size`). Readers can't type one in (user's decision). Open Library had one for 11 of 68 books looked at, so most books have a paperback's height and their picture's shape.
- **The picture's shape** is read from its first bytes (`domain/pictureShape.ts`), without opening it.
- **When a catalogue and the picture disagree** by more than about a tenth, the picture is right. A catalogue's longest side is taken as the height, so a landscape book's two sides are swapped.
- **Sent to a circle** (user's decision): the size, in `room` `bookSizes`. Admins write it when they add a book from their shelf, and once for a book the circle had. It is a collection of its own, so an older version's edit can't drop it. Another ISBN takes it away.
- **Also with a suggestion and a loan** (in the approved plan). A size that can't be read is ignored, never the book or the loan.
- **No new internet call:** a book's size comes with its details, as before. An older book gets its own the next time its details are looked up.
- **The 3D book** had a limit on its shape, from pocket to nearly square. Drawn on a Mac with the app's own code, square and landscape books turn and open cleanly, so it is gone. All open to pages of the usual shape.
- **Peeling:** a new cover of another shape is kept inside the old one until that is off, then takes its own size.
- **Shelf's scroll** counts books instead of points, as the distances between them differ.
- **The demo** has a small, a large and a broad book on Want to read.
- Not run on phones yet.
