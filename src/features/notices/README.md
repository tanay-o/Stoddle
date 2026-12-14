# src/features/notices

The bell and what it lists (0.12.0).

- `NotificationsScreen.tsx` (Log route `Notifications`, opened by Log's bell gem): every notice
  under Needs you, Today and Earlier. Leaving marks what needed nothing as seen.
- `NoticeRow.tsx`: one notice, with Accept / Decline or Review; People's "Waiting for you" uses it
  too, so answering in one place clears both.
- `openNotice.ts`: where a tap goes, across tabs with `goTo`.

The list itself is `domain/notices.ts` (pure, tested) and `stores/notices.ts` (`useNotices`,
seen ids in `notice_seen`). The bell's number is Shelf's own (`../tabBadges.ts`), so the list can hold
more than it says.
