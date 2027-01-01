// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState, Linking, Platform } from 'react-native';
import type { AppStateStatus } from 'react-native';
import {
  DataStore,
  MessagePriority,
  OfflineProtocol,
  ProtocolState,
} from '@offline-protocol/mesh-sdk';
import type {
  ConnectionAcceptedEvent,
  ConnectionRequestReceivedEvent,
  ConnectionRequestUndeliverableEvent,
  DataAttachmentReceivedEvent,
  DataAttachmentRequestedEvent,
  DataAttachmentUnavailableEvent,
  DataChangedEvent,
  MessageDeferredEvent,
  MessageRetryingEvent,
  MessageUndeliverableEvent,
  DataDocSizeWarningEvent,
  DataDocUnsyncableEvent,
  DataValue as SdkDataValue,
  DiagnosticEvent,
  GroupCreatedEvent,
  GroupMessageDeliveryReportEvent,
  GroupMemberAddedEvent,
  GroupMemberRemovedEvent,
  GroupMessageReceivedEvent,
  GroupRoleChangedEvent,
  GroupUnauthorizedMembershipChangeEvent,
  IdentityReadyEvent,
  MessageDeliveredEvent,
  MessageFailedEvent,
  MessageReceivedEvent,
  FileProgressEvent,
  FileReceivedEvent,
  MediaResendRequiredEvent,
  MediaSendFailedEvent,
  MediaSentEvent,
  FileReceiveFailedEvent,
  MessageSentEvent,
  NeighborDiscoveredEvent,
  NeighborLostEvent,
  ProtocolConfig,
  ProtocolEvent,
} from '@offline-protocol/mesh-sdk';

import { APP_ID, MAX_CIRCLE_MEMBERS } from '../config';
import type { DataValue } from '../domain/types';
import { startBatteryFeed } from './battery';
import { MeshError, toMeshError } from './MeshError';
import type {
  Address,
  DocNameProbe,
  IncomingChat,
  IncomingDirect,
  MeshDebugEntry,
  MeshDebugInfo,
  MeshEvent,
  MeshService,
  Role,
  CircleId,
  DirectOptions,
  CircleInfo,
  SendPriority,
} from './MeshService';
import { requestMeshPermissions } from './permissions';

const PROFILE = 'default';
const FLUSH_INTERVAL_MS = 500;

/** The SDK's priority for each send priority. */
const PRIORITY: Record<SendPriority, MessagePriority> = {
  high: MessagePriority.High,
  normal: MessagePriority.Medium,
  low: MessagePriority.Low,
};
const DEBUG_DETAIL_CHARS = 200;
const PROBE_SPACE = 'rc-doc-name-probe';
/** The SDK's iOS diagnostics when Bluetooth's state changes, is off, or isn't allowed. */
const BLUETOOTH_STATE =
  /central manager state changed|powered off|unauthorized/i;

export interface OfflineMeshDeps {
  /** Circles in the local `circles` table. Interest must be set for each before start. */
  circleIds(): Promise<CircleId[]>;
  /** Writes an inbound message to SQLite. Resolves false if it was already stored. */
  saveIncomingChat(chat: IncomingChat): Promise<boolean>;
  /** Writes an inbound direct message to SQLite. Resolves false if stored already, or blocked. */
  saveIncomingDirect(direct: IncomingDirect): Promise<boolean>;
}

function protocolConfig(visible: boolean): ProtocolConfig {
  return {
    // Never change this value: the stored identity and the phones already using the app depend on it.
    appLabel: APP_ID,
    profile: PROFILE,
    transports: {
      ble: { enabled: true, visibility: visible ? 'everyone' : 'hidden' },
      // Both are registered here and stay silent until `startSync` (`patches/`): the SDK's core
      // can't add one later that its config left out.
      wifiDirect: { enabled: Platform.OS === 'android', autoAccept: true },
      internet: { enabled: false },
      nostr: { enabled: false },
    },
    dors: { preferOnline: false },
    data: { enabled: true },
    androidNotification: {
      title: 'Stoddle',
      text: 'Listening for your circles nearby',
      channelName: 'Nearby sync',
      channelDescription:
        "Shows while Stoddle listens for your circles' phones nearby",
      stopActionLabel: 'Stop',
    },
  };
}

function toRole(role: string): Role {
  return role.toLowerCase() === 'admin' ? 'admin' : 'member';
}

/** The SDK types this as a string and does not state the unit, so accept seconds, milliseconds or ISO text. */
export function toTimestamp(value: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return Date.parse(value);
  return numeric < 1e11 ? numeric * 1000 : numeric;
}

function fromSdkValue(value: SdkDataValue | null): DataValue | null {
  if (value === null || value.kind === 'null') return null;
  if (value.kind === 'text' || value.kind === 'int' || value.kind === 'bool')
    return value;
  if (value.kind === 'attachment')
    return {
      kind: 'attachment',
      hash: value.hash,
      size: value.size,
      ...(value.mime ? { mime: value.mime } : {}),
    };
  throw new MeshError(
    'UNKNOWN',
    `Unexpected document value of kind ${value.kind}`,
  );
}

export class OfflineMeshService implements MeshService {
  private readonly deps: OfflineMeshDeps;
  private readonly listeners = new Map<string, Set<(e: MeshEvent) => void>>();
  private readonly debugListeners = new Set<(entry: MeshDebugEntry) => void>();
  private readonly flushTimers = new Map<
    string,
    ReturnType<typeof setTimeout>
  >();
  private inbound: Promise<void> = Promise.resolve();

  private protocol: OfflineProtocol | null = null;
  private store: DataStore | null = null;
  private local: Address | null = null;
  private starting: Promise<Address> | null = null;
  private stopBattery: (() => void) | null = null;
  /** Hidden until the reader's saved choice is read, so the phone never announces itself by mistake. */
  private visible = false;
  private syncing = false;
  private appStateAttached = false;
  private attachmentSource:
    | ((circle: CircleId, hash: string) => Promise<string | null>)
    | null = null;

  constructor(deps: OfflineMeshDeps) {
    this.deps = deps;
  }

  start(): Promise<Address> {
    this.starting ??= this.boot().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  /** The startup order here comes from the spec and must not change. */
  private async boot(): Promise<Address> {
    this.attachAppState();
    await this.teardown(); // a destroyed instance is never reused

    try {
      const protocol = new OfflineProtocol(protocolConfig(this.visible));
      const store = new DataStore();
      this.protocol = protocol;
      this.store = store;
      this.register(protocol, store); // synchronously, before any await

      for (const circle of await this.deps.circleIds())
        await store.setInterest(circle, ['*']);

      await protocol.start();
      const address = await protocol.localAddress();
      if (!address)
        throw new MeshError(
          'SESSION_NOT_READY',
          'The mesh started without an address',
        );
      this.local = address;

      this.stopBattery = startBatteryFeed((level, charging) => {
        protocol
          .setBatteryState(level, charging)
          .catch(error => this.report('battery', error));
      });
      return address;
    } catch (error) {
      throw toMeshError(error);
    }
  }

  async startSync(): Promise<Address> {
    // The app's sync check (stores/syncHealth.ts) tries again once access is allowed, for example
    // on coming back from the phone's Settings.
    const access = await requestMeshPermissions();
    if (access !== 'allowed') {
      throw new MeshError('BLUETOOTH_DENIED', `Bluetooth access is ${access}`);
    }
    const address = this.local && this.protocol ? this.local : await this.start();
    // First, so a hidden phone is never announced, not even for a moment.
    await this.call(p =>
      p.setBleVisibility(this.visible ? 'everyone' : 'hidden'),
    );
    this.syncing = true;
    await this.call(p => p.enableTransport('ble'));
    // An extra between Android phones: Bluetooth alone is enough to sync.
    if (Platform.OS === 'android')
      await this.call(p =>
        p.enableTransport('wifiDirect', { enabled: true, autoAccept: true }),
      ).catch(error => this.report('wifiDirect', error));
    return address;
  }

  async setVisible(on: boolean): Promise<void> {
    this.visible = on;
    // With sync off it waits for `startSync`: on iPhone, being shown can start the announcement.
    if (this.syncing && this.protocol)
      await this.call(p => p.setBleVisibility(on ? 'everyone' : 'hidden'));
  }

  async stopSync(): Promise<void> {
    this.syncing = false;
    const protocol = this.protocol;
    if (protocol) {
      if (Platform.OS === 'android')
        await protocol
          .disableTransport('wifiDirect')
          .catch(error => this.report('wifiDirect', error));
      await protocol
        .disableTransport('ble')
        .catch(error => this.report('stopSync', error));
    }
    this.emit({ type: 'sync_stopped' });
  }

  async stop(): Promise<void> {
    this.syncing = false;
    await this.teardown();
    this.local = null;
    this.emit({ type: 'mesh_stopped' });
  }

  async wipe(): Promise<void> {
    const protocol = this.protocol ?? new OfflineProtocol(protocolConfig(this.visible));
    await this.teardown(); // the SDK refuses to wipe under a live instance
    await protocol.wipePersistedState(APP_ID, PROFILE);
    this.local = null;
  }

  address(): Address | null {
    return this.local;
  }

  async isRunning(): Promise<boolean> {
    if (this.starting || !this.protocol) return false;
    const state = await this.protocol.getState().catch(() => null);
    return state === ProtocolState.Running;
  }

  async bluetoothOn(): Promise<boolean | null> {
    // Any instance reaches the same native check; there is none before the first start.
    if (!this.protocol) return null;
    return this.protocol.isBluetoothEnabled().catch(() => null);
  }

  async turnOnBluetooth(): Promise<void> {
    if (Platform.OS !== 'android') return;
    // The SDK shows the system dialog when it holds an Activity, and throws when it doesn't.
    // Android's own request works from any app; its Bluetooth page is the last resort.
    const steps = [
      async () => {
        if (!this.protocol) throw new Error('No mesh instance');
        await this.protocol.requestEnableBluetooth();
      },
      () =>
        Linking.sendIntent('android.bluetooth.adapter.action.REQUEST_ENABLE'),
      () => Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS'),
    ];
    for (const step of steps) {
      try {
        await step();
        return;
      } catch (error) {
        this.report('turnOnBluetooth', error);
      }
    }
  }

  async debugInfo(): Promise<MeshDebugInfo> {
    const protocol = this.requireProtocol();
    const [transports, bleNeighbors] = await Promise.all([
      protocol.getActiveTransports(),
      protocol.getBLePeerCount(),
    ]);
    return { transports, bleNeighbors };
  }

  async probeDocName(doc: string): Promise<DocNameProbe> {
    try {
      const store = this.requireStore();
      // Create first: it also revives the name if an earlier build removed it. Clean up by evicting,
      // which leaves no tombstone, so the probe can run again (removeSpace made the second run fail).
      await store.createDoc(PROBE_SPACE, doc);
      await store.mapSet(PROBE_SPACE, doc, 'probe', 'k', {
        kind: 'text',
        value: 'ok',
      });
      const value = await store.mapGet(PROBE_SPACE, doc, 'probe', 'k');
      await store.deleteDoc(PROBE_SPACE, doc);
      if (value?.kind === 'text' && value.value === 'ok') return { ok: true };
      return { ok: false, error: 'The value did not read back' };
    } catch (error) {
      return { ok: false, error: toMeshError(error).message };
    }
  }

  onDebug(fn: (entry: MeshDebugEntry) => void): () => void {
    this.debugListeners.add(fn);
    return () => this.debugListeners.delete(fn);
  }

  createCircle(name: string): Promise<CircleId> {
    return this.call(async p => (await p.meshCreateGroup(name)).groupId);
  }

  listCircles(): Promise<CircleId[]> {
    return this.call(p => p.meshListGroups());
  }

  circleInfo(circle: CircleId): Promise<CircleInfo | null> {
    return this.call(async p => {
      const info = await p.meshGetGroupInfo(circle);
      return info && { name: info.groupName, members: info.memberIds };
    });
  }

  watchCircle(circle: CircleId): Promise<void> {
    return this.data(s => s.setInterest(circle, ['*']));
  }

  connectTo(
    peer: Address,
    myName: string,
    initialMessage: string,
  ): Promise<void> {
    return this.call(async p => {
      const { keyPackageData: keyPackage } = await p.mlsGetOrCreateKeyPackage();
      await p.sendConnectionRequest({
        recipient: peer,
        senderName: myName,
        initialMessage,
        keyPackage,
      });
    });
  }

  acceptConnection(peer: Address, myName: string): Promise<void> {
    return this.call(async p => {
      const { keyPackageData: keyPackage } = await p.mlsGetOrCreateKeyPackage();
      await p.acceptConnectionRequest({
        recipient: peer,
        accepterName: myName,
        keyPackage,
      });
    });
  }

  declineConnection(peer: Address): Promise<void> {
    return this.call(async p => {
      await p.rejectConnectionRequest({ recipient: peer });
    });
  }

  invite(circle: CircleId, peer: Address): Promise<void> {
    return this.call(async p => {
      const info = await p.meshGetGroupInfo(circle);
      if (info && info.memberIds.length >= MAX_CIRCLE_MEMBERS) {
        throw new MeshError(
          'CIRCLE_FULL',
          `Circles hold at most ${MAX_CIRCLE_MEMBERS} members`,
        );
      }
      await p.meshInviteToGroup(circle, peer);
    });
  }

  remove(circle: CircleId, peer: Address): Promise<void> {
    return this.call(p => p.meshRemoveFromGroup(circle, peer));
  }

  leave(circle: CircleId): Promise<void> {
    return this.call(p => p.meshLeaveGroup(circle));
  }

  setRole(circle: CircleId, peer: Address, role: Role): Promise<void> {
    return this.call(p => p.meshSetMemberRole(circle, peer, role));
  }

  roles(circle: CircleId): Promise<Record<Address, Role>> {
    return this.call(async p => {
      const roles = await p.meshGetGroupRoles(circle);
      return Object.fromEntries(
        Object.entries(roles).map(([address, role]) => [address, toRole(role)]),
      );
    });
  }

  renameCircle(circle: CircleId, name: string): Promise<void> {
    return this.call(p => p.meshRenameGroup(circle, name));
  }

  sendChat(
    circle: CircleId,
    body: string,
    replyTo?: string,
  ): Promise<string[]> {
    return this.call(p =>
      p.meshSendGroupMessage(circle, body, null, replyTo ?? null),
    );
  }

  sendDirect(
    peer: Address,
    body: string,
    { replyTo, priority = 'normal', expiresAt, live }: DirectOptions = {},
  ): Promise<string> {
    return this.call(p =>
      p.sendMessage({
        recipient: peer,
        content: body,
        priority: PRIORITY[priority],
        ...(replyTo && { replyToMsg: replyTo }),
        ...(expiresAt !== undefined && { expiresAtMs: expiresAt }),
        ...(live && { ephemeral: true }),
      }),
    );
  }

  cancelMessage(id: string): Promise<boolean> {
    return this.call(p => p.cancelOutgoingMessage(id));
  }

  sendFile(peer: Address, base64: string, fileName: string): Promise<string> {
    return this.call(p =>
      p.sendFile({ recipient: peer, fileData: base64, fileName }),
    );
  }

  async cancelFile(fileId: string): Promise<void> {
    await this.call(p => p.cancelFileTransfer(fileId));
  }

  block(peer: Address): Promise<void> {
    return this.call(p => p.blockUser(peer));
  }

  unblock(peer: Address): Promise<void> {
    return this.call(p => p.unblockUser(peer));
  }

  attachmentHash(base64: string): Promise<string> {
    return this.data(s => s.attachmentHash(base64));
  }

  fetchAttachmentFrom(
    circle: CircleId,
    holder: Address,
    hash: string,
  ): Promise<void> {
    return this.data(s => s.fetchAttachmentFrom(circle, holder, hash));
  }

  setAttachmentSource(
    source: (circle: CircleId, hash: string) => Promise<string | null>,
  ): void {
    this.attachmentSource = source;
  }

  /** Answers a member's request with the bytes this phone holds, or declines: never silence. */
  private async answerAttachment(
    store: DataStore,
    e: DataAttachmentRequestedEvent,
  ): Promise<void> {
    const bytes = await (
      this.attachmentSource?.(e.space_id, e.hash) ?? Promise.resolve(null)
    ).catch(() => null);
    if (bytes) {
      try {
        await store.provideAttachment(e.space_id, e.peer_id, e.hash, bytes);
        return;
      } catch (error) {
        this.report('attachment', error);
      }
    }
    await store.declineAttachment(e.space_id, e.peer_id, e.hash);
  }

  /** Bytes a member sent: reported only when they hash to what was asked for. */
  private async receiveAttachment(
    store: DataStore,
    e: DataAttachmentReceivedEvent,
  ): Promise<void> {
    if ((await store.attachmentHash(e.data)) !== e.hash) {
      this.emit({
        type: 'attachment_unavailable',
        circle: e.space_id,
        from: e.peer_id,
        hash: e.hash,
        reason: 'hash mismatch',
      });
      return;
    }
    this.emit({
      type: 'attachment_received',
      circle: e.space_id,
      from: e.peer_id,
      hash: e.hash,
      base64: e.data,
    });
  }

  mapSet(
    circle: CircleId,
    doc: string,
    coll: string,
    key: string,
    value: DataValue,
  ): Promise<void> {
    return this.data(s => s.mapSet(circle, doc, coll, key, value));
  }

  mapGet(
    circle: CircleId,
    doc: string,
    coll: string,
    key: string,
  ): Promise<DataValue | null> {
    return this.data(async s =>
      fromSdkValue(await s.mapGet(circle, doc, coll, key)),
    );
  }

  mapDelete(
    circle: CircleId,
    doc: string,
    coll: string,
    key: string,
  ): Promise<void> {
    return this.data(s => s.mapDelete(circle, doc, coll, key));
  }

  docJson(circle: CircleId, doc: string): Promise<unknown> {
    return this.data(s => s.docJson(circle, doc));
  }

  listPush(
    circle: CircleId,
    doc: string,
    coll: string,
    value: DataValue,
  ): Promise<void> {
    return this.data(s => s.listPush(circle, doc, coll, value));
  }

  listDelete(
    circle: CircleId,
    doc: string,
    coll: string,
    index: number,
    count: number,
  ): Promise<void> {
    return this.data(s => s.listDelete(circle, doc, coll, index, count));
  }

  listDocs(circle: CircleId): Promise<string[]> {
    return this.data(s => s.listDocs(circle));
  }

  docSize(circle: CircleId, doc: string): Promise<number> {
    return this.data(s => s.docSize(circle, doc));
  }

  save(circle: CircleId, doc: string): Promise<void> {
    return this.data(s => s.flush(circle, doc));
  }

  flush(circle: CircleId, doc: string, now = false): void {
    const key = `${circle}\u0000${doc}`;
    if (now) {
      const timer = this.flushTimers.get(key);
      if (timer) clearTimeout(timer);
      this.flushTimers.delete(key);
      this.store
        ?.flush(circle, doc)
        .catch(error => this.report('flush', error));
      return;
    }
    if (this.flushTimers.has(key)) return;
    this.flushTimers.set(
      key,
      setTimeout(() => {
        this.flushTimers.delete(key);
        this.store
          ?.flush(circle, doc)
          .catch(error => this.report('flush', error));
      }, FLUSH_INTERVAL_MS),
    );
  }

  on<E extends MeshEvent['type']>(
    type: E,
    fn: (e: Extract<MeshEvent, { type: E }>) => void,
  ): () => void {
    const set = this.listeners.get(type) ?? new Set();
    this.listeners.set(type, set);
    const listener = fn as (e: MeshEvent) => void;
    set.add(listener);
    return () => set.delete(listener);
  }

  private emit(event: MeshEvent): void {
    for (const listener of [...(this.listeners.get(event.type) ?? [])])
      listener(event);
  }

  private register(protocol: OfflineProtocol, store: DataStore): void {
    protocol.on('all', event => this.debug(event));

    protocol.on<IdentityReadyEvent>('identity_ready', e => {
      this.local = e.address;
      this.emit({ type: 'identity_ready', address: e.address });
    });
    // One at a time, in arrival order (2026-12-05): a friend's yes is handled before the loan
    // offer that follows it.
    protocol.on<GroupMessageReceivedEvent>('group_message_received', e => {
      this.inOrder(() => this.receiveChat(e), 'chat');
    });
    // Direct messages (0.10.0): written to storage first, then reported.
    protocol.on<MessageReceivedEvent>('message_received', e => {
      this.inOrder(() => this.receiveDirect(e), 'direct');
    });
    // The SDK holds a message for someone out of range, or gives up on it.
    protocol.on<MessageDeferredEvent>('message_deferred', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'waiting',
      }),
    );
    protocol.on<MessageRetryingEvent>('message_retrying', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'waiting',
      }),
    );
    protocol.on<MessageUndeliverableEvent>('message_undeliverable', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'failed',
      }),
    );

    protocol.on<MessageSentEvent>('message_sent', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'sent',
      }),
    );
    protocol.on<MessageDeliveredEvent>('message_delivered', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'delivered',
      }),
    );
    protocol.on<MessageFailedEvent>('message_failed', e =>
      this.emit({
        type: 'chat_status',
        messageId: e.message_id,
        status: 'failed',
      }),
    );
    // A circle message reached at least one member (2026-12-05).
    protocol.on<GroupMessageDeliveryReportEvent>(
      'group_message_delivery_report',
      e => {
        if (e.delivered.length > 0)
          this.emit({
            type: 'chat_status',
            messageId: e.message_id,
            status: 'delivered',
          });
      },
    );

    protocol.on<DataChangedEvent>('data_changed', e =>
      this.emit({ type: 'doc_changed', circle: e.space_id, doc: e.doc_id }),
    );
    protocol.on<DataDocSizeWarningEvent>('data_doc_size_warning', e =>
      this.emit({
        type: 'doc_too_big',
        circle: e.space_id,
        doc: e.doc_id,
        stopped: false,
      }),
    );
    protocol.on<DataDocUnsyncableEvent>('data_doc_unsyncable', e =>
      this.emit({
        type: 'doc_too_big',
        circle: e.space_id,
        doc: e.doc_id,
        stopped: true,
      }),
    );
    // Circle covers (2026-12-05): every request is answered, with the bytes or a decline.
    protocol.on<DataAttachmentRequestedEvent>(
      'data_attachment_requested',
      e => {
        this.answerAttachment(store, e).catch(error =>
          this.report('attachment', error),
        );
      },
    );
    protocol.on<DataAttachmentReceivedEvent>('data_attachment_received', e => {
      this.receiveAttachment(store, e).catch(error =>
        this.report('attachment', error),
      );
    });
    protocol.on<DataAttachmentUnavailableEvent>(
      'data_attachment_unavailable',
      e =>
        this.emit({
          type: 'attachment_unavailable',
          circle: e.space_id,
          from: e.peer_id,
          hash: e.hash,
          reason: e.reason,
        }),
    );

    protocol.on<GroupCreatedEvent>('group_created', e =>
      this.emit({ type: 'circle_created', circle: e.group_id, name: e.name }),
    );
    protocol.on<GroupMemberAddedEvent>('group_member_added', e =>
      this.emit({
        type: 'member_added',
        circle: e.group_id,
        address: e.user_id,
        circleName: e.group_name,
      }),
    );
    protocol.on<GroupMemberRemovedEvent>('group_member_removed', e =>
      this.emit({
        type: 'member_removed',
        circle: e.group_id,
        address: e.user_id,
      }),
    );
    protocol.on<GroupRoleChangedEvent>('group_role_changed', e =>
      this.emit({
        type: 'role_changed',
        circle: e.group_id,
        address: e.user_id,
        role: toRole(e.new_role),
      }),
    );
    protocol.on<GroupUnauthorizedMembershipChangeEvent>(
      'group_unauthorized_membership_change',
      e =>
        this.emit({
          type: 'membership_alarm',
          circle: e.group_id,
          actor: e.committer,
        }),
    );

    protocol.on<NeighborDiscoveredEvent>('neighbor_discovered', e =>
      this.emit({ type: 'neighbor_seen', address: e.peer_id }),
    );
    protocol.on<NeighborLostEvent>('neighbor_lost', e =>
      this.emit({ type: 'neighbor_lost', address: e.peer_id }),
    );

    protocol.on<ConnectionRequestReceivedEvent>(
      'connection_request_received',
      e => {
        this.importKeyPackage(protocol, e.sender, e.key_package).then(() =>
          this.emit({
            type: 'connection_request',
            from: e.sender,
            name: e.sender_name,
            initialMessage: e.initial_message ?? null,
          }),
        );
      },
    );
    protocol.on<ConnectionAcceptedEvent>('connection_accepted', e => {
      // Imported first, because the invite that follows needs this peer's key package.
      this.importKeyPackage(protocol, e.accepted_by, e.key_package).then(() =>
        this.emit({
          type: 'connection_accepted',
          peer: e.accepted_by,
          name: e.accepted_by_name,
        }),
      );
    });

    // A status, not a final failure: the SDK may still deliver the request when the peer is back.
    protocol.on<ConnectionRequestUndeliverableEvent>(
      'connection_request_undeliverable',
      e => this.emit({ type: 'connection_undeliverable', peer: e.recipient }),
    );

    // Files (lending): what goes with a lent book. `file_received` is acknowledged before it fires,
    // so it is registered here with the rest, before start.
    protocol.on<FileProgressEvent>('file_progress', e =>
      this.emit({
        type: 'file_progress',
        fileId: e.file_id,
        percentage: e.percentage,
      }),
    );
    protocol.on<MediaSentEvent>('media_sent', e =>
      this.emit({
        type: 'file_sent',
        fileId: e.file_id,
        recipient: e.recipient,
      }),
    );
    protocol.on<MediaSendFailedEvent>('media_send_failed', e =>
      this.emit({
        type: 'file_send_failed',
        fileId: e.file_id,
        recipient: e.recipient,
        reason: e.reason,
      }),
    );
    protocol.on<MediaResendRequiredEvent>('media_resend_required', e =>
      this.emit({
        type: 'file_resend',
        fileId: e.file_id,
        recipient: e.recipient,
        fileName: e.file_name,
      }),
    );
    protocol.on<FileReceivedEvent>('file_received', e =>
      this.emit({
        type: 'file_received',
        fileId: e.file_id,
        sender: e.sender,
        fileName: e.file_name,
        base64: e.file_data,
      }),
    );
    protocol.on<FileReceiveFailedEvent>('file_receive_failed', e =>
      this.emit({
        type: 'file_receive_failed',
        fileId: e.file_id,
        sender: e.sender,
        fileName: e.file_name,
        reason: e.reason,
      }),
    );

    protocol.on('mesh_stopped_by_user', () =>
      this.emit({ type: 'mesh_stopped', byReader: true }),
    );
    // iOS reports Bluetooth's state only as diagnostics; Android has none, and the app polls.
    protocol.on<DiagnosticEvent>('diagnostic', e => {
      if (BLUETOOTH_STATE.test(e.message))
        this.emit({ type: 'bluetooth_changed' });
    });
  }

  private async importKeyPackage(
    protocol: OfflineProtocol,
    peer: Address,
    keyPackage?: number[],
  ): Promise<void> {
    if (!keyPackage?.length) return;
    await protocol
      .mlsImportKeyPackage(peer, keyPackage)
      .catch(error => this.report('key_package', error));
  }

  /** Runs incoming work one item at a time, in the order it arrived. */
  private inOrder(work: () => Promise<void>, where: string): void {
    this.inbound = this.inbound
      .then(work)
      .catch(error => this.report(where, error));
  }

  /** Persists first, as for circle chat. */
  private async receiveDirect(e: MessageReceivedEvent): Promise<void> {
    const direct: IncomingDirect = {
      messageId: e.message_id,
      sender: e.sender,
      body: e.content,
      replyTo: e.reply_to_msg,
      ts: toTimestamp(String(e.timestamp)),
    };
    if (await this.deps.saveIncomingDirect(direct))
      this.emit({ type: 'direct_received', ...direct });
  }

  /** Persists first, so a message the SDK has already acknowledged cannot be lost. */
  private async receiveChat(e: GroupMessageReceivedEvent): Promise<void> {
    const chat: IncomingChat = {
      messageId: e.message_id,
      circle: e.group_id,
      sender: e.sender,
      body: e.content,
      replyTo: e.reply_to_msg,
      ts: toTimestamp(e.timestamp),
      lamport: null,
    };
    if (await this.deps.saveIncomingChat(chat))
      this.emit({ type: 'chat_received', ...chat });
  }

  private attachAppState(): void {
    if (this.appStateAttached) return;
    this.appStateAttached = true;
    AppState.addEventListener('change', status => this.onAppState(status));
  }

  /** Restarting a stopped mesh on return is the app's sync check's job (stores/syncHealth.ts). */
  private onAppState(status: AppStateStatus): void {
    if (status === 'background') this.flushEverything();
  }

  private flushEverything(): void {
    for (const timer of this.flushTimers.values()) clearTimeout(timer);
    this.flushTimers.clear();
    this.store?.flushAll().catch(error => this.report('flush', error));
  }

  private async teardown(): Promise<void> {
    for (const timer of this.flushTimers.values()) clearTimeout(timer);
    this.flushTimers.clear();
    this.stopBattery?.();
    this.stopBattery = null;
    const protocol = this.protocol;
    this.protocol = null;
    this.store = null;
    if (!protocol) return;
    await protocol.stop().catch(error => this.report('stop', error));
    await protocol.destroy().catch(error => this.report('destroy', error));
  }

  private requireProtocol(): OfflineProtocol {
    if (!this.protocol)
      throw new MeshError('SESSION_NOT_READY', 'The mesh is not running');
    return this.protocol;
  }

  private requireStore(): DataStore {
    if (!this.store)
      throw new MeshError('SESSION_NOT_READY', 'The mesh is not running');
    return this.store;
  }

  private async call<T>(
    action: (protocol: OfflineProtocol) => Promise<T>,
  ): Promise<T> {
    try {
      return await action(this.requireProtocol());
    } catch (error) {
      throw toMeshError(error);
    }
  }

  private async data<T>(action: (store: DataStore) => Promise<T>): Promise<T> {
    try {
      return await action(this.requireStore());
    } catch (error) {
      throw toMeshError(error);
    }
  }

  private debug(event: ProtocolEvent): void {
    if (this.debugListeners.size === 0) return;
    this.publishDebug(
      event.type,
      JSON.stringify(event).slice(0, DEBUG_DETAIL_CHARS),
    );
  }

  private report(where: string, error: unknown): void {
    this.publishDebug(`error.${where}`, toMeshError(error).message);
  }

  private publishDebug(type: string, detail: string): void {
    const entry = { at: Date.now(), type, detail };
    for (const listener of this.debugListeners) listener(entry);
  }
}
