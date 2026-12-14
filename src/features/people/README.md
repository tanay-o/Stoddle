# src/features/people

A person, wherever they come up. The tab that lists conversations is `features/messages/` (1.0.0;
it was the People tab), and the list of everyone you have met is its New message screen.

- `PersonScreen.tsx` (route `Person` in `MessagesParams`): `ShareCardView` when sharing a circle or
  friendship (name-only for strangers nearby), `FriendButton.tsx`, Message (a gem since 0.12.0), how
  you know them, Block/Unblock, Forget.
- `ProfileSheet.tsx` (+ `stores/profileSheet.ts`, `openProfile.ts`, `usePersonCard.ts`): the sheet
  opened from a name in chat, Members or check-in; `ShareCardView`, `FriendButton`, Message and View
  profile.
- `FriendButton.tsx` & `usePersonCard.ts`: friend status/actions and resolved `ShareCard` + `inCommon`.
- `usePeopleCircles.ts`: which circles you share with each person.

Names: `knownName(person)` (domain/people) gives a circle or friend name first, else the name a
phone said hello with under Visible nearby (0.12.0, `stores/hello.ts`).
