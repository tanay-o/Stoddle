# src/features/messages

The Messages tab (1.0.0; the People tab from 0.10.0). The dial gem's stored id stays `people`,
because it is kept in `kv` and in Bloom keys; only the route is `Messages`.

- `MessagesNavigator.tsx`: the routes and `MessagesParams` (`MessagesHome`, `NewMessage`, `Direct`, `Waiting`,
  `Person`, `ScanCode`).
- `MessagesScreen.tsx`: search, `ui/FilterChips` (All, Unread, Direct, Circles), the friends bar, Waiting for you
  (under All), and the inbox from `useDirect().inbox`. Hold a conversation: Delete Conversation and Block, which
  both ask first. The New message gem opens `NewMessage`.
  Unread conversations come first.
- `FriendsBar.tsx` (F28): who waits for an answer, who is nearby and the other friends, with `ui/WaitingRing` round
  each face. `domain/friendsBar.ts` works it all out from the notices. Hold a face for Message / Add friend / View.
- `WaitingScreen.tsx` (route `Waiting`): everything one person waits for. Buttons and `ui/AnswerSwipe` run the same
  answers as the bell (`acceptNotice`, `declineNotice`) and the loan card (`loans/answerLoan.ts`). `NavDial` hides
  the dial on it.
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
