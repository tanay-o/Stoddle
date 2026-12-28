# src/features/chat

The pieces of a conversation, shared by circle chat and direct messages.

- `ChatMessage.tsx`: one bubble. With a `slot` from `domain/thread.ts` it draws Messages-style: a tail
  only at the end of a run, status only under your newest message, reply by long press (and the
  screen reader's Reply action). Spoilers and page-guarded messages show hatched until tapped.
- `Composer.tsx`: the message bar, one card with the field over a row of + (friends) or Chapter
  (circle chats), Spoiler and send. Its bottom padding is the inset plus a gap, as the keyboard
  covers the inset.
- `TimeLine.tsx`: the centred time over a message after a pause.
- `ChatThread.tsx`: a circle's chat (`useChat`), with sender names and reader badges
  (`ReaderBadges.tsx`). Direct messages use `messages/DirectChatScreen.tsx` instead.
