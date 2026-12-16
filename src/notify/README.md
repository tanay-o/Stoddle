# src/notify

Local notifications. Only this folder imports `react-native-notify-kit`; everything else uses the
`Notifier` interface, from `services().notifier`.

- What to post and what to schedule is decided in `src/domain/notify.ts` and `reminders.ts`.
- The library can download images and attachments from a web address. Never pass it one:
  `__tests__/notify/NotifyKitNotifier.test.ts` checks. See `docs/DEVIATIONS.md`.
- The version is pinned. Before changing it, read the new one for network use and new
  Android permissions.
- `progress` (2026-12-16) shows one quiet progress notification on Android as notify-kit's
  foreground service (type `dataSync`, declared in the app's manifest), and takes it down with
  `null`. iOS shows nothing: `holdsInBackground` is false and the work waits off screen.
- Tests use `FakeNotifier`. Scheduled and posted notifications need a phone to be proven.
