# __tests__

Jest tests, mirroring `src/`: `domain/`, `data/`, `mesh/`, `stores/`, `features/`, `ui/`.
Run `npm test` (all), or `npx jest __tests__/domain/thread.test.ts` (one file) with Node 24.

- **domain:** plain inputs and outputs; seeded random sources (see `unlocks.test.ts`'s `seeded`).
- **data:** a real in-memory SQLite from `test-support/memoryDb.ts` (`migratedMemoryDb()`).
- **mesh:** the real service against a mocked SDK (`OfflineMeshService.test.ts`), and the fake network.
- **stores:** `configureServices({ mesh: FakeMeshNetwork…createDevice('off1me'), db })`, then drive
  `useX.getState()` and let promises settle (`setImmediate` loops).
- **features:** render screens with `@testing-library/react-native`, mocked `navigation` and `route`
  props, store state set with `setState`. Header buttons set through `navigation.setOptions` can be
  rendered in the same tree with a small harness (see `PileScreen.test.tsx`).

Write the failing test first. A mesh feature also needs a two-phone check, written in its pull request as numbered steps with expected results.
