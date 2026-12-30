// SPDX-License-Identifier: AGPL-3.0-or-later
import { MAX_CIRCLE_MEMBERS } from '../config';
import { DOC_WHOLE_BYTES } from '../domain/docSizes';
import type { DataValue } from '../domain/types';
import { MeshError } from './MeshError';
import type { MeshErrorCode } from './MeshError';
import type {
  Address,
  DocNameProbe,
  MeshDebugEntry,
  IncomingChat,
  IncomingDirect,
  MeshDebugInfo,
  MeshEvent,
  MeshService,
  Role,
  CircleId,
  CircleInfo,
  DirectOptions,
} from './MeshService';

interface Stamp {
  clock: number;
  writer: Address;
}

interface MapEntry {
  stamp: Stamp;
  value: DataValue | null; // null is a delete
}

type Collection =
  | { kind: 'map'; entries: Map<string, MapEntry> }
  | { kind: 'list'; stamp: Stamp; items: DataValue[] };

type Doc = Map<string, Collection>;

interface Circle {
  name: string;
  roles: Map<Address, Role>;
}

const newer = (a: Stamp, b: Stamp): boolean =>
  a.clock > b.clock || (a.clock === b.clock && a.writer > b.writer);

function cloneCollection(collection: Collection): Collection {
  return collection.kind === 'map'
    ? { kind: 'map', entries: new Map(collection.entries) }
    : { kind: 'list', stamp: collection.stamp, items: [...collection.items] };
}

function cloneDoc(doc: Doc): Doc {
  return new Map([...doc].map(([name, collection]) => [name, cloneCollection(collection)]));
}

/** Merges `source` into `target`, last write wins. Returns whether `target` changed. */
function mergeDoc(target: Doc, source: Doc): boolean {
  let changed = false;
  for (const [name, incoming] of source) {
    const existing = target.get(name);
    if (!existing || existing.kind !== incoming.kind) {
      target.set(name, cloneCollection(incoming));
      changed = true;
    } else if (existing.kind === 'list' && incoming.kind === 'list') {
      if (newer(incoming.stamp, existing.stamp)) {
        target.set(name, cloneCollection(incoming));
        changed = true;
      }
    } else if (existing.kind === 'map' && incoming.kind === 'map') {
      for (const [key, entry] of incoming.entries) {
        const current = existing.entries.get(key);
        if (!current || newer(entry.stamp, current.stamp)) {
          existing.entries.set(key, entry);
          changed = true;
        }
      }
    }
  }
  return changed;
}

/** What a document holds now, as plain JSON. */
function plainJson(doc: Doc | undefined): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [name, collection] of doc ?? []) {
    if (collection.kind === 'list') {
      result[name] = [...collection.items];
    } else {
      const live = [...collection.entries].filter(([, entry]) => entry.value !== null);
      result[name] = Object.fromEntries(live.map(([key, entry]) => [key, entry.value]));
    }
  }
  return result;
}

/** Its JSON's length: more than the SDK's packed size, so a test meets the limit sooner. */
const docBytes = (doc: Doc | undefined): number => JSON.stringify(plainJson(doc)).length;

function maxClock(doc: Doc): number {
  let max = 0;
  for (const collection of doc.values()) {
    if (collection.kind === 'list') max = Math.max(max, collection.stamp.clock);
    else for (const entry of collection.entries.values()) max = Math.max(max, entry.stamp.clock);
  }
  return max;
}

type Delivery = (target: FakeMeshService) => void;

/** Something held until its phone is in range. `id` and `expiresAt` are a direct message's. */
interface Waiting {
  from: Address;
  delivery: Delivery;
  id?: string;
  expiresAt?: number;
}

/** A stand-in for the SDK's SHA-256: 64 lowercase hex characters, the same for the same bytes. */
/* eslint-disable no-bitwise -- a hash is bit arithmetic */
export function fakeHash(text: string): string {
  let out = '';
  for (let seed = 0; seed < 8; seed++) {
    let h = 0x811c9dc5 ^ seed;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    out += h.toString(16).padStart(8, '0');
  }
  return out;
}
/* eslint-enable no-bitwise */

/** Several simulated phones in one process. Phones in the same partition group can reach each other. */
export class FakeMeshNetwork {
  readonly now: () => number;
  private readonly devices = new Map<Address, FakeMeshService>();
  private readonly groups = new Map<Address, number>();
  private readonly queues = new Map<Address, Waiting[]>();

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  device(address: Address): FakeMeshService | undefined {
    return this.devices.get(address);
  }

  createDevice(address: Address): FakeMeshService {
    const device = new FakeMeshService(this, address);
    this.devices.set(address, device);
    return device;
  }

  /** Splits phones into groups that cannot reach each other. Unlisted phones form their own group. */
  partition(...groups: Address[][]): void {
    this.applyTopology(() => {
      this.groups.clear();
      groups.forEach((group, index) => {
        for (const address of group) this.groups.set(address, index + 1);
      });
    });
  }

  heal(): void {
    this.applyTopology(() => this.groups.clear());
  }

  /** Runs a change to who can reach whom, then announces neighbours and catches phones up. */
  applyTopology(change: () => void): void {
    const before = this.reachablePairs();
    change();
    const after = this.reachablePairs();
    for (const pair of before) if (!after.has(pair)) this.announce(pair, 'neighbor_lost');
    for (const pair of after) if (!before.has(pair)) this.announce(pair, 'neighbor_seen');
    this.catchUp();
  }

  reachable(a: FakeMeshService, b: FakeMeshService): boolean {
    return (
      a !== b &&
      a.running &&
      b.running &&
      a.radio &&
      b.radio &&
      (a.visible || b.visible) &&
      (this.groups.get(a.id) ?? 0) === (this.groups.get(b.id) ?? 0)
    );
  }

  /** Delivers now if the phones can reach each other, otherwise queues until they can. */
  send(from: Address, to: Address, delivery: Delivery, message: Pick<Waiting, 'id' | 'expiresAt'> = {}): void {
    const sender = this.devices.get(from);
    const target = this.devices.get(to);
    if (sender && target && this.reachable(sender, target)) {
      delivery(target);
      return;
    }
    const queue = this.queues.get(to) ?? [];
    queue.push({ from, delivery, ...message });
    this.queues.set(to, queue);
  }

  /** Whether `from` can reach `to` now. */
  linked(from: Address, to: Address): boolean {
    const sender = this.devices.get(from);
    const target = this.devices.get(to);
    return !!sender && !!target && this.reachable(sender, target);
  }

  /** Takes a message out of the queues. False when it isn't in one. */
  drop(from: Address, id: string): boolean {
    for (const [to, queue] of this.queues) {
      const kept = queue.filter((w) => w.from !== from || w.id !== id);
      if (kept.length === queue.length) continue;
      this.queues.set(to, kept);
      return true;
    }
    return false;
  }

  replicate(source: FakeMeshService, circle: CircleId, docName: string): void {
    const doc = source.published.get(circle)?.get(docName);
    if (!doc) return;
    for (const target of this.devices.values()) {
      if (this.reachable(source, target)) this.carry(source, target, circle, docName, doc);
    }
  }

  exchange(a: FakeMeshService, b: FakeMeshService): void {
    this.sendPublished(a, b);
    this.sendPublished(b, a);
  }

  private sendPublished(source: FakeMeshService, target: FakeMeshService): void {
    for (const [circle, docs] of source.published) {
      for (const [name, doc] of docs) this.carry(source, target, circle, name, doc);
    }
  }

  /**
   * Like the SDK in a circle: a phone that has the document gets what changed, but one that has
   * none of it can be sent the whole only up to 32 KiB (step 12).
   */
  private carry(source: FakeMeshService, target: FakeMeshService, circle: CircleId, name: string, doc: Doc): void {
    if (!target.holdsDoc(circle, name) && docBytes(doc) > DOC_WHOLE_BYTES) {
      source.emit({ type: 'doc_too_big', circle, doc: name, stopped: true });
      return;
    }
    target.receiveDoc(circle, name, doc);
  }

  private reachablePairs(): Set<string> {
    const pairs = new Set<string>();
    for (const a of this.devices.values()) {
      for (const b of this.devices.values()) {
        if (a.id < b.id && this.reachable(a, b)) pairs.add(`${a.id}\n${b.id}`);
      }
    }
    return pairs;
  }

  private announce(pair: string, type: 'neighbor_seen' | 'neighbor_lost'): void {
    const [first = '', second = ''] = pair.split('\n');
    this.devices.get(first)?.emit({ type, address: second });
    this.devices.get(second)?.emit({ type, address: first });
  }

  private catchUp(): void {
    for (const [to, queue] of [...this.queues]) {
      this.queues.delete(to);
      for (const { from, delivery, id, expiresAt } of queue) {
        if (expiresAt !== undefined && expiresAt <= this.now()) continue;
        this.send(from, to, delivery, { id, expiresAt });
      }
    }
    const devices = [...this.devices.values()];
    devices.forEach((a, index) => {
      for (const b of devices.slice(index + 1)) {
        if (this.reachable(a, b)) this.exchange(a, b);
      }
    });
  }
}

/** A simulated phone. Fields not on `MeshService` are internal to the fake. */
export class FakeMeshService implements MeshService {
  readonly id: Address;
  running = false;
  /** The radios, which only `startSync` turns on. */
  radio = false;
  readonly published = new Map<CircleId, Map<string, Doc>>();

  private readonly network: FakeMeshNetwork;
  private readonly circles = new Map<CircleId, Circle>();
  private readonly docs = new Map<CircleId, Map<string, Doc>>();
  private readonly listeners = new Map<string, Set<(e: MeshEvent) => void>>();
  private started = false;
  private clock = 0;
  private counter = 0;
  private chatSink: ((chat: IncomingChat) => Promise<boolean>) | null = null;
  private directSink: ((direct: IncomingDirect) => Promise<boolean>) | null = null;
  private readonly blocked = new Set<Address>();
  private attachmentSource: ((circle: CircleId, hash: string) => Promise<string | null>) | null = null;

  constructor(network: FakeMeshNetwork, id: Address) {
    this.network = network;
    this.id = id;
  }

  /** Persists inbound chat before it is emitted, as the real service does. */
  setChatSink(sink: (chat: IncomingChat) => Promise<boolean>): void {
    this.chatSink = sink;
  }

  /** Persists inbound direct messages before they are emitted, as the real service does. */
  setDirectSink(sink: (direct: IncomingDirect) => Promise<boolean>): void {
    this.directSink = sink;
  }

  /** Delivers a direct message to this phone, unless its sender is blocked. */
  receiveDirect(direct: IncomingDirect): void {
    if (this.blocked.has(direct.sender)) return;
    if (!this.directSink) {
      this.emit({ type: 'direct_received', ...direct });
      return;
    }
    this.directSink(direct).then((isNew) => {
      if (isNew) this.emit({ type: 'direct_received', ...direct });
    });
  }

  /** Delivers a chat message to this phone. */
  receiveChat(chat: IncomingChat): void {
    if (!this.chatSink) {
      this.emit({ type: 'chat_received', ...chat });
      return;
    }
    this.chatSink(chat).then((isNew) => {
      if (isNew) this.emit({ type: 'chat_received', ...chat });
    });
  }

  async start(): Promise<Address> {
    if (this.failure) {
      const code = this.failure;
      this.failure = null;
      throw new MeshError(code, `Fake start failed: ${code}`);
    }
    this.started = true;
    this.emit({ type: 'identity_ready', address: this.id });
    this.network.applyTopology(() => {
      this.running = true;
    });
    return this.id;
  }

  async startSync(): Promise<Address> {
    if (this.syncFailure) {
      const code = this.syncFailure;
      this.syncFailure = null;
      throw new MeshError(code, `Fake sync failed: ${code}`);
    }
    if (!this.running) await this.start();
    this.network.applyTopology(() => {
      this.radio = true;
    });
    return this.id;
  }

  /** Found by others, unlike the real service, until a test or the app hides it. */
  visible = true;

  async setVisible(on: boolean): Promise<void> {
    this.network.applyTopology(() => {
      this.visible = on;
    });
  }

  async stopSync(): Promise<void> {
    this.network.applyTopology(() => {
      this.radio = false;
    });
    this.emit({ type: 'sync_stopped' });
  }

  async stop(): Promise<void> {
    this.network.applyTopology(() => {
      this.running = false;
      this.radio = false;
    });
    this.emit({ type: 'mesh_stopped' });
  }

  address(): Address | null {
    return this.started ? this.id : null;
  }

  async wipe(): Promise<void> {
    await this.stop();
    this.started = false;
    this.circles.clear();
    this.docs.clear();
    this.published.clear();
  }

  /** Tests: the radio's state, as `bluetoothOn` reports it. */
  bluetooth: boolean | null = true;
  /** Tests: the next `start` fails with this code. */
  private failure: MeshErrorCode | null = null;
  private syncFailure: MeshErrorCode | null = null;

  /** Tests: switch the phone's Bluetooth, as iOS would report it. */
  setBluetooth(on: boolean | null): void {
    this.bluetooth = on;
    this.emit({ type: 'bluetooth_changed' });
  }

  /** Tests: the next start throws, as the SDK would. */
  failNextStart(code: MeshErrorCode = 'UNKNOWN'): void {
    this.failure = code;
  }

  /** Tests: the next `startSync` throws, as with Bluetooth refused. */
  failNextSync(code: MeshErrorCode = 'UNKNOWN'): void {
    this.syncFailure = code;
  }

  /** Tests: the mesh dies without anyone stopping it. */
  stall(): void {
    this.network.applyTopology(() => {
      this.running = false;
      this.radio = false;
    });
  }

  async isRunning(): Promise<boolean> {
    return this.running;
  }

  async bluetoothOn(): Promise<boolean | null> {
    return this.bluetooth;
  }

  async turnOnBluetooth(): Promise<void> {
    this.setBluetooth(true);
  }

  async debugInfo(): Promise<MeshDebugInfo> {
    return { transports: ['fake'], bleNeighbors: 0 };
  }

  async probeDocName(_doc: string): Promise<DocNameProbe> {
    return { ok: true };
  }

  onDebug(_fn: (entry: MeshDebugEntry) => void): () => void {
    return () => {};
  }

  async createCircle(name: string): Promise<CircleId> {
    const circle = `circle-${this.id}-${++this.counter}`;
    this.circles.set(circle, { name, roles: new Map([[this.id, 'admin']]) });
    this.emit({ type: 'circle_created', circle, name });
    return circle;
  }

  async listCircles(): Promise<CircleId[]> {
    return [...this.circles.keys()];
  }

  async circleInfo(circle: CircleId): Promise<CircleInfo | null> {
    const state = this.circles.get(circle);
    return state ? { name: state.name, members: [...state.roles.keys()] } : null;
  }

  async watchCircle(_circle: CircleId): Promise<void> {}

  async connectTo(peer: Address, myName: string, initialMessage: string): Promise<void> {
    this.network.send(this.id, peer, (target) => {
      target.emit({ type: 'connection_request', from: this.id, name: myName, initialMessage });
    });
  }

  async acceptConnection(peer: Address, myName: string): Promise<void> {
    this.network.send(this.id, peer, (target) => {
      target.emit({ type: 'connection_accepted', peer: this.id, name: myName });
    });
  }

  async declineConnection(_peer: Address): Promise<void> {}

  async invite(circle: CircleId, peer: Address): Promise<void> {
    const state = this.requireAdmin(circle);
    if (state.roles.size >= MAX_CIRCLE_MEMBERS) throw new MeshError('CIRCLE_FULL', 'This circle is full');

    const others = this.otherMembers(state);
    state.roles.set(peer, 'member');
    this.emit({ type: 'member_added', circle, address: peer });
    for (const other of others) {
      this.network.send(this.id, other, (target) => target.applyMemberAdded(circle, peer));
    }
    const snapshot: Circle = { name: state.name, roles: new Map(state.roles) };
    this.network.send(this.id, peer, (target) => {
      target.applyWelcome(circle, snapshot);
      this.network.exchange(this, target);
    });
  }

  async remove(circle: CircleId, peer: Address): Promise<void> {
    const state = this.requireAdmin(circle);
    const others = this.otherMembers(state);
    state.roles.delete(peer);
    this.emit({ type: 'member_removed', circle, address: peer });
    for (const other of others) {
      this.network.send(this.id, other, (target) => target.applyMemberRemoved(circle, peer));
    }
  }

  async leave(circle: CircleId): Promise<void> {
    const state = this.requireCircle(circle);
    const admins = [...state.roles.values()].filter((role) => role === 'admin').length;
    if (state.roles.get(this.id) === 'admin' && admins === 1) {
      throw new MeshError('UNKNOWN', 'The last admin cannot leave the circle');
    }
    const others = this.otherMembers(state);
    this.circles.delete(circle);
    for (const other of others) {
      this.network.send(this.id, other, (target) => target.applyMemberRemoved(circle, this.id));
    }
  }

  async setRole(circle: CircleId, peer: Address, role: Role): Promise<void> {
    const state = this.requireAdmin(circle);
    state.roles.set(peer, role);
    this.emit({ type: 'role_changed', circle, address: peer, role });
    for (const other of this.otherMembers(state)) {
      this.network.send(this.id, other, (target) => target.applyRole(circle, peer, role));
    }
  }

  async roles(circle: CircleId): Promise<Record<Address, Role>> {
    return Object.fromEntries(this.requireCircle(circle).roles);
  }

  async renameCircle(circle: CircleId, name: string): Promise<void> {
    const state = this.requireAdmin(circle);
    state.name = name;
    for (const other of this.otherMembers(state)) {
      this.network.send(this.id, other, (target) => target.applyName(circle, name));
    }
  }

  async sendChat(circle: CircleId, body: string, replyTo?: string): Promise<string[]> {
    const state = this.requireCircle(circle);
    const lamport = ++this.clock;
    const ts = this.network.now();
    const ids: string[] = [];
    for (const other of this.otherMembers(state)) {
      const messageId = `${this.id}-${++this.counter}`;
      ids.push(messageId);
      this.emit({ type: 'chat_status', messageId, status: 'sent' });
      this.network.send(this.id, other, (target) => {
        target.receiveChat({ messageId, circle, sender: this.id, body, replyTo, ts, lamport });
        this.network.send(target.id, this.id, (sender) => {
          sender.emit({ type: 'chat_status', messageId, status: 'delivered' });
        });
      });
    }
    return ids;
  }

  async sendDirect(peer: Address, body: string, { replyTo, expiresAt, live }: DirectOptions = {}): Promise<string> {
    if (live && !this.network.linked(this.id, peer)) throw new MeshError('UNKNOWN', 'No live link');
    const ts = this.network.now();
    const messageId = `${this.id}-${++this.counter}`;
    this.emit({ type: 'chat_status', messageId, status: 'sent' });
    this.network.send(this.id, peer, (target) => {
      target.receiveDirect(
        replyTo === undefined
          ? { messageId, sender: this.id, body, ts }
          : { messageId, sender: this.id, body, replyTo, ts },
      );
      this.network.send(target.id, this.id, (sender) => {
        sender.emit({ type: 'chat_status', messageId, status: 'delivered' });
      });
    }, { id: messageId, expiresAt });
    return messageId;
  }

  async cancelMessage(id: string): Promise<boolean> {
    return this.network.drop(this.id, id);
  }

  private failFile = false;

  /** The next file sent to this phone fails instead of arriving. */
  failNextFile(): void {
    this.failFile = true;
  }

  /** The next files sent to this phone get lost, though their sender hears they went. */
  loseFiles(count: number): void {
    this.lost = count;
  }
  private lost = 0;

  async sendFile(peer: Address, base64: string, fileName: string): Promise<string> {
    const fileId = `${this.id}-file-${++this.counter}`;
    this.network.send(this.id, peer, (target) => {
      this.emit({ type: 'file_progress', fileId, percentage: 50 });
      this.emit({ type: 'file_progress', fileId, percentage: 100 });
      target.receiveFile(fileId, this.id, fileName, base64);
      this.emit({ type: 'file_sent', fileId, recipient: peer });
    });
    return fileId;
  }

  async cancelFile(): Promise<void> {}

  /** Delivers a file to this phone, unless its sender is blocked. */
  receiveFile(fileId: string, sender: Address, fileName: string, base64: string): void {
    if (this.blocked.has(sender)) return;
    if (this.lost > 0) {
      this.lost -= 1;
      return;
    }
    if (this.failFile) {
      this.failFile = false;
      this.emit({ type: 'file_receive_failed', fileId, sender, fileName, reason: 'test' });
      return;
    }
    this.emit({ type: 'file_received', fileId, sender, fileName, base64 });
  }

  async block(peer: Address): Promise<void> {
    this.blocked.add(peer);
  }

  async unblock(peer: Address): Promise<void> {
    this.blocked.delete(peer);
  }

  async attachmentHash(base64: string): Promise<string> {
    return fakeHash(base64);
  }

  async fetchAttachmentFrom(circle: CircleId, holder: Address, hash: string): Promise<void> {
    const target = this.network.device(holder);
    if (!target || !this.network.reachable(this, target) || !target.circles.has(circle)) {
      // The real SDK says so after its silence timeout.
      this.emit({ type: 'attachment_unavailable', circle, from: holder, hash, reason: 'timeout' });
      return;
    }
    const bytes = await (target.attachmentSource?.(circle, hash) ?? Promise.resolve(null)).catch(() => null);
    if (bytes === null || fakeHash(bytes) !== hash) {
      this.emit({ type: 'attachment_unavailable', circle, from: holder, hash, reason: 'declined' });
      return;
    }
    this.emit({ type: 'attachment_received', circle, from: holder, hash, base64: bytes });
  }

  setAttachmentSource(source: (circle: CircleId, hash: string) => Promise<string | null>): void {
    this.attachmentSource = source;
  }

  async mapSet(circle: CircleId, doc: string, coll: string, key: string, value: DataValue): Promise<void> {
    this.writeEntry(circle, doc, coll, key, value);
  }

  async mapGet(circle: CircleId, doc: string, coll: string, key: string): Promise<DataValue | null> {
    const collection = this.docs.get(circle)?.get(doc)?.get(coll);
    if (!collection || collection.kind !== 'map') return null;
    return collection.entries.get(key)?.value ?? null;
  }

  async mapDelete(circle: CircleId, doc: string, coll: string, key: string): Promise<void> {
    this.writeEntry(circle, doc, coll, key, null);
  }

  async docJson(circle: CircleId, doc: string): Promise<unknown> {
    return plainJson(this.docs.get(circle)?.get(doc));
  }

  async listPush(circle: CircleId, doc: string, coll: string, value: DataValue): Promise<void> {
    this.writeList(circle, doc, coll, (items) => items.push(value));
  }

  async listDelete(circle: CircleId, doc: string, coll: string, index: number, count: number): Promise<void> {
    this.writeList(circle, doc, coll, (items) => items.splice(index, count));
  }

  async listDocs(circle: CircleId): Promise<string[]> {
    return [...(this.docs.get(circle)?.keys() ?? [])].sort();
  }

  async docSize(circle: CircleId, doc: string): Promise<number> {
    return docBytes(this.docs.get(circle)?.get(doc));
  }

  async save(circle: CircleId, doc: string): Promise<void> {
    this.flush(circle, doc);
  }

  holdsDoc(circle: CircleId, doc: string): boolean {
    return this.docs.get(circle)?.has(doc) ?? false;
  }

  flush(circle: CircleId, doc: string, _now?: boolean): void {
    const local = this.docs.get(circle)?.get(doc);
    if (!local) return;
    this.docsIn(this.published, circle).set(doc, cloneDoc(local));
    this.network.replicate(this, circle, doc);
  }

  on<E extends MeshEvent['type']>(type: E, fn: (e: Extract<MeshEvent, { type: E }>) => void): () => void {
    const set = this.listeners.get(type) ?? new Set();
    this.listeners.set(type, set);
    const listener = fn as (e: MeshEvent) => void;
    set.add(listener);
    return () => set.delete(listener);
  }

  emit(event: MeshEvent): void {
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener(event);
  }

  receiveDoc(circle: CircleId, name: string, incoming: Doc): void {
    if (!this.circles.has(circle)) return;
    this.clock = Math.max(this.clock, maxClock(incoming));
    const local = this.docsIn(this.docs, circle);
    const published = this.docsIn(this.published, circle);
    const localDoc = local.get(name) ?? new Map();
    const publishedDoc = published.get(name) ?? new Map();
    local.set(name, localDoc);
    published.set(name, publishedDoc);
    mergeDoc(publishedDoc, incoming);
    if (mergeDoc(localDoc, incoming)) this.emit({ type: 'doc_changed', circle, doc: name });
  }

  applyWelcome(circle: CircleId, snapshot: Circle): void {
    this.circles.set(circle, { name: snapshot.name, roles: new Map(snapshot.roles) });
    this.emit({ type: 'member_added', circle, address: this.id, circleName: snapshot.name });
  }

  applyMemberAdded(circle: CircleId, address: Address): void {
    this.circles.get(circle)?.roles.set(address, 'member');
    this.emit({ type: 'member_added', circle, address });
  }

  applyMemberRemoved(circle: CircleId, address: Address): void {
    if (address === this.id) this.circles.delete(circle);
    else this.circles.get(circle)?.roles.delete(address);
    this.emit({ type: 'member_removed', circle, address });
  }

  applyRole(circle: CircleId, address: Address, role: Role): void {
    this.circles.get(circle)?.roles.set(address, role);
    this.emit({ type: 'role_changed', circle, address, role });
  }

  applyName(circle: CircleId, name: string): void {
    const state = this.circles.get(circle);
    if (state) state.name = name;
  }

  private requireCircle(circle: CircleId): Circle {
    const state = this.circles.get(circle);
    if (!state) throw new MeshError('UNKNOWN', 'Unknown circle');
    return state;
  }

  private requireAdmin(circle: CircleId): Circle {
    const state = this.requireCircle(circle);
    if (state.roles.get(this.id) !== 'admin') throw new MeshError('NOT_ADMIN', 'Only admins can do this');
    return state;
  }

  private otherMembers(state: Circle): Address[] {
    return [...state.roles.keys()].filter((address) => address !== this.id);
  }

  private docsIn(store: Map<CircleId, Map<string, Doc>>, circle: CircleId): Map<string, Doc> {
    const docs = store.get(circle) ?? new Map<string, Doc>();
    store.set(circle, docs);
    return docs;
  }

  private collection(circle: CircleId, doc: string, coll: string, create: () => Collection): Collection {
    const docs = this.docsIn(this.docs, circle);
    const target: Doc = docs.get(doc) ?? new Map();
    docs.set(doc, target);
    const existing = target.get(coll);
    if (existing) return existing;
    const created = create();
    target.set(coll, created);
    return created;
  }

  private stamp(): Stamp {
    return { clock: ++this.clock, writer: this.id };
  }

  private writeEntry(circle: CircleId, doc: string, coll: string, key: string, value: DataValue | null): void {
    const collection = this.collection(circle, doc, coll, () => ({ kind: 'map', entries: new Map() }));
    if (collection.kind !== 'map') throw new MeshError('UNKNOWN', `${coll} is not a map`);
    collection.entries.set(key, { stamp: this.stamp(), value });
  }

  private writeList(circle: CircleId, doc: string, coll: string, change: (items: DataValue[]) => void): void {
    const collection = this.collection(circle, doc, coll, () => ({
      kind: 'list',
      stamp: { clock: 0, writer: this.id },
      items: [],
    }));
    if (collection.kind !== 'list') throw new MeshError('UNKNOWN', `${coll} is not a list`);
    change(collection.items);
    collection.stamp = this.stamp();
  }
}
