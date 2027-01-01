// SPDX-License-Identifier: AGPL-3.0-or-later
import type { DataValue } from '../domain/types';

export type Address = string; // off1...
export type CircleId = string; // MLS group id, also the data space id
export type Role = 'admin' | 'member';
export type SendPriority = 'high' | 'normal' | 'low';
/** `waiting`: not sent yet, because nobody it's for is in range; the SDK keeps it. */
export interface DirectOptions {
  /** The SDK's id of the message this one answers. */
  replyTo?: string;
  /**
   * `high` for what a reader is waiting on (a message, a friend or loan answer), `low` for
   * background syncs (resends, progress); `normal` by default (2026-12-05).
   */
  priority?: SendPriority;
  /** When it stops being worth delivering, in ms: a copy still waiting is then dropped. */
  expiresAt?: number;
  /**
   * Sent once to a phone in range, never queued or said again: for news the next one replaces.
   * Rejects when there is no link. Never with `replyTo` or `expiresAt`, which the SDK refuses.
   */
  live?: boolean;
}

export type ChatStatus = 'sent' | 'delivered' | 'failed' | 'waiting';

export type MeshEvent =
  | { type: 'identity_ready'; address: Address }
  | {
      type: 'chat_received';
      messageId: string;
      circle: CircleId;
      sender: Address;
      body: string;
      replyTo?: string;
      ts: number;
      lamport: number | null;
    }
  /**
   * A message sent to you alone (0.10.0): from anyone nearby, circle or not. The SDK sends it
   * end-to-end encrypted, waiting until both phones have exchanged keys.
   */
  | {
      type: 'direct_received';
      messageId: string;
      sender: Address;
      body: string;
      replyTo?: string;
      ts: number;
    }
  /** A circle message's or a direct message's progress, by the SDK's id. */
  | { type: 'chat_status'; messageId: string; status: ChatStatus }
  | { type: 'doc_changed'; circle: CircleId; doc: string }
  /**
   * A circle doc is near the SDK's size cap (`stopped` false), or past it and no longer syncs
   * (`stopped` true).
   */
  | { type: 'doc_too_big'; circle: CircleId; doc: string; stopped: boolean }
  | { type: 'member_added'; circle: CircleId; address: Address; circleName?: string }
  | { type: 'member_removed'; circle: CircleId; address: Address }
  | { type: 'role_changed'; circle: CircleId; address: Address; role: Role }
  | { type: 'circle_created'; circle: CircleId; name: string }
  | { type: 'neighbor_seen'; address: Address }
  | { type: 'neighbor_lost'; address: Address }
  | { type: 'connection_request'; from: Address; name: string; initialMessage: string | null }
  | { type: 'connection_accepted'; peer: Address; name: string }
  /** A connection request has not reached the other phone yet. The SDK keeps trying. */
  | { type: 'connection_undeliverable'; peer: Address }
  | { type: 'membership_alarm'; circle: CircleId; actor: Address }
  /** A file this phone is sending (lending's cover), by the id `sendFile` gave. */
  | { type: 'file_progress'; fileId: string; percentage: number }
  /** The SDK has handed all of it over. The other app may still not have saved it. */
  | { type: 'file_sent'; fileId: string; recipient: Address }
  | { type: 'file_send_failed'; fileId: string; recipient: Address; reason: string }
  /** The SDK no longer holds a file it was still sending (the app was closed): send it again. */
  | { type: 'file_resend'; fileId: string; recipient: Address; fileName: string }
  /** A file sent to this phone alone; `base64` holds its bytes. */
  | { type: 'file_received'; fileId: string; sender: Address; fileName: string; base64: string }
  | { type: 'file_receive_failed'; fileId: string; sender: Address; fileName: string; reason: string }
  /** A circle member's answer to `fetchAttachmentFrom`: the bytes, checked against their hash. */
  | { type: 'attachment_received'; circle: CircleId; from: Address; hash: string; base64: string }
  /** That member doesn't hold the bytes, or couldn't be reached. */
  | { type: 'attachment_unavailable'; circle: CircleId; from: Address; hash: string; reason: string }
  /** `byReader`: stopped from Android's notification, not by the app. */
  | { type: 'mesh_stopped'; byReader?: true }
  /** The radios went off and the mesh stayed open: nobody is near any more. */
  | { type: 'sync_stopped' }
  /** The phone's Bluetooth may have changed (iOS says so); read `bluetoothOn` again. */
  | { type: 'bluetooth_changed' };

export type IncomingChat = Omit<Extract<MeshEvent, { type: 'chat_received' }>, 'type'>;
export type IncomingDirect = Omit<Extract<MeshEvent, { type: 'direct_received' }>, 'type'>;

export interface CircleInfo {
  name: string;
  members: Address[];
}

export interface MeshDebugInfo {
  transports: string[];
  bleNeighbors: number;
}

export interface MeshDebugEntry {
  at: number;
  type: string;
  detail: string;
}

export type DocNameProbe = { ok: true } | { ok: false; error: string };

export interface MeshService {
  /**
   * Opens the mesh with every radio off and asks for nothing (2026-12-28): the address, circle docs
   * and waiting messages work, and nothing is sent. Resolves with localAddress().
   */
  start(): Promise<Address>;
  stop(): Promise<void>;
  /**
   * Turns the radios on, asking for Bluetooth access first, and opens the mesh when it isn't. Only
   * for a reader who tapped Start sync. Throws BLUETOOTH_DENIED when access is refused.
   */
  startSync(): Promise<Address>;
  /** Turns the radios off; the mesh stays open. */
  stopSync(): Promise<void>;
  /**
   * Whether other phones can find this one (Visible nearby). Hidden until told otherwise, also before
   * the radios start. A hidden phone still looks for others, and two hidden phones never meet.
   */
  setVisible(on: boolean): Promise<void>;
  address(): Address | null;
  wipe(): Promise<void>; // stops the mesh and erases this phone's identity

  // health
  /** Whether the SDK reports the mesh running now. */
  isRunning(): Promise<boolean>;
  /** The Bluetooth radio, or null when the phone can't say (before the mesh first starts). */
  bluetoothOn(): Promise<boolean | null>;
  /** Android: shows the phone's "Turn on Bluetooth?" dialog, or its Bluetooth settings. iOS: nothing. */
  turnOnBluetooth(): Promise<void>;

  // dev builds only
  debugInfo(): Promise<MeshDebugInfo>;
  probeDocName(doc: string): Promise<DocNameProbe>;
  onDebug(fn: (entry: MeshDebugEntry) => void): () => void;

  // circles
  createCircle(name: string): Promise<CircleId>;
  listCircles(): Promise<CircleId[]>;
  circleInfo(circle: CircleId): Promise<CircleInfo | null>;
  watchCircle(circle: CircleId): Promise<void>; // replicate a circle added while the mesh is running
  connectTo(peer: Address, myName: string, initialMessage: string): Promise<void>;
  acceptConnection(peer: Address, myName: string): Promise<void>;
  declineConnection(peer: Address): Promise<void>;
  invite(circle: CircleId, peer: Address): Promise<void>;
  remove(circle: CircleId, peer: Address): Promise<void>;
  leave(circle: CircleId): Promise<void>;
  setRole(circle: CircleId, peer: Address, role: Role): Promise<void>;
  roles(circle: CircleId): Promise<Record<Address, Role>>;
  renameCircle(circle: CircleId, name: string): Promise<void>;

  // chat
  sendChat(circle: CircleId, body: string, replyTo?: string): Promise<string[]>;
  /** Sends a message to one person; resolves with the SDK's id for its `chat_status`. */
  sendDirect(peer: Address, body: string, options?: DirectOptions): Promise<string>;
  /**
   * Drops a message this phone still holds, by the SDK's id. False when it holds none (it arrived,
   * or ran out). True is no promise: a copy that had already left can still arrive.
   */
  cancelMessage(id: string): Promise<boolean>;
  /** Their direct messages stop reaching this phone, until unblocked. */
  block(peer: Address): Promise<void>;
  unblock(peer: Address): Promise<void>;

  // files (lending, 2026-12-02): a small file to one nearby person
  /** Sends base64 bytes; resolves with the file's id for `file_progress`. */
  sendFile(peer: Address, base64: string, fileName: string): Promise<string>;
  cancelFile(fileId: string): Promise<void>;

  // attachments (2026-12-05): circle covers, whose bytes never enter a doc
  /** The SDK's address for some bytes: lowercase hex SHA-256. */
  attachmentHash(base64: string): Promise<string>;
  /**
   * Asks one circle member for the bytes behind a hash; the answer comes as `attachment_received`
   * or `attachment_unavailable`. The SDK doesn't try other members: the caller does.
   */
  fetchAttachmentFrom(circle: CircleId, holder: Address, hash: string): Promise<void>;
  /**
   * Where answers to members' requests come from: the bytes as base64, or null to decline. Every
   * request is answered either way.
   */
  setAttachmentSource(source: (circle: CircleId, hash: string) => Promise<string | null>): void;

  // replicated documents (thin wrappers over DataStore)
  mapSet(circle: CircleId, doc: string, coll: string, key: string, value: DataValue): Promise<void>;
  mapGet(circle: CircleId, doc: string, coll: string, key: string): Promise<DataValue | null>;
  mapDelete(circle: CircleId, doc: string, coll: string, key: string): Promise<void>;
  docJson(circle: CircleId, doc: string): Promise<unknown>;
  listPush(circle: CircleId, doc: string, coll: string, value: DataValue): Promise<void>;
  listDelete(circle: CircleId, doc: string, coll: string, index: number, count: number): Promise<void>;
  listDocs(circle: CircleId): Promise<string[]>;
  /** A document's compacted size in bytes, about what a new member is sent (2026-12-30). */
  docSize(circle: CircleId, doc: string): Promise<number>;
  /**
   * Sends a doc's changes. Batched by default (a burst of writes goes once); `now` sends at once,
   * for a single change the reader made, so it isn't lost if the app is closed straight after.
   */
  flush(circle: CircleId, doc: string, now?: boolean): void;
  /** As `flush` at once, resolving when the changes are saved on this phone (2026-12-30). */
  save(circle: CircleId, doc: string): Promise<void>;

  on<E extends MeshEvent['type']>(type: E, fn: (e: Extract<MeshEvent, { type: E }>) => void): () => void;
}
