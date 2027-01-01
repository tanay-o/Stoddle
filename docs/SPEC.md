# Stoddle: build spec

Nov 9, 2026

This spec says how Stoddle is built: an open-source React Native app for iOS and Android where reading circles track a book together over the Offline Protocol mesh SDK. Version 1 is nearby only: phones sync over Bluetooth, Wi-Fi Direct and local Wi-Fi with no internet; internet sync comes in a later version.

## How to use this spec

Work one milestone at a time; each ends at a gate a human checks on real phones.

Ground rules:

1. **The SDK's types are the source of truth.** Before calling any SDK method, open `node_modules/@offline-protocol/mesh-sdk` type definitions and the [React Native guide](https://github.com/Offline-Protocol/offline-protocol-sdk/blob/main/docs/react-native-integration.md). If a name or signature here disagrees with the installed types, follow the types and note the difference in `docs/DEVIATIONS.md`.
2. **Only `src/mesh/` imports the SDK.** Every other module talks to the `MeshService` interface, so screens can run against an in-memory fake.
3. **Keep domain logic pure.** Stats, rollups, validation and ranking live in `src/domain/` as pure TypeScript functions with unit tests. No React, no SDK, no SQLite there.
4. **Keep `CLAUDE.md` current.** It summarises the commands, the folder rules and the rules in this list.
5. **Run checks before declaring a task done:** `npm run typecheck`, `npm run lint`, `npm test`. A task with failing checks is not done.
6. **Do not invent features.** Anything not in this spec goes in `docs/IDEAS.md`, not the code.
7. **Every source file carries the AGPL-3.0 SPDX header:** `// SPDX-License-Identifier: AGPL-3.0-or-later`.
8. **Physical devices are required** for anything Bluetooth. Simulators and emulators cannot run the mesh; use the fake `MeshService` there.

## Locked decisions and scope

These are settled; do not change them without asking.

The app calls a room a **circle** (user's request, 2026-11-17). Screens and code say circle; the SQLite `rooms` table, its `room_id` columns and the replicated `room` doc keep their names so existing phones keep their data. The rest of this spec still says room.

| Decision | Value |
| --- | --- |
| Platforms | iOS and Android from one React Native codebase, TypeScript strict mode |
| Transport and crypto | `@offline-protocol/mesh-sdk` only; no other backend, database server or analytics |
| Accounts | One per device; the account is the SDK's `off1…` address; no email, phone or password |
| Rooms | One room = one MLS group; creator is admin. Since 0.9 a room reads one or more books; only admins add them (user, 2026-11-17) |
| Reading input | Manual logging only (start page, end page, minutes, or a start/stop timer). No in-app reader, no book files. Since 0.9 every session belongs to a book in your own library, kept on the phone; a library book linked to a room's book also writes its sessions to that room |
| Rankings | Within a room only. No cross-room league |
| Licence | AGPL-3.0-or-later; repository private during development, public before any build goes to testers or a store |
| Room size | Max 50 members, enforced on invite |
| Internet relay | None in v1. Nearby only: BLE, Wi-Fi Direct (Android), LAN/AWDL on a shared Wi-Fi network. Internet and Nostr transports stay disabled. Members sync when their phones are near each other with the app open. Internet sync is planned for a later version. One exception since 0.9 (user, 2026-11-17): after a scanned ISBN, and only when the phone is online and the user agrees each time, the ISBN alone is sent to Open Library to fill in the book. Since 1.0.0 (user, 2026-11-19) the same allowed lookup also fetches the book's details and its editions list by its Open Library work id, and unlocking a cover fetches that one image by its cover id. Since 0.13.0 (user, 2026-11-27) a word kept from a book can be looked up in the phone's own dictionary, or searched on the web in Safari or the browser when the reader taps Search the web; the app itself sends nothing. Since 2026-12-05 (user) a book's cover is fetched by itself under Ask Each Time and Always Allow, with no question; Never still sends nothing; see `docs/DEVIATIONS.md` |

In scope: onboarding, reader profiles and timed friends (0.10.0), rooms and roles, QR invites, manual logging, personal and room stats, room leaderboard, chat with spoiler guard, events with RSVP and proximity check-in.

Out of scope for v1: internet sync and any relay server, cross-room rankings, in-app reading, multiple devices per account, identity backup, profile photos (none since 1.1) and sending attachments (the exceptions are what goes with a lent book, see Lending and "What goes with a lent book" in `docs/DEVIATIONS.md`, and since 2026-12-05 the covers of a circle's books, sent to its members as SDK data attachments, see "Covers everywhere" in `docs/DEVIATIONS.md`), push notifications (notifications are local, raised on the phone: F9), web or desktop clients.

## Architecture

Four layers, with the SDK reachable only through `mesh/`, so screens, stores and stats can be built and tested on a simulator against a fake.

```text
features/ (screens)
    |
stores/ (zustand)
    |
    +--> domain/  pure functions, no I/O
    +--> data/    SQLite
    +--> mesh/    MeshService, the only importer of the SDK

Imports point downward only.
```

Screens read from stores; stores call domain functions, the SQLite repository and `MeshService`. The fake and the real service implement the same interface and are swapped in `App.tsx`.

## Project setup

A bare React Native app, so the SDK's native module and permissions are fully under our control.

```bash
# Run from the repo root, after git init if the repo is new.
# The repo already holds docs, so generate in a temp folder beside it.
npx @react-native-community/cli@latest init Stoddle --directory ../Stoddle-tmp
# Move the generated files into the repo root without overwriting existing files
# (merge where both exist), then delete ../Stoddle-tmp.
# React Native must be 0.76.5 or later; check package.json
npm install @offline-protocol/mesh-sdk
npm install @react-navigation/native @react-navigation/bottom-tabs @react-navigation/native-stack react-native-screens react-native-safe-area-context
npm install zustand @op-engineering/op-sqlite react-native-permissions react-native-device-info
npm install react-native-svg react-native-qrcode-svg react-native-vision-camera ulid
npm install -D jest @testing-library/react-native typescript eslint prettier
cd ios && pod install && cd ..
```

If a package version conflicts with the installed React Native, pick the newest compatible version and record it in `docs/DEVIATIONS.md`.

**iOS (`ios/Stoddle/Info.plist`):**

- `NSBluetoothAlwaysUsageDescription`: "Stoddle uses Bluetooth to sync with your reading circle nearby, even without internet."
- `NSCameraUsageDescription`: "Scan a friend's code to invite them to a circle, or a circle's code to join it." Since 1.1 also: photos of book covers, and pages of your books.
- `NSPhotoLibraryUsageDescription`: "A photo you choose becomes a book's cover."
- `NSLocalNetworkUsageDescription` and `NSBonjourServices` with `_offlineprotocol._tcp`, for the LAN carrier. Confirm the exact entries in the SDK's [iOS integration guide](https://github.com/Offline-Protocol/offline-protocol-sdk/blob/main/docs/ios-integration.md).

**Android:**

- `minSdkVersion` 24 or higher, Kotlin 1.8+.
- Request at runtime, **before** the radios go on (`startSync()`, 2026-12-28): `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT` (Android 12+); `NEARBY_WIFI_DEVICES` (Android 13+); `ACCESS_FINE_LOCATION` (Android 12 and lower); `CAMERA`; `POST_NOTIFICATIONS` (Android 13+, for the keep-alive notification and F9's; iOS asks as F9 says).
- Confirm manifest details in the [Android integration guide](https://github.com/Offline-Protocol/offline-protocol-sdk/blob/main/docs/android-integration.md).

**Build config (`src/config.ts`, plain constants):**

```ts
export const APP_ID = 'com.dankat.stoddle';
export const INTERNET_ENABLED = false; // v1 is nearby only
// Relay URL and token arrive with internet support in a later version
export const MAX_ROOM_MEMBERS = 50;
```

Add `LICENSE` (AGPL-3.0 full text), `README.md` with build steps, and `npm` scripts: `typecheck`, `lint`, `test`, `android`, `ios`.

## Repo structure

Folders follow the layers in the architecture diagram; imports only point downward.

```text
Stoddle/
  CLAUDE.md                 working conventions
  LICENSE                   AGPL-3.0
  docs/SPEC.md              this document
  docs/DEVIATIONS.md        where code differs from spec, and why
  docs/IDEAS.md             parked feature ideas
  src/
    App.tsx                 providers + navigation root
    config.ts
    mesh/                   ONLY place that imports the SDK
      MeshService.ts        interface (types only)
      MeshError.ts          error class with the codes below
      OfflineMeshService.ts real implementation
      FakeMeshService.ts    in-memory, multi-device simulation for dev and tests
      permissions.ts        runtime permission requests, run before start()
      battery.ts            feeds setBatteryState
    domain/                 pure functions, no I/O
      types.ts              Room, Member, Session, Event, Rsvp, ChatEnvelope
      docs.ts               doc names, key builders, (de)serialisers
      stats.ts              speed, streak, weekly, projection, schedule
      ranking.ts            leaderboard sort and tie-break
      validate.ts           session and event validation
      week.ts               ISO week helpers
      events.ts             recurring event occurrence expansion
    data/
      db.ts                 SQLite open + migrations
      messages.ts           chat history repository
    stores/                 zustand stores, one per concern
      identity.ts rooms.ts room.ts chat.ts events.ts
    features/
      onboarding/ home/ room/ log/ chat/ events/ me/
    ui/                     shared components, theme tokens
  __tests__/                mirrors src/ for domain + stores
```

## SDK integration layer (MeshService)

`MeshService` is the app's only door to the SDK: one instance per app process, created once, with every listener registered before `start()`.

```ts
// src/mesh/MeshService.ts
export type Address = string; // off1...
export type RoomId = string;  // MLS group id, also the data space id

export interface MeshService {
  start(): Promise<Address>;              // resolves with localAddress()
  stop(): Promise<void>;
  address(): Address | null;

  // rooms
  createRoom(name: string): Promise<RoomId>;
  listRooms(): Promise<RoomId[]>;
  connectTo(peer: Address, myName: string, initialMessage: string): Promise<void>;   // sendConnectionRequest({ recipient, senderName, initialMessage })
  acceptConnection(peer: Address, myName: string): Promise<void>;   // acceptConnectionRequest({ recipient, accepterName })
  declineConnection(peer: Address): Promise<void>;                  // rejectConnectionRequest({ recipient })
  invite(room: RoomId, peer: Address): Promise<void>;
  remove(room: RoomId, peer: Address): Promise<void>;
  leave(room: RoomId): Promise<void>;
  setRole(room: RoomId, peer: Address, role: 'admin' | 'member'): Promise<void>;
  roles(room: RoomId): Promise<Record<Address, 'admin' | 'member'>>;
  renameRoom(room: RoomId, name: string): Promise<void>;

  // chat
  sendChat(room: RoomId, body: string, replyTo?: string): Promise<string[]>;

  // replicated documents (thin wrappers over DataStore)
  mapSet(room: RoomId, doc: string, coll: string, key: string, value: DataValue): Promise<void>;
  mapGet(room: RoomId, doc: string, coll: string, key: string): Promise<DataValue | null>;
  mapDelete(room: RoomId, doc: string, coll: string, key: string): Promise<void>;
  docJson(room: RoomId, doc: string): Promise<unknown>;
  listPush(room: RoomId, doc: string, coll: string, value: DataValue): Promise<void>;
  listDelete(room: RoomId, doc: string, coll: string, index: number, count: number): Promise<void>;
  listDocs(room: RoomId): Promise<string[]>;
  flush(room: RoomId, doc: string): void; // throttled, see below

  on<E extends MeshEvent['type']>(type: E, fn: (e: Extract<MeshEvent, { type: E }>) => void): () => void;
}
```

`MeshEvent` is the app's own union, mapped from SDK events: `identity_ready`, `chat_received` (from `group_message_received`), `chat_status` (from `message_sent`, `message_delivered`, `message_failed` and `group_message_partial_failure`), `doc_changed` (from `data_changed`), `member_added`, `member_removed`, `role_changed`, `room_created`, `neighbor_seen` (from `neighbor_discovered`), `neighbor_lost`, `connection_request` (from `connection_request_received`), `connection_accepted`, `membership_alarm` (from `group_unauthorized_membership_change`), `mesh_stopped`.

Startup order in `OfflineMeshService.start()`, which must not change:

1. Nothing is asked for and no radio goes on (user's decision 2026-12-28). `startSync()` calls `requestMeshPermissions()` and then turns the radios on, only once the reader taps Start sync. Whether others can find the phone (`setVisible`) is set before them, hidden until the saved choice is read. `stopSync()` turns them off.
2. `new OfflineProtocol({ appId: APP_ID, profile: 'default', transports: { ble: { enabled: true }, wifiDirect: { enabled: Platform.OS === 'android', autoAccept: true }, internet: { enabled: false }, nostr: { enabled: false } }, dors: { preferOnline: false } })`. Encryption stays at SDK defaults (on, fail-closed).
3. Register **every** SDK listener synchronously, before any `await`. Inbound messages are acknowledged before the event fires, so a late listener loses data.
4. `new DataStore()` and `setInterest(room, ['*'])` for each room in the SQLite `rooms` table (interest is not persisted and must be set before `start()`).
5. `await protocol.start()`, then `localAddress()`.
6. Start `battery.ts`: call `setBatteryState(level, charging)` now and on every change, using react-native-device-info.

Rules inside the layer:

- **Flush throttle:** `flush(room, doc)` coalesces calls per doc and runs at most every 500 ms, plus once on app background (`AppState` change).
- **Chat persistence first:** on `group_message_received`, write to SQLite (dedupe on `message_id`), then emit `chat_received`. Never the other way round.
- **Foreground reconcile:** on `AppState` active, check `getState()`; if not `Running`, call `start()` again on a **new** instance (never restart a destroyed one).
- **Rooms added while running:** the SDK documents `setInterest` only before `start()`. After creating or joining a room, save it to `rooms`, then restart the mesh on a new instance so the startup order sets interest for it. M2 tests whether `setInterest` works while running; if it does, use that instead and record it in `docs/DEVIATIONS.md`.
- **Errors:** wrap SDK errors in `MeshError { code, message }` with codes `NOT_ADMIN`, `ROOM_FULL`, `SESSION_NOT_READY`, `DOC_TOO_LARGE`, `UNKNOWN`. Screens show friendly text per code.

`FakeMeshService` simulates several devices in one process (a shared in-memory bus with per-device queues, a `partition()` and `heal()` helper). It is how UI is built in simulators and how store tests run.

## Data model

Shared state lives in SDK replicated documents, one data space per room (space id = group id); chat history lives only in local SQLite.

### Replicated documents per room

Doc and collection names may use only `A-Z a-z 0-9 . _ -` (max 128 chars). Values that are objects are stored as `{ kind: 'text', value: JSON.stringify(obj) }` and merge whole, last write wins per key.

| Doc | Writer | Collection | Key | Value |
| --- | --- | --- | --- | --- |
| `room` | Admins | `meta` | `book` | `BookMeta` JSON |
| `room` | Admins | `meta` | `schedule` | `Schedule` JSON |
| `room` | Admins | `meta` | `hidden.<address>` | bool, hides member from leaderboard |
| `room` | Admins | `meta` | `palette` | text: the room's binding, one of `oxblood`, `bottleGreen`, `buckram`, `ochre`, `plum`, `marbledTeal`, `madder`, `moss`. Missing or unknown: the binding a hash of the book title picks (see `docs/DESIGN.md`) |
| `room` | Admins | `meta` | `background` | int (0.11.0): the bundled painting the circle wears, by its number in `domain/circleBackground` (1 to 8 today; numbers are never reused). Missing: no painting. A number this version doesn't know shows the binding. No image travels; photos people take are never backgrounds |
| `p.<address>` | That member | `shared` | `quote.<session id>`, `thought.<session id>`, `cover` | text JSON (0.11.0): `{book, kind: 'quote' \| 'thought', text, page?, at}` or `{book, kind: 'cover', coverId, at}`, `book` being the circle book's id. Text at most 2000 characters. Receivers keep every item, even after the giver leaves |
| `p.<address>` | That member | `suggested` | `<id>` (ulid) | text JSON (F18): `{book: BookMeta, at, size?}`, a book suggested to the circle. Title and author at most 200 characters, 3 waiting per member. The id becomes the book's: added means `room` `books` has it. Its cover and photos are in this document's `coverHolds`, `covers`, `copyPhotos` and `copyPhotoRefs`, as for a circle's book |
| `room` | Admins | `bookSizes` | `<bookId>`, `main` too | text JSON (2026-12-31): `{height, width, thickness}` in centimetres, the last two null when not known. Apart from the book, so an edit on an older version keeps it. One that can't be read is ignored, and older versions ignore them all |
| `room` | Admins | `declined` | `<id>` | int (F18): when a suggestion was declined, epoch ms. An added book beats it |
| `s.<address>.<n>` | That member | `shared` | as in `p.<address>` | the same (2026-12-30): quotes and thoughts that no longer fit in `p.<address>` once it nears 24 KiB, `<n>` from 1. The oldest move here, each saved before it leaves the old document. An item in both counts once. Cover ids stay in `p.<address>`. A phone on an older version ignores these |
| `events` | Admins | `items` | `<eventId>` | `RoomEvent` JSON |
| `rsvp` | Each member, own keys | `responses` | `<eventId>.<n>.<address>` | text: `going`, `maybe`, `no` |
| `rsvp` | Each member, own keys | `responses` | `<eventId>.<n>.<address>.in` | int: check-in time, epoch ms |
| `p.<address>` | That member | `profile` | `name` | text |
| `p.<address>` | That member | `profile` | `symbol`, `colour`, `about` (Profiles and Bloom, 2026-11-21); `handle`, `genres`, `formats`, `pace`, `languages`, `interests`, `favourites`, `past` (0.10.0) | text: symbol (one of ten names, or since 1.1 any single emoji as itself), binding colour, About up to 80 chars, handle (`3–20` `[a-z0-9_]`), pace, and JSON lists for reading details and shown past names; hidden fields go empty, and readers fall back cleanly when keys are missing or unknown |
| `p.<address>` | That member | `now` | `page`, `pageFloor`, `updatedAt` | int |
| `p.<address>` | That member | `sessions` | list | `Session` JSON, newest last, last 8 weeks only |
| `p.<address>` | That member | `weeks` | `<isoWeek>` e.g. `2026-W46` | `WeekRollup` JSON |
| `p.<address>` | That member | `days` | local date `YYYY-MM-DD` | int: minutes that day, last 2 years only |
| `room` | Admins | `books` | `<bookId>` (ulid) | `CircleBook` JSON: a book added after the first (0.9). `suggestedBy`, the address of the member who suggested it (F18), lets that member's photos of their copy show with it |
| `p.<address>` | That member | `now.<bookId>`, `sessions.<bookId>`, `weeks.<bookId>`, `days.<bookId>` | as above | that member's log for an added book (0.9) |

Since 0.11.0 a circle may have no book at all (chat and meetups only): it has no `meta.book` and wears its `meta.palette`, or its name's binding. Since 0.9 the room's first book (`meta.book`, with `meta.schedule` and `meta.palette`) has the fixed id `main` and keeps its 0.8 keys, so 0.8 phones still read and write it. Books added later live in `books` and use the per-book collections; a 0.8 phone ignores them.

`<n>` is the occurrence index of an event: 0 for a one-off, and 0, 1, 2… for the repeats of a recurring event. An index is used instead of a date because it does not vary by time zone.

### Types (`src/domain/types.ts`)

```ts
export interface BookMeta {
  title: string; author: string; isbn?: string;
  totalPages: number;        // > 0
  wordsPerPage: number;      // default 275, admin-editable
  startDate: string;         // YYYY-MM-DD
  targetFinish: string;      // YYYY-MM-DD, >= startDate
}
export interface Schedule { milestones: { date: string; page: number; label?: string }[] }
export interface Session {
  id: string;                // ulid
  startPage: number; endPage: number;  // endPage > startPage, both within 0..totalPages
  minutes: number;           // 1..1440 (24 hours, since 2026-11-21)
  endedAt: number;           // epoch ms, local clock
  source: 'manual' | 'timer';
}
export interface WeekRollup { minutes: number; pages: number; sessions: number }
export interface RoomEvent {
  id: string; title: string; place: string;
  startsAt: number; endsAt: number; capacity?: number;
  hostAddress: string;
  recurrence?: { everyDays: number; until: string };
  cancelled?: boolean;
}
export type Rsvp = 'going' | 'maybe' | 'no';
export interface ChatEnvelope { v: 1; text: string; page: number; chapter?: string }
```

### Write rules

- Logging a session: `listPush` the session, update `weeks[isoWeek(endedAt)]` and `days[localDate(endedAt)]`, raise `now.pageFloor` to the highest `endPage` among sessions older than 8 weeks, drop those sessions, set `now.page`, then `flush`.
- Editing or deleting a past session: rewrite the `sessions` list entry, recompute that week's rollup and that day's minutes from the remaining sessions, set `now.page`, then `flush`. Only retained sessions appear in the editable history.
- Setting `now.page`, on every log, edit and delete: `now.page = max(pageFloor, max(endPage of retained sessions))`, or `pageFloor` if none remain. Once the reader has set their page (1.1), `now.page` is the library book's page instead (see Current page), which can be lower; `pageFloor` and the sessions stay. Progress, the log sheet prefill, the chat envelope and the spoiler guard all read `now.page`.
- `days` drops keys older than 2 years when a session is logged.
- Changing a recurring event's start or interval creates a new event id, so existing occurrence indexes stay valid. Title and place can be edited in place.
- Never write another member's `p.<address>` doc, or another member's `rsvp` keys. Enforce in `docs.ts` helpers that take the local address.
- Admin-only writes (`room`, `events`) check `roles(room)` first and throw `NOT_ADMIN`.

### Local SQLite (`src/data/db.ts`)

```sql
CREATE TABLE messages (
  id TEXT PRIMARY KEY,         -- SDK message_id
  room_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  text TEXT NOT NULL,
  page INTEGER NOT NULL,       -- sender's page when sent (spoiler guard)
  chapter TEXT,
  reply_to TEXT,
  ts INTEGER NOT NULL,         -- sender timestamp, display only
  lamport INTEGER,             -- ordering
  status TEXT NOT NULL         -- pending | sent | delivered | failed
);
CREATE INDEX messages_room_ts ON messages(room_id, lamport, ts);
CREATE TABLE rooms (id TEXT PRIMARY KEY, name TEXT, joined_at INTEGER, last_read INTEGER);
CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT);  -- display name, onboarding flags
CREATE TABLE outbound_ids (           -- one local message maps to one SDK id per recipient
  sdk_id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL            -- messages.id of the local outbound message
);
CREATE TABLE pending_invites (        -- connection_accepted identifies only the peer
  peer TEXT NOT NULL,
  room_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (peer, room_id)
);
-- 0.9: the personal library. Never replicated.
CREATE TABLE books (id TEXT PRIMARY KEY, isbn TEXT, title TEXT NOT NULL, author TEXT NOT NULL,
  total_pages INTEGER NOT NULL, binding TEXT, status TEXT NOT NULL, added_at INTEGER NOT NULL, finished_at INTEGER,
  page_floor INTEGER NOT NULL DEFAULT 0);
CREATE TABLE book_sessions (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, start_page INTEGER NOT NULL,
  end_page INTEGER NOT NULL, minutes INTEGER NOT NULL, ended_at INTEGER NOT NULL, source TEXT NOT NULL);
CREATE TABLE book_links (book_id TEXT NOT NULL, room_id TEXT NOT NULL, circle_book_id TEXT NOT NULL,
  PRIMARY KEY (room_id, circle_book_id));-- Profiles and Bloom (migration 012). Never replicated.
CREATE TABLE bloom_ledger (key TEXT PRIMARY KEY, amount INTEGER NOT NULL, kind TEXT NOT NULL,
  ref TEXT, day TEXT NOT NULL, created_at INTEGER NOT NULL);  -- the key is the reason: nothing pays twice
ALTER TABLE people ADD COLUMN symbol TEXT;  -- and colour, about: as their circles last showed them
-- 0.11.0: what members shared with a circle, kept as it arrives (migration 017).
CREATE TABLE circle_shared (room_id TEXT NOT NULL, by_address TEXT NOT NULL, item_key TEXT NOT NULL,
  item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (room_id, by_address, item_key));
-- 0.11.0: books you own (migration 016): scanned books start owned; never replicated, except that
-- lending (migration 021, 2026-12-02) sends a friend the lent copy's details.
ALTER TABLE books ADD COLUMN owned INTEGER NOT NULL DEFAULT 0;
-- 1.2: your copy of a book you own (migration 033), apart from the cover the book wears. `front_source`
-- is 'guess' or 'photo'; pictures are data: URIs. The sides and the condition go to a friend the book
-- is lent to; `came_from` never leaves the phone.
CREATE TABLE book_copies (book_id TEXT PRIMARY KEY, front TEXT, front_source TEXT NOT NULL DEFAULT 'guess',
  spine TEXT, back TEXT, came_from TEXT, condition TEXT, updated_at INTEGER NOT NULL);
-- 1.2: the ISBN, page count and day of each copy joined into a book, as JSON (migration 042). Exported.
ALTER TABLE books ADD COLUMN joined TEXT;
-- 1.2: pages of a copy (034; `drawing` 036; who left it, 037), the quotes and words picked as pages (035),
-- and what goes with a loan (037), kept until the other phone says it has it.
CREATE TABLE book_pages (id TEXT PRIMARY KEY, book_id TEXT NOT NULL, page INTEGER NOT NULL, kind TEXT NOT NULL,
  text TEXT NOT NULL, marks TEXT NOT NULL, stuck TEXT NOT NULL, photo TEXT, drawing TEXT NOT NULL DEFAULT '[]',
  left_by TEXT, left_loan TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE loan_files (loan_id TEXT NOT NULL, name TEXT NOT NULL, way TEXT NOT NULL, kind TEXT NOT NULL,
  label TEXT NOT NULL, place INTEGER NOT NULL, body TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (loan_id, name));
-- 0.10.0: reader profiles and timed friends (migration 015). Never replicated directly.
CREATE TABLE profiles (id TEXT PRIMARY KEY, label TEXT NOT NULL, name TEXT NOT NULL, handle TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '', picture TEXT NOT NULL DEFAULT 'initials', symbol TEXT, colour TEXT NOT NULL,
  photo TEXT, details TEXT NOT NULL DEFAULT '{}', shares TEXT NOT NULL DEFAULT '{}', position INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE profile_versions (profile_id TEXT NOT NULL, name TEXT NOT NULL, colour TEXT NOT NULL, until INTEGER NOT NULL, shown INTEGER NOT NULL DEFAULT 0);
CREATE TABLE friends (address TEXT PRIMARY KEY, profile_id TEXT NOT NULL, days INTEGER NOT NULL, since INTEGER NOT NULL,
  lapses_at INTEGER NOT NULL, last_reviewed INTEGER NOT NULL, state TEXT NOT NULL, card TEXT);
ALTER TABLE rooms ADD COLUMN profile_id TEXT;
```

There are no profile photos since 1.1: migration 032 deleted them, and `profiles.photo` is always empty.

Outbound messages get a local ulid as `messages.id`, because the SDK returns one message id per recipient. Chat is ordered by `lamport`; the SDK does not document that field for group messages, so when `lamport` is null, order by `ts`, then `id`.

Migrations are numbered SQL files run in order at startup; never edit a shipped migration.

## Feature specs

Each feature lists what to build and the acceptance criteria that define done; tests and the milestone gate check these.

### F1. Onboarding, profiles and friends (0.10.0)

Setup (redone in 1.2; `src/domain/setupFlow.ts` has the order for each kind of reader): Welcome (**Get started** or **Bring my books**), then one question a page: Name and `@handle`, Look, Theme, Genres, How you read (format and pace), Languages, Interests, Internet, What others see (which asks for Bluetooth), Who sees what, the first book, the Stoddle picks, and a waiting page that opens onto Shelf.

- [ ] First launch walks those pages. Name and two genres are needed; the rest can be passed. Theme, read style, languages and interests are not asked: they are in Settings and Edit profile. Setup never starts sync. The profile, then the picks are saved on the last page, and closing the app after the profile is saved loses nothing.
- [ ] Bring my books takes a Goodreads, StoryGraph or other file, a Stoddle export, or a pasted list. An export brings the profile, so Name, Look and Genres are skipped. No cover is looked up before the Internet page is answered.
- [ ] Look is three steps under one icon: text or emoji (a tap or a swipe); then up to three letters typed on the picture, or an emoji from the row or the keyboard; then a colour, by dragging the round handle round the eight or tapping one. Going back loses nothing.
- [ ] The first book is scanned by its barcode, shown in 3D and put on Reading now; then its front, spine and back can be photographed. A book already on Shelf is used, never doubled, and a finished one stays finished. With no camera, internet or match its title, author and pages are typed. **No book here** passes.
- [ ] Picks are offered only when no file brought books in, the phone is online and Internet isn't Never. No book or pick is shown before its cover is on the phone.
- [ ] The waiting page lasts until every cover Shelf shows without See all has been looked for: all of Reading now and the first 10 of each other shelf. The rest come after. Offline or stalled, it offers **Open Stoddle**.
- [ ] A phone set up before 1.2 is invited once, when nothing else has the reader's attention: keep the profile, make a new one beside it, or start over. Nothing about a profile changes before the end. **Not now** is final; Settings → Help → Take setup again opens it any time.
- [ ] Start over saves a copy of all the reader's own data first, and can't erase before the file is saved. It says what comes back and what goes for good, and names a circle that would be left with no admin. Setup then opens with the copy ready to bring back.
- [ ] Upgrading phones with an existing `display_name` migrate their `kv` name, About, picture, symbol, colour and photo into `Personal` once (`migration 015`), pointing all circles at it without showing onboarding again.
- [ ] Second launch skips onboarding and lands on Log in under 2 seconds on a mid-range phone.
- [ ] Up to 5 profiles per phone, each with a private label, unique colour and `@handle`, and per-field share switches; each circle and friend sees the profile chosen for them (`rooms.profile_id`, `friends.profile_id`).
- [ ] One profile is the main one (first in the list; it can't be deleted). Any other can be made main from its own page: it moves first, becomes the profile you're on, and another profile with the same private label gets a number. Circles and friends keep seeing the profile they saw.
- [ ] Friends added in person for 1 day, 1 week, 1 month (default), 6 months or a custom 1–365 days; lapsed friends stay in People and renew only when nearby with a hold-to-confirm; active friends come up for review every 182 days.
- [ ] Me screen shows the address as a QR code (payload `stoddle:<address>`) and as text with a copy button.
- [ ] "Reset this phone" in Me → Settings → General → Reset: confirmation that names the consequence (all rooms and history lost), then `destroy()`, `wipePersistedState`, SQLite wipe, back to Welcome.

### F2. Rooms, roles and invites

- [ ] Create room: name + book title, author, total pages, start date, target finish. Creator becomes admin; `room` doc written; room appears on Home.
- [ ] Invite flow: admin taps Invite, scans the invitee's QR, app saves a `pending_invites` row and sends a connection request whose initial message is the room name, the invitee sees "\<admin name> wants to add you to \<room>" (from `sender_name` and `initial_message`) with Accept and Decline, and on `connection_accepted` the admin's app calls `invite` for each of that peer's pending rooms and deletes the rows. Verify against the SDK which event fires on the invitee when the Welcome lands, starting with `group_member_added`, and add the room on that event.
- [ ] Invite is refused with `ROOM_FULL` at 50 members.
- [ ] Circle code (user's request, 2026-11-17): every member can show the circle's QR code (payload `stoddle:circle:<id>:<admin>,<admin>:<name>`, id and name URI-encoded, at most 3 admins, name cut to 40 characters).
- [ ] Join a circle on Home scans that code, asks "Ask to join \<circle>?", then sends a connection request with initial message `stoddle-join:<id>` to each admin named. An admin phone that holds the circle shows "\<name> wants to join \<circle>" with Accept and Decline; any other phone ignores it. Accept saves a `pending_invites` row, accepts the connection and calls `invite`, retrying when the person is next seen. Someone already in the circle is not invited again, and a full circle refuses.
- [ ] On joining, the new member writes their `p.<address>` profile doc in that room.
- [ ] Members list shows name, role and last-updated time; admins get Make admin, Make member, Remove, Hide from board.
- [ ] Leave room works for members; for the last admin the button explains they must promote someone first.
- [ ] `membership_alarm` shows an admin banner: "\<name> changed membership without admin rights." No automatic reversal.

### F3. Manual reading log

- [ ] Log sheet opened from Home or Room: start page (prefilled with current page), end page, minutes; Save. Since 0.9 the sheet logs one library book, opened from Log or from a room's book.
- [ ] Timer mode: Start, Pause, Stop; on Stop the sheet opens with minutes filled and asks for the end page.
- [ ] Validation from `validate.ts`: end > start, both in 0..totalPages, minutes 1..1440 (24 hours, since 2026-11-21; was 1..600). Over 150 pages an hour asks "That's very fast, save anyway?".
- [ ] History list per room with edit and delete; rollups recompute.
- [ ] Logging while fully offline works; the entry syncs later without user action.
- [ ] An empty Shelf offers the Stoddle picks first, in a large card, then Scan your first book, Import your books and Or type one in; setup offers them too, after the permissions (1.2, user's decisions 2026-12-26). The picks are 14 to 27 books out of copyright (`src/domain/quotedPicks.ts`): the first of each of the reader's genres, then the second, and books from other genres when those come to fewer than 14. Each holds one page with a line from the book, checked word for word against Project Gutenberg by `scripts/check-pick-quotes.py`, with tabs, strips and notes stuck round it. The menu names the genres the books come from and asks where they go: **On their own shelf**, called Stoddle picks, or **Across your shelves** (up to four each on Reading now, Finished and Didn't finish, the rest on Want to read). Then the Importing page shows while their covers download. A pick isn't shown before its cover is here, and none are added while Internet lookups are off. A pick is a 3D book labelled **Stoddle pick**, with the Stoddle logo and "For" and the reader's name on its back. It stays one for good: never owned, lent or shared, and never matched with the reader's own copy of the same book. Until the reader reads, rates, moves or edits it, it is in no stat and in no export, and Settings removes it. Onboarding needs at least two genres.

### F4. Stats and leaderboard

- [ ] Me and Room show the metrics in the Stats engine section, recomputed on every `doc_changed` for that room (debounced 300 ms).
- [ ] Weekly chart: last 8 ISO weeks of minutes as bars.
- [ ] Leaderboard metric switcher: Progress, Minutes this week, Streak. Hidden members are excluded. Ties break by address ascending.
- [ ] Two devices with the same synced docs render an identical leaderboard (unit-tested with fixed fixtures).
- [ ] Room header: group completion bar, members on schedule count, total minutes this week.

### F5. Chat

- [ ] Room chat with text messages, replies, chapter tag (optional free text), timestamps, delivery status: `sent` once queued, `delivered` on the first recipient's ack, `failed` only if every recipient fails.
- [ ] Each message is sent as a JSON `ChatEnvelope` string; non-JSON or unknown `v` renders as plain text.
- [ ] Spoiler guard: messages whose `page` is greater than the reader's current page are blurred with "From page \<n>, tap to reveal". Revealing is per message and not persisted.
- [ ] Messages are written to SQLite before rendering; reopening the app shows full history offline.
- [ ] Unread count per room on Home using `rooms.last_read`.

### F6. Events, RSVP and check-in

- [ ] Admin creates, edits and cancels events (title, place, start, end, optional capacity, optional repeat every N days until a date). Host defaults to the creator.
- [ ] Repeats are expanded on the device by local calendar days, so a 7 pm meetup stays at 7 pm across a daylight-saving change.
- [ ] Members RSVP going, maybe or no for each occurrence; counts shown; going is blocked when that occurrence's capacity is reached.
- [ ] Event mode: from 30 minutes before start to the end, the app keeps the mesh active and shows "Keep the app open during the meetup".
- [ ] Check-in button enables only if a `neighbor_seen` event for the host's address arrived within the last 5 minutes and the time is inside the occurrence's window. Tapping writes that occurrence's `.in` key.
- [ ] The host sees a live list of members checked in to the current occurrence.
- [ ] Attendance count per member appears in Me stats.

### F7. Export your data and restore (0.16.0, user's decision 2026-11-28)

- [ ] Settings → Reading → Export your data: pick a format, pick profiles (Stoddle only, the active one by default), Export. The file is saved through the system's Save dialog; the app sends nothing.
- [ ] Formats: **Stoddle** (`Stoddle export YYYY-MM-DD.json`, `{ format: "stoddle-export", version: 1, exportedAt, appVersion, profiles, library }`), **Goodreads** and **StoryGraph** (CSV files in each site's export layout, which read back through the app's own import).
- [ ] A Stoddle export holds books, earlier reads, sessions with notes and quotes, lists and their books, words, covers, details, edition lists, opened covers, the Bloom ledger, the reading goals and the picked profiles. Never circles, chats, messages, friends, people nearby, circle links or addresses; Bloom keys naming a circle, message or person are hashed.
- [ ] Import your books (user's decision 2026-12-15) reads any file, or several together: Goodreads and StoryGraph CSVs as before, and any other CSV or spreadsheet, an Excel `.xlsx` workbook, JSON of any shape, XML or HTML, or a plain list. From each book it finds at least the title or the ISBN; a book with only an ISBN is titled `ISBN 978…` until Get titles, covers and page counts looks it up on Open Library by that ISBN. Records of one book across files are merged. Import adds new books, and since 2026-12-16 (user's decision) fills a book already here only where it is empty (title in place of a placeholder, author, ISBN, page count, rating, review, reading dates), never changing its pile or anything the reader has; a book imported without an author is matched by its title and never added twice. Details in `docs/DEVIATIONS.md` ("Import any file", "Import fills what is missing").
- [ ] Import your books restores a Stoddle export after a preview. It only adds, in one transaction: new books whole; books already here keep their own fields and get what they lack (sessions, earlier reads, words, list places, opened covers, and a cover, details, rating, review or page count only where empty). Profiles up to five. When the restore adds a profile, it asks which profile is the main one: the first restored one is preselected on a phone whose only profile nobody sees yet (just set up), else the current main. All profiles are kept; any that would share a label, `@handle` or colour with another gets its own, and a profile a circle or friend sees keeps its `@handle` and colour. Restoring twice adds nothing. Details in `docs/DEVIATIONS.md`.

### F8. Settings (user's decision 2026-12-01)

- [ ] The gear on Me opens Settings: a search field, your profile, then Notifications, Appearance, Haptics & celebrations, General, Reading and Privacy & security, each a page of its own, then the demo.
- [ ] Notifications: switches for Messages, Circle chats, Meetups, Friend requests and invites, Show previews (on) and Reading reminder (off, with a Time, 8 pm), saved on the phone; Listen for messages in the background (on). See F9.
- [ ] General: About (version, what leaves the phone, licence, credits), Storage (read only), Opening tab (a tab on the dial, Log by default and whenever the chosen one is off the dial) and Reset.
- [ ] Reset settings restores appearance, haptics, celebrations, intro, internet lookups, Visible nearby (off), Remember people nearby (on), the dial's order and hidden gems, the opening tab and the notification choices. It keeps books, circles, messages, profiles and their picture colours, the reading goals, blocked people, earned gems and Bloom, and earns no Bloom.
- [ ] Reading: the reading goals (F22), Import your books, Export your data.
- [ ] Privacy & security: as before, with Blocked people (Unblock) and Permissions (Bluetooth and camera, which it only reads, and Open phone Settings).
- [ ] Search finds a setting by its name or another word for it and opens its page.

### F9. Notifications (user's decisions 2026-12-01)

All are local: raised or scheduled by the phone itself. No push service and no internet.

- [ ] **Messages and circle chats:** the sender (and the circle) with the text. A spoiler, or a message about a page you haven't reached, reads "Spoiler"; with Show previews off, "New message". None for the chat on screen, from a blocked person, or for a hello or friend signal. Opening a chat clears its notifications.
- [ ] **Friend requests, circle invites and people asking to join:** once each, worded as the bell. Ones already waiting when the app starts stay in the bell only.
- [ ] **Meetups:** one hour before each coming occurrence, unless cancelled or you answered No. Scheduled on the phone, so it comes with the app closed. At most the 32 soonest.
- [ ] **Reading reminder:** daily at the chosen time, not on a day you've logged. Scheduled 14 days ahead, so it stops if the app isn't opened for two weeks.
- [ ] A tap opens what the bell would; the reading reminder opens Log. The app's badge is the number of notices waiting.
- [ ] Permission is asked when a switch is turned on, or after your first message, RSVP or friend request; never at launch. Refused, the Notifications page says so with Open Settings. On Android 13+ the system's prompt also comes with the sync permissions, as before.
- [ ] **Background:** with listening on, message alerts come while the app is open or syncing in the background. Android holds the mesh with the SDK's foreground service, whose silent notification reads "Stoddle · Keeping your circles in sync nearby" with Stop (which pauses sync until Stoddle is next opened, and leaves the switch on; 2026-12-05), and starts it again if the system kills the app. iOS: while the app is open or suspended; not after it has been closed or killed. Off: the mesh stops on leaving the app, so circle sync pauses too.
- [ ] Reset this phone cancels and clears every notification.

### F10. Walkthroughs (user's decisions 2026-12-03)

- [ ] Coach marks over the real screen: it dims, a hole circles the target, and a card explains it with Next and Skip.
- [ ] A basic walkthrough once after onboarding: the dial, every tab on the open dial, gems, Scan a book / Add a book, done.
- [ ] Later walkthroughs open up on the first visit to Circles, Messages, Events, Me, a book and a circle, and on milestones (first book, first reading session, first Bloom, first friend, the third day the app opens).
- [ ] Skip ends only that walkthrough. The last card also offers No more tips, which turns them all off.
- [ ] Settings → Help: Start walkthrough, a Show tips switch, and every walkthrough listed, ticked when seen, any one replayed with a tap.
- [ ] One at a time, never over the keyboard, a chat or a sheet. Kept on the phone; Reset this phone clears it.

### 1.1 (user's decisions 2026-12-18)

F11 to F17 are 1.1. How they are built, in what order, and what is still open is in `docs/PLAN-1.1.md`.

### F11. Circle books from your shelf (1.1)

- [ ] Creating a circle, or adding a book to one, offers From your shelf: a searchable list that fills in the title, author, ISBN and pages. Typing a book in stays.
- [ ] A book picked from the shelf is linked to the circle, so the shelf holds it once. A typed book, or a circle book you start reading, uses the shelf's copy when the ISBN, or the title and author, and the page count match. When only the page count differs, it asks.

### F12. Scanning books and pages (1.1)

- [ ] The book scanner finds the ISBN among every code in view, focuses where you tap, and has a light.
- [ ] The mist and a readable box under the camera say what is happening: looking, can't read it yet, ISBN read, asking Open Library, or what went wrong with what to do next. Colour never carries it alone.
- [ ] While Open Library answers, a waiting animation shows, and Type it in is always there.
- [ ] A barcode Open Library doesn't know offers Scan the front cover or Type it in. The cover's title and author are read on the phone and checked by the reader, who can tap other words on it or type. The photo becomes the book's cover.
- [ ] For a book you own, Scan a page reads its page number, quotes, words, or the book's last page for its page count. Nothing is saved without a tap. The page is read on the phone, and its image is deleted straight after and never sent. The one exception is a page kept as a photo (F24), which goes only with a loan, when ticked.
- [ ] The page number is on a dial like Log reading's, which can be turned or typed. It rolls up from the bottom with haptics and rolls away the same way. With two pages in view, you choose the left or the right one.
- [ ] The page's text can be edited in its place (F23 since 1.2).
- [ ] A book that is neither owned nor borrowed asks first, and offers Mark as Owned.
- [ ] The reading timer goes on while a page is scanned from Log reading.

### F13. Log reading from any book view (1.1)

- [ ] The book view has the Log reading gem on every pile. Logging a book you aren't reading moves it to Reading now and says so; a finished one asks if it is a re-read, and keeps its dates and rating.

### F14. Import sources (1.1)

- [ ] Import your books lists its sources, each with an (i) that opens the steps and says what comes across. One Choose files button reads any of them.
- [ ] Besides Goodreads, StoryGraph and a Stoddle export: Readwise (its highlights, kept as quotes), LibraryThing, Libby and Kindle clippings, each once checked against a real file. A service with no export, such as Fable or Apple Books, isn't listed.
- [ ] Paste a list takes a title or ISBN at a time, or a whole pasted list, and looks each up on Open Library as the reader goes to the next line. Each match is ticked or crossed; a cross shows the next one, and only when none is right is the author asked for. The line being typed is always over the keyboard, however long the list. Each book has a shelf of its own. Importing anything twice adds nothing.
- [ ] After an import, the covers Shelf shows come first, with the time left. Once they have been tried the reader can open the app, and the rest download in the background.

### F15. Reading stats (1.1)

- [ ] Reading stats, opened in place on the profile: Rhythm (minutes by weekday, and by time of day from timed sessions) and Depth (your usual and longest sitting, and pages an hour in short, medium and long ones).
- [ ] The book view shows the book's story: the page you were on over time, with its sittings, feelings and quotes, and the range of dates you may finish in.
- [ ] Everything is worked out on the phone, from sessions already there, and none of it goes to circles. Too little reading says "Not enough yet".

### F16. Profile (1.1)

- [x] Me, from the top: a smaller picture with your name, About and Bloom, and an edit button for your default profile, What others see and Friends; your three numbers; a calendar of the days you read, with your streak; View more stats, which opens Reading stats in place; current reads; your shelves; then favourites.
- [x] The streak counts days in a row with reading: 1 the first day, 2 if you read the next.
- [x] Your picture can be any one emoji, not only the ten.
- [ ] It can also be up to three letters of your own, in any script (1.2). They are kept and sent in the emoji's place, as `letters:MO`; a version before 1.2 shows initials. Letters that are the name's own initials stay initials, and follow the name.
- [x] No profile photos: a picture is your initials, your own letters (1.2) or an emoji. A photo already there goes back to one of those and is deleted. A photo of a book's cover stays possible.

### F17. Send feedback and crash reports (1.1)

- [x] Settings → General → Send feedback, also found by Settings search: Google Play (Android only, saying whether what you write there is public), Email (a draft with the app, phone and system versions at the foot) and GitHub (the public issues page). Each opens another app; the app sends nothing. With no mail app, an alert shows the address and can copy it.
- [x] After a crash in the app's JavaScript (release builds), one report is kept on the phone and the app then crashes as usual. The next launch asks once, with See the report and Not Now, never during onboarding and only after the launch animation and any walkthrough.
- [x] See the report shows the whole report before anything else: Email the report opens it as a draft, Don't send closes it. It holds no addresses, emails, file paths or quoted words, at most 1,500 characters, and is deleted whatever the answer. Reset this phone deletes it and exports never hold it.

### F18. Members suggest a book (1.2)

- [ ] A member who isn't an admin suggests a book for the circle: from their shelf or typed in, with its reading dates. The dashed plus that adds a book for admins is **Suggest a book** for them. A book of their own shows in 3D on the form, to grab and turn; one they don't own shows its flat cover.
- [ ] Everyone in the circle sees what waits, on the circle's page. The suggester can withdraw it. At most three of a member's suggestions wait at a time, and a book the circle has, or one that waits already, can't be suggested.
- [ ] An admin adds it, changes it first, or declines it, there or in Notifications. Two admins adding it while apart add one book, and adding beats declining.
- [ ] A declined one shows only to its suggester, as Not added this time, until they remove it.
- [ ] The suggester's own copy goes with it: its front, spine and back come to every member by themselves, the front as the cover, so it is not looked up. They stay with the book once it is added, and leave the other phones when the suggestion is taken back. A book with no cover of theirs is looked up as a circle's books are.
- [ ] Admins are told by a notice and, under the Requests setting, a notification. One that waited since before the app opened isn't announced again.

### F19. Back and swipes (1.2)

- [ ] Every page you opened shows the same Back arrow at the top left, goes back with a swipe in from the left edge, and with Android's back. Screen readers' escape does the same.
- [ ] On a tab's first page, a swipe in from the right edge goes to the next tab and from the left edge to the one before, in the dial's order. At the first and last tab it bounces back. Off on Android until it is tried on a phone (`docs/DEVIATIONS.md`).

### F20. Shelf shadows (1.2)

- [ ] A soft shadow under Reading now's curved line, following the curve.
- [ ] A little more shadow behind every book cover, the same on both platforms and in dark mode.
- [ ] A circle's painting behind Reading now runs crisp to both sides of the screen and ends at the curved line.

### F21. Reading sounds (1.2)

- [ ] Log reading has a sound button, off until tapped. The first sound is a ticking timer, with a few others to choose from. The pick is kept for next time.
- [ ] A sound plays only while the timer runs, follows the silent switch and plays along with the reader's own music. Sounds are bundled in the app and never downloaded.

### F22. Reading goals (1.2)

- [ ] Four goals, each optional: books in the year, new authors in the year, days a week and minutes a day. They are standing numbers. Yearly counts start again on 1 January, weeks on Monday, days at midnight on the phone's clock.
- [ ] A new author is one the reader had finished no book by before that year. A finished book with no date counts its author as from before.
- [ ] The goals are asked on a page of their own, with no dial: one question at a time, its number dragged up or down with a tick in the hand, and nothing to type. Each can be skipped, and Back returns to the one before. The last page lists what was chosen, and its tick saves. Leaving before that changes nothing.
- [ ] The page opens from the year on the dial, Me, Shelf's View more and Settings → Reading. It never opens by itself, and setup doesn't ask.
- [ ] Goals set or changed in December are for the year ahead. A goal the reader already had is filled in.
- [ ] From 25 December to 31 January the dial's button shows the year for 3 seconds, then the open tab's icon for 27 seconds, with the colours inverted. A swipe to another tab ends the year's turn. A tap on the year opens the goals; holding always opens the tabs. A waiting session and Bloom come first.
- [ ] Once the questions are finished for the year ahead, even with all of them skipped, the year no longer shows on the dial. In the questions, a tap on an answered gem goes back to that question.
- [ ] Me shows a ring for each goal that is set, under the calendar. Shelf's View more lists them with their counts.
- [ ] Reaching the books or new authors goal by finishing a book is celebrated. There are no notifications, and no words about falling behind.
- [ ] Goals stay on the phone, and go only into the reader's own Stoddle export. A restore fills only the goals the phone has none for.

### F23. Scanned text as plain text (1.2)

- [ ] A scanned page shows as flowing paragraphs, each on a new line, with no gaps between lines. Words split at a line's end are joined, and the page number and running title are left out. Verse keeps its lines, and pen notes that were read stay.
- [ ] The whole page is one text: tap to type, and select with the phone's own handles and menu. Autocorrect is off.
- [ ] A selected passage can be kept as a quote; one selected word can also be saved or looked up. Nothing is saved without a tap.
- [ ] With two pages in view, each keeps its own edits.
- [ ] A kept quote is edited in the same field.

### F24. Your own pages in your copy (1.2)

- [ ] In a book you own, + inside your copy adds a page: scan one of the book's, or start a blank one. It goes among the others by its page number.
- [ ] After Scan a page, **Add to your copy** adds the page as text or as a photo. The photo's corners are checked first, and only the straightened page is kept, on this phone. If the photo isn't picked, it is deleted.
- [ ] A page's words can be typed, and highlighted in four colours. Selected words can be kept as a quote or a word.
- [ ] A page is made in steps: write, draw, add things, then the whole page. A tick ends writing and drawing, and adding can be skipped. The pencil goes back to drawing at any time. What is stuck on moves only while things are added.
- [ ] Things to add are shown in their packages, in a list under the page that scrolls sideways. What is picked flies in, and the first time a line says it can be dragged.
- [ ] A sticky note can be typed and drawn on: 200 letters at most, shrunk to fit, and never past its shape. It fills the screen meanwhile. Its writing shows in the open book, not on the closed one, and goes with its page when that is lent, given back or exported.
- [ ] Sticky notes, page tabs and strips can be stuck on it, moved and taken off. They show on the page in the 3D book, and past its edge, also when the book is closed and on Shelf.
- [ ] Changes save by themselves. A deleted page can be put back with Undo.
- [ ] A page can be drawn on with a pen, a highlighter and an eraser, with Undo and Redo.
- [ ] A photo of a page can be added without its text being read.
- [ ] The reader picks which saved quotes and words are pages in the book. Taking one out never deletes it.
- [ ] Tabs and strips show past the edge of the closed book, and on Shelf while it wears its copy's cover.
- [ ] Pages stay on this phone and in the reader's own export, unless the reader ticks them when lending the book or giving it back: 20 at most, nothing ticked at first.
- [ ] A borrower can open the lent book and add pages of their own. They can't change or remove anything of the owner's.
- [ ] What a borrower gives back waits until the owner ticks it and taps Put in the book. A page is then in the book in the borrower's name, and the owner can take it out. What is unticked is deleted from the owner's phone.
- [ ] A page or quote still being written is a draft: it is never lent or given back until it is put in the book.

### F25. Search for a book (1.2)

- [ ] A Search gem on Shelf, Type it in on the plus, and Look online in Add a book open Search.
- [ ] Your own shelf is searched as you type, by title, author or ISBN, and nothing is sent.
- [ ] Tapping Search asks Open Library, as the Internet setting allows. Books come five at a time with their covers, and the next five load near the end of the list. At 20 books it stops, and **Show more** brings up to 20 more, 100 at most.
- [ ] Typing an ISBN finds that book with that edition's cover.
- [ ] A book you have says so and opens your copy. Any other opens a preview with its cover and description. Add to my shelf opens the shelves as a menu, and a tap on one adds it there.
- [ ] With nothing found, offline or with lookups off, **Fill it in yourself** opens the form with the words typed as its title.
- [ ] When Open Library finds nothing, Inventaire and the national libraries of Germany and France are asked at once; otherwise **Look in other libraries** asks them. Each result names its library.
- [ ] A failed page keeps the books already listed and offers Try again.

### F27. Your copy (1.2)

- [ ] A book you own keeps its copy's own cover, whichever cover it wears. The app guesses which one it is, and a photo corrects it.
- [ ] With another cover on, a round button at the cover's corner shows your copy. A tap puts your copy's cover on the book everywhere, and the other cover is kept.
- [ ] While its front, spine or back isn't photographed, a book you own shows a mark: a small camera on the round button, or, with your copy's cover on, a round camera beside the 3D book, in the book view and in Your copy. A tap on that one names what is missing and takes or chooses the photos. A guessed front counts as missing. Books that aren't owned, borrowed books and Stoddle picks never show it.
- [ ] With your copy's cover on, a tap opens Your copy: how many quotes, words and pages it holds, where it came from, and its condition. Its photos are under Edit, and its condition is there too.
- [ ] Photographing a cover or a side shows a frame where it goes. The app finds the book's four corners in the photo when it can, the reader moves them with a close-up of each, and the picture is straightened to the book's own shape. A photographed spine sets the 3D book's thickness.
- [ ] With your copy's cover on, the book is drawn in 3D. Its thickness comes from its page count and its wear from its condition. A drag turns it, and a tap on its pages opens it.
- [ ] Inside are where it came from, then what earlier readers left, as pages that turn.
- [ ] Giving a book back, the borrower chooses whether what they leave goes on to later readers, and whether with their name.
- [ ] Lending sends the friend your copy's sides. What earlier readers left goes only if the owner turns it on, and only what they allowed.
- [ ] A file that didn't arrive goes again when the two phones next meet, also after either app was closed. The lender sees what has arrived.
- [ ] A friend on 1.1 still gets the cover.
- [ ] Not Owned hides the copy and deletes nothing.
- [ ] Once an owned book's front, spine and back are all photographed, it pays 20 Bloom, once a book and outside the day's limit. Books photographed before are paid at the next launch. A guessed front doesn't count, and the demo never pays.

### F28. The friends bar (1.2)

- [ ] The bar at the top of Messages is one row, dragged left and right: people waiting for an answer, then those nearby, then other friends, then Add friend.
- [ ] The ring round a picture has a part for each kind waiting: a book (offered or coming back), an unread message, a request (friend, circle invite, asking to join your circle). Nothing waiting: a thin, quiet ring. The colours are the same in light, dark and every theme, and never a picture's colour. A green dot means nearby.
- [ ] Someone who is neither a friend nor nearby is in the bar while they wait. Someone blocked never is.
- [ ] A tap opens their page when there is something to accept or decline, and the chat otherwise, also for a message alone.
- [ ] Their page lists everything from them, each answered with its buttons or a swipe: right accepts, left declines. Both do the same thing, once. An answer that fails leaves the row there.
- [ ] A screen reader hears what waits and who is nearby.
- [ ] Waiting for you keeps what isn't one person's ask: meetups, news and friendships to review. The bell on Shelf still lists everything.
- [ ] Nothing new is sent.

## Stats engine

All formulas live in `src/domain/stats.ts` as pure functions of `(sessions, days, pageFloor, book, schedule, now, timeZone)`; `now` and `timeZone` are parameters so tests are deterministic.

| Metric | Formula |
| --- | --- |
| Pages in a session | `endPage - startPage` |
| Speed (pages per hour) | Median of `pages / (minutes / 60)` over sessions in the last 7 days with `minutes >= 5`; `null` if none |
| Estimated words per minute | `speed * wordsPerPage / 60`, rounded |
| Current page | `max(pageFloor, max(endPage of retained sessions))`, or `pageFloor` if none remain; stored as `now.page`. Once the reader sets their page (1.1): `max(page set, max(endPage of sessions logged after that))` |
| Progress | `currentPage / totalPages`, clamped to 0..1 |
| Minutes this week | Sum of minutes in the current ISO week (Monday start, device time zone) |
| Streak | Consecutive local dates with an entry in `days` above 0 minutes, counting back from today, or from yesterday if today has none yet |
| Pace (pages per day) | Pages logged in the last 14 days / 14 |
| Projected finish | `today + ceil((totalPages - currentPage) / pace)` days; `null` if pace is 0 |
| Expected page today | Linear interpolation between schedule milestones, or between `(startDate, 0)` and `(targetFinish, totalPages)` if none |
| On schedule | `currentPage >= expectedPage - 0.05 * totalPages` |
| Group completion | Mean progress over visible members |
| Members on schedule | Count of visible members on schedule |
| Most improved | Largest `minutesThisWeek - minutesLastWeek` among visible members |
| Events attended | Count of `.in` keys for the member in `rsvp` |

Reading stats (1.1, F15) live in `src/domain/readingStats.ts`, as pure functions too. They cover the last 12 weeks, except a book's story, which covers the read you are on.

| Metric | Formula |
| --- | --- |
| Sitting | Timed sessions less than 10 minutes apart, joined; a typed session is a sitting of its own |
| Minutes by weekday | Every session, on the day it ended; the busiest day needs 3 days read |
| Minutes by hour | Timed sessions, spread back from when they ended; needs 3 |
| When you read most | The fewest hours in a row, at most 4, that hold half the timed minutes |
| Usual and longest sitting | Median (needs 3) and maximum of timed sittings |
| Pages an hour by length | Median over timed sittings of 5 minutes or more: short under 20, medium 20 to 45, long over 45; each needs 3 |
| This read | Sessions after the last finish. A stopped and resumed book is one read |
| Finish range | What is left at the pace of the fastest and slowest of the last four 7-day blocks with reading, at least 2, widened to hold the 14-day pace. Pages past the current page don't count |

Leaderboard (`ranking.ts`): input is a list of `{ address, name, value }`; sort by `value` descending, then `address` ascending; equal values share a rank number (1, 2, 2, 4).

ISO week keys (`week.ts`): `YYYY-Www`, computed in the device time zone. The same session may land in different weeks on devices in different time zones; that is accepted, because each member's own device writes their rollup.

## Testing

Most correctness is proved in unit tests without phones; phones are for the mesh itself.

| Layer | How | Must cover |
| --- | --- | --- |
| `domain/` | Jest, pure functions, fixed clock | Every row of the Stats table, validation edges, week boundaries (Sunday 23:59 vs Monday 00:00), streak across midnight and past 8 weeks, current page after deleting and pruning sessions, occurrence expansion across a daylight-saving change, leaderboard ties |
| `stores/` | Jest with `FakeMeshService` | Logging updates rollups; editing recomputes; non-admin writes throw; two fake devices partitioned, both log, `heal()`, both stores converge to the same leaderboard |
| Chat persistence | Jest with in-memory SQLite | Duplicate `message_id` stored once; history survives store reset |
| UI | React Native Testing Library | Log sheet validation messages, spoiler blur and reveal, check-in button enabled state |
| Devices | Two-phone checks listed in each pull request | The milestone gates below, on at least one iPhone and one Android phone |

Two-phone checks are written as numbered steps with expected results, so a non-developer can run them. (Until 1.0.0 they were kept in one file, now retired.)

## Milestones

Each milestone stops at its gate; a human runs the gate on phones and says "gate passed" or lists failures.

### M0 to M4.5: done

Built and passed their gates: M0 to M2 (scaffold, mesh core, rooms and chat) in 0.3.0, M3 (logging and stats) in 0.4.0, M4 (events) in 0.5.0, and M4.5 (the restyle to `docs/DESIGN.md`) in 0.6.0. `CHANGELOG.md` and `docs/DEVIATIONS.md` record what each one shipped and where it differs from this spec.

### M5. Nearby hardening

- [ ] Room shows "Last synced" per member (newest change seen from them) and a "Nearby now" list from neighbour events
- [ ] Multi-hop: confirm chat and docs reach a member through an intermediate phone (SDK mesh relay); tune initialTtl if needed

Gate: phones A and C are out of Bluetooth range of each other with phone B between them; A's chat message and logged session reach C within 2 minutes.

### M6. Distribution

- [ ] First, check F-Droid eligibility: find out whether the SDK ships prebuilt Android binaries. If that rules F-Droid out, ask whether to drop it and ship only the GitHub APK
- [ ] Android: signed release AAB for Google Play and a signed APK attached to a GitHub Release; keystore kept out of the repo, path from env
- [ ] F-Droid: `fastlane/metadata/android/` store text and screenshots, reproducible build notes; no proprietary dependencies
- [x] iOS: release scheme, app icon, launch screen, privacy manifest stating no tracking and no data collected; upload to TestFlight
- [ ] Store listing text, privacy policy page (one page in the repo: no data leaves the device except to the nearby phones you choose: your circles' members, the people you message or add as friends, and, only with Visible nearby on, a name-and-emoji hello to phones in range (0.12.0); there is no server)
- [x] Make the repository public before any build goes to testers (TestFlight, Play closed testing, GitHub Release)
- [x] Tag the release; the source for every shipped build is public (AGPL)

Gate: a friend installs from TestFlight and from Play closed testing, and both join a room.

## SDK gotchas

These come straight from the SDK docs and each one has bitten integrators; re-read this list before every milestone.

- **Listeners before `start()`.** Inbound messages are acknowledged before `message_received` fires. A late listener, or one that only updates React state, loses the message permanently.
- **Never reuse a destroyed instance.** `destroy()` removes event subscriptions; a restarted destroyed instance delivers zero events. Construct a new one.
- **Nothing replicates until `flush()`.** Edits sit in memory until flushed.
- **`setInterest` is not persisted.** Set it on every launch, before `start()`, and see Rooms added while running.
- **32 KiB per document in a circle** for someone who joins later: the SDK sends a whole document only up to that, and reports `data_doc_unsyncable` past it. Phones already in step still get small changes. Read in 0.36.0's source; the sizes measured are in `docs/DEVIATIONS.md`.
- **1 MiB per document**, with `data_doc_size_warning` at 768 KiB. Handle `data_doc_unsyncable`; it means replicas will silently diverge.
- **Group attachment fetch is capped at 1 MiB** and must name a member with `fetchAttachmentFrom` (`fetchAttachment` is refused for group spaces). Answer every `data_attachment_requested` with provide or decline. Since 2026-12-05 circle covers are attachments: a phone provides the covers it holds and declines the rest.
- **Permissions before the radios go on, on Android** (`startSync()`), or Wi-Fi Direct stays off.
- **A transport left out of the config can't be added later:** the SDK's core drops it without an error, and refuses a config with none. Every transport the app may use is in the config, and `patches/` keeps it silent until `startSync()`.
- **Report battery**, or relay decisions run in an unknown-battery mode.
- **Membership changes are not enforced on receive** by default; surface `group_unauthorized_membership_change` to admins.
- **`sendMessage` content is capped at 256 KiB**; chat envelopes are tiny, so this only matters if someone pastes a novel.
- **Inbound holds are in memory, max 256 events.** Persist in the handler, dedupe on `message_id`.
- **Simulators have no Bluetooth.** Use `FakeMeshService` there; never claim a mesh feature works without a device run.

## Out of scope

Cross-room rankings, in-app reading or book files, multi-device accounts, identity backup, profile photos, sending attachments other than covers and a member's photos of their copy of a book they add or suggest to a circle, server-side storage of any kind, analytics or crash reporting that sends data off-device, ads, payments.
