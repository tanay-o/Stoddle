# src/mesh

The only folder that imports `@offline-protocol/mesh-sdk`. Everything else uses the `MeshService`
interface in `MeshService.ts`.

## Files

- `MeshService.ts`: the interface and the `MeshEvent` union the app listens to (`chat_received`,
  `direct_received`, `chat_status`, `doc_changed`, `neighbor_seen`, …).
- `OfflineMeshService.ts`: the real service over the SDK. Registers every SDK listener before
  `start()`, persists inbound messages through its `deps` (`saveIncomingChat`, `saveIncomingDirect`)
  **before** emitting them, and keeps internet and Nostr off. Never call `enableTelemetry`.
- `start()` opens the mesh with its radios off: address, circle docs and waiting messages work, and
  nothing is asked for or sent. `startSync()` asks for Bluetooth access and turns the radios on;
  `stopSync()` turns them off (2026-12-28). The SDK's own `start()` would turn them on, so `patches/`
  holds them back; `__tests__/mesh/strangerDevices.test.ts` fails when an update drops that.
- `FakeMeshService.ts`: an in-memory network of fake phones (`FakeMeshNetwork.createDevice`) with
  partitions and healing. Used on simulators and in every store test.
- `sendDirect` takes `replyTo`, `priority`, `expiresAt` (a copy still waiting is dropped then) and
  `live` (once, to a phone in range, never queued). `cancelMessage` drops one still held here; it
  can't recall a copy that has left (2026-12-28).
- Files (lending, 2026-12-02): `sendFile`/`cancelFile` and the `file_*` events carry what goes with a
  lent book to one nearby friend (1.2: more than its cover). `file_received` is not persisted by the
  service, and `file_sent` doesn't mean it was saved: `stores/loanFiles.ts` writes files down, sends
  them one at a time and waits for the other phone to list them.
- Health (2026-12-03): `isRunning`, `bluetoothOn` (null before the first start) and `turnOnBluetooth`
  (Android: the SDK's dialog, then Android's own request, then its Bluetooth page), and the
  `bluetooth_changed` event from iOS's Bluetooth diagnostics. The service doesn't restart itself on
  return: `stores/syncHealth.ts` owns that. The fake's `setBluetooth`, `failNextStart` and `stall`
  drive it in tests.
- `permissions.ts`: states are allowed, askable, blocked (only the phone's Settings can change it) or
  unavailable; `requestPermission(kind)` asks one kind again. `MeshError.ts`, `battery.ts`.

## Changing the mesh

1. Read the SDK's types in `node_modules/@offline-protocol/mesh-sdk/src/types.ts` and `index.ts`
   (and the offline-protocol skill) first. SDK types win; record disagreements in `docs/DEVIATIONS.md`.
2. Add the method or event to `MeshService.ts`, then implement it in **both** services.
3. Test the real service against the mocked SDK in `__tests__/mesh/OfflineMeshService.test.ts` and the
   fake in `__tests__/mesh/FakeMeshService.test.ts`.
4. Bluetooth needs two physical phones: add a two-phone check to the pull request and never claim it works
   without a device run.
