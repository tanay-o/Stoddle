# src/features/messages

The Messages tab (1.0.0; the People tab from 0.10.0). The dial gem's stored id stays `people`,
because it is kept in `kv` and in Bloom keys; only the route is `Messages`.

- `MessagesNavigator.tsx`: the routes and `MessagesParams` (`MessagesHome`, `NewMessage`, `Direct`,
  `Person`, `ScanCode`).
- `MessagesScreen.tsx`: search, `ui/FilterChips` (All, Unread, Direct, Circles), the strip (people
  nearby from `useNearby`, then friends who aren't, then Add friend; See all opens New message on
  Nearby; hold a face for Message / Add friend / View), Waiting for you (under All), and the inbox
  from `useDirect().inbox`. Hold a conversation: Delete Conversation and Block, which both ask first. The pencil in the bar and the New message gem open `NewMessage`.
  Unread conversations come first.
- `DirectChatScreen.tsx`: one person's conversation. `NavDial` hides the dial on it, as circle chats
  hide theirs, so it never covers the message field.
- `InboxRow.tsx`: one conversation; `inboxPreview` names a circle's sender. Circles wear their cloth
  (`clothTone` in `ui/theme.ts`) and an unread count pill.
- `NewMessageScreen.tsx`: To:, Add friend, Scan a code, and the sections from
  `domain/contacts.ts`'s `contactSections` (All, Nearby, Friends, Circles). A tap replaces the screen
  with `Direct`.
- `DirectChatScreen.tsx` (route `Direct`): one conversation, with `chat/ChatMessage`,
  `chat/Composer` and `chat/TimeLine`, laid out by `domain/thread.ts`.

Circle chats live in `features/circle/CircleChatScreen.tsx`, drawn in the circle's cloth through
`ThemeChoiceProvider`. Direct messages travel over the mesh only when phones are near, encrypted by
the SDK, and are stored by `data/direct.ts`.
