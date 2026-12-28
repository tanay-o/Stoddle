// SPDX-License-Identifier: AGPL-3.0-or-later
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import type { MeshEvent } from '../../src/mesh/MeshService';

const text = (value: string) => ({ kind: 'text' as const, value });

async function circleOf(...names: string[]) {
  const network = new FakeMeshNetwork(() => 1000);
  const devices: FakeMeshService[] = [];
  for (const name of names) {
    const device = network.createDevice(name);
    await device.startSync();
    devices.push(device);
  }
  const admin = devices[0]!;
  const circle = await admin.createCircle('Circle');
  for (const device of devices.slice(1)) {
    await admin.invite(circle, device.address()!);
  }
  return { network, devices, admin, circle };
}

function record<T extends MeshEvent['type']>(device: FakeMeshService, type: T) {
  const events: Extract<MeshEvent, { type: T }>[] = [];
  device.on(type, (e) => events.push(e));
  return events;
}

describe('lifecycle', () => {
  it('resolves with the address and reports identity', async () => {
    const device = new FakeMeshNetwork().createDevice('off1a');
    const ready = record(device, 'identity_ready');
    expect(device.address()).toBeNull();
    expect(await device.start()).toBe('off1a');
    expect(ready).toEqual([{ type: 'identity_ready', address: 'off1a' }]);
  });

  it('reports mesh_stopped', async () => {
    const device = new FakeMeshNetwork().createDevice('off1a');
    const stopped = record(device, 'mesh_stopped');
    await device.startSync();
    await device.stop();
    expect(stopped).toHaveLength(1);
  });

  it('stops delivering to an unsubscribed listener', async () => {
    const device = new FakeMeshNetwork().createDevice('off1a');
    const seen: MeshEvent[] = [];
    device.on('identity_ready', (e) => seen.push(e))();
    await device.startSync();
    expect(seen).toEqual([]);
  });

  it('reports neighbours appearing and being partitioned away', async () => {
    const network = new FakeMeshNetwork();
    const a = network.createDevice('off1a');
    const seen = record(a, 'neighbor_seen');
    const lost = record(a, 'neighbor_lost');
    await a.startSync();
    await network.createDevice('off1b').startSync();
    expect(seen.map((e) => e.address)).toEqual(['off1b']);
    network.partition(['off1a'], ['off1b']);
    expect(lost.map((e) => e.address)).toEqual(['off1b']);
    network.heal();
    expect(seen.map((e) => e.address)).toEqual(['off1b', 'off1b']);
  });
});

describe('circles and roles', () => {
  it('makes the creator admin', async () => {
    const { admin, circle } = await circleOf('off1a');
    expect(await admin.roles(circle)).toEqual({ off1a: 'admin' });
    expect(await admin.listCircles()).toEqual([circle]);
  });

  it('adds an invitee, who sees their own member_added', async () => {
    const network = new FakeMeshNetwork();
    const a = network.createDevice('off1a');
    const b = network.createDevice('off1b');
    await a.startSync();
    await b.startSync();
    const added = record(b, 'member_added');
    const circle = await a.createCircle('Circle');
    await a.invite(circle, 'off1b');
    expect(added).toEqual([{ type: 'member_added', circle, address: 'off1b', circleName: 'Circle' }]);
    expect(await b.roles(circle)).toEqual({ off1a: 'admin', off1b: 'member' });
  });

  it('refuses invites from non-admins', async () => {
    const { devices, circle } = await circleOf('off1a', 'off1b');
    await expect(devices[1]!.invite(circle, 'off1c')).rejects.toMatchObject({ code: 'NOT_ADMIN' });
  });

  it('refuses the 51st member with CIRCLE_FULL', async () => {
    const names = Array.from({ length: 50 }, (_, i) => `off1m${i}`);
    const { network, admin, circle } = await circleOf(...names);
    await network.createDevice('off1extra').startSync();
    await expect(admin.invite(circle, 'off1extra')).rejects.toMatchObject({ code: 'CIRCLE_FULL' });
  });

  it('refuses the last admin leaving', async () => {
    const { admin, circle } = await circleOf('off1a', 'off1b');
    await expect(admin.leave(circle)).rejects.toMatchObject({ code: 'UNKNOWN' });
  });

  it('lets a former last admin leave after promoting someone', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    await admin.setRole(circle, 'off1b', 'admin');
    await admin.leave(circle);
    expect(await devices[1]!.roles(circle)).toEqual({ off1b: 'admin' });
    expect(await admin.listCircles()).toEqual([]);
  });

  it('removes a member on all devices', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b', 'off1c');
    const removed = record(devices[2]!, 'member_removed');
    await admin.remove(circle, 'off1b');
    expect(await devices[2]!.roles(circle)).toEqual({ off1a: 'admin', off1c: 'member' });
    expect(await devices[1]!.listCircles()).toEqual([]);
    expect(removed.map((e) => e.address)).toEqual(['off1b']);
  });

  it('refuses a rename from a non-admin', async () => {
    const { devices, circle } = await circleOf('off1a', 'off1b');
    await expect(devices[1]!.renameCircle(circle, 'New')).rejects.toMatchObject({ code: 'NOT_ADMIN' });
  });

  it('announces role changes', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    const changed = record(devices[1]!, 'role_changed');
    await admin.setRole(circle, 'off1b', 'admin');
    expect(changed).toEqual([{ type: 'role_changed', circle, address: 'off1b', role: 'admin' }]);
  });
});

describe('connection requests', () => {
  it('carries the sender name and initial message, then the acceptance', async () => {
    const network = new FakeMeshNetwork();
    const a = network.createDevice('off1a');
    const b = network.createDevice('off1b');
    await a.startSync();
    await b.startSync();
    const requests = record(b, 'connection_request');
    const accepted = record(a, 'connection_accepted');
    await a.connectTo('off1b', 'Asha', 'Circle');
    expect(requests).toEqual([{ type: 'connection_request', from: 'off1a', name: 'Asha', initialMessage: 'Circle' }]);
    await b.acceptConnection('off1a', 'Ben');
    expect(accepted).toEqual([{ type: 'connection_accepted', peer: 'off1b', name: 'Ben' }]);
  });

  it('sends no acceptance on decline', async () => {
    const network = new FakeMeshNetwork();
    const a = network.createDevice('off1a');
    const b = network.createDevice('off1b');
    await a.startSync();
    await b.startSync();
    const accepted = record(a, 'connection_accepted');
    await a.connectTo('off1b', 'Asha', 'Circle');
    await b.declineConnection('off1a');
    expect(accepted).toEqual([]);
  });
});

describe('chat', () => {
  it('returns one id per recipient and delivers to each', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b', 'off1c');
    const atB = record(devices[1]!, 'chat_received');
    const atC = record(devices[2]!, 'chat_received');
    const ids = await admin.sendChat(circle, 'hello', 'parent');
    expect(ids).toHaveLength(2);
    expect(atB[0]).toMatchObject({ circle, sender: 'off1a', body: 'hello', replyTo: 'parent', ts: 1000 });
    expect(atC).toHaveLength(1);
  });

  it('reports sent then delivered for each recipient', async () => {
    const { admin, circle } = await circleOf('off1a', 'off1b');
    const status = record(admin, 'chat_status');
    const [id] = await admin.sendChat(circle, 'hello');
    expect(status.map((e) => [e.messageId, e.status])).toEqual([[id, 'sent'], [id, 'delivered']]);
  });

  it('queues while partitioned and delivers on heal', async () => {
    const { network, admin, devices, circle } = await circleOf('off1a', 'off1b');
    const received = record(devices[1]!, 'chat_received');
    const status = record(admin, 'chat_status');
    network.partition(['off1a'], ['off1b']);
    await admin.sendChat(circle, 'later');
    expect(received).toEqual([]);
    expect(status.map((e) => e.status)).toEqual(['sent']);
    network.heal();
    expect(received).toHaveLength(1);
    expect(status.map((e) => e.status)).toEqual(['sent', 'delivered']);
  });
});

describe('direct messages', () => {
  async function pair() {
    const network = new FakeMeshNetwork(() => 1000);
    const a = network.createDevice('off1a');
    const b = network.createDevice('off1b');
    await a.startSync();
    await b.startSync();
    return { network, a, b };
  }

  it('reaches someone nearby who shares no circle, then reports delivered', async () => {
    const { a, b } = await pair();
    const atB = record(b, 'direct_received');
    const status = record(a, 'chat_status');
    const id = await a.sendDirect('off1b', 'hello', { replyTo: 'parent' });
    expect(atB).toEqual([
      { type: 'direct_received', messageId: id, sender: 'off1a', body: 'hello', replyTo: 'parent', ts: 1000 },
    ]);
    expect(status.map((e) => [e.messageId, e.status])).toEqual([[id, 'sent'], [id, 'delivered']]);
  });

  it('waits while apart and arrives when they meet again', async () => {
    const { network, a, b } = await pair();
    const atB = record(b, 'direct_received');
    network.partition(['off1a'], ['off1b']);
    await a.sendDirect('off1b', 'later');
    expect(atB).toEqual([]);
    network.heal();
    expect(atB).toHaveLength(1);
  });

  it('a message still waiting can be taken back, one that arrived cannot', async () => {
    const { network, a, b } = await pair();
    const atB = record(b, 'direct_received');
    const gone = await a.sendDirect('off1b', 'there');
    expect(await a.cancelMessage(gone)).toBe(false);
    network.partition(['off1a'], ['off1b']);
    const id = await a.sendDirect('off1b', 'later');
    expect(await b.cancelMessage(id)).toBe(false);
    expect(await a.cancelMessage(id)).toBe(true);
    network.heal();
    expect(atB).toHaveLength(1);
  });

  it('drops a waiting message that ran out, and never queues a live one', async () => {
    const { network, a, b } = await pair(); // its clock stands at 1000
    const atB = record(b, 'direct_received');
    network.partition(['off1a'], ['off1b']);
    await a.sendDirect('off1b', 'old', { expiresAt: 1000 });
    await a.sendDirect('off1b', 'new', { expiresAt: 1001 });
    await expect(a.sendDirect('off1b', 'now', { live: true })).rejects.toThrow('No live link');
    network.heal();
    expect(atB.map((e) => e.body)).toEqual(['new']);
  });

  it('two hidden phones never meet; one that shows itself is enough', async () => {
    const { a, b } = await pair();
    const lost = record(a, 'neighbor_lost');
    const seen = record(a, 'neighbor_seen');
    const atB = record(b, 'direct_received');
    await a.setVisible(false);
    await b.setVisible(false);
    expect(lost).toHaveLength(1);
    await a.sendDirect('off1b', 'waits');
    expect(atB).toEqual([]);
    await b.setVisible(true);
    expect(seen).toHaveLength(1);
    expect(atB).toHaveLength(1);
  });

  it('drops what a blocked phone sends', async () => {
    const { a, b } = await pair();
    const atB = record(b, 'direct_received');
    await b.block('off1a');
    await a.sendDirect('off1b', 'hello?');
    expect(atB).toEqual([]);
    await b.unblock('off1a');
    await a.sendDirect('off1b', 'hello again');
    expect(atB).toHaveLength(1);
  });

  it('persists before it reports, and never reports a message twice', async () => {
    const { a, b } = await pair();
    const seen = new Set<string>();
    b.setDirectSink(async (d) => {
      if (seen.has(d.messageId)) return false;
      seen.add(d.messageId);
      return true;
    });
    const atB = record(b, 'direct_received');
    await a.sendDirect('off1b', 'once');
    await new Promise<void>((r) => setImmediate(r));
    expect(atB).toHaveLength(1);
  });
});

describe('replicated documents', () => {
  it('replicates nothing until flush', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    await admin.mapSet(circle, 'd', 'c', 'k', text('v'));
    expect(await admin.mapGet(circle, 'd', 'c', 'k')).toEqual(text('v'));
    expect(await devices[1]!.mapGet(circle, 'd', 'c', 'k')).toBeNull();
    admin.flush(circle, 'd');
    expect(await devices[1]!.mapGet(circle, 'd', 'c', 'k')).toEqual(text('v'));
  });

  it('emits doc_changed on the receiver', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    const changed = record(devices[1]!, 'doc_changed');
    await admin.mapSet(circle, 'd', 'c', 'k', text('v'));
    admin.flush(circle, 'd');
    expect(changed).toEqual([{ type: 'doc_changed', circle, doc: 'd' }]);
  });

  it('replicates a map delete', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    await admin.mapSet(circle, 'd', 'c', 'k', text('v'));
    admin.flush(circle, 'd');
    await admin.mapDelete(circle, 'd', 'c', 'k');
    admin.flush(circle, 'd');
    expect(await devices[1]!.mapGet(circle, 'd', 'c', 'k')).toBeNull();
  });

  it('replicates list push and delete', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    await admin.listPush(circle, 'd', 'l', text('1'));
    await admin.listPush(circle, 'd', 'l', text('2'));
    await admin.listPush(circle, 'd', 'l', text('3'));
    await admin.listDelete(circle, 'd', 'l', 0, 2);
    admin.flush(circle, 'd');
    expect(await devices[1]!.docJson(circle, 'd')).toEqual({ l: [text('3')] });
  });

  it('lists documents', async () => {
    const { admin, circle } = await circleOf('off1a');
    await admin.mapSet(circle, 'b', 'c', 'k', text('v'));
    await admin.mapSet(circle, 'a', 'c', 'k', text('v'));
    expect(await admin.listDocs(circle)).toEqual(['a', 'b']);
  });

  it('converges after a partition when both wrote their own docs', async () => {
    const { network, admin, devices, circle } = await circleOf('off1a', 'off1b');
    const other = devices[1]!;
    network.partition(['off1a'], ['off1b']);
    await admin.mapSet(circle, 'p.off1a', 'now', 'page', { kind: 'int', value: 10 });
    admin.flush(circle, 'p.off1a');
    await other.mapSet(circle, 'p.off1b', 'now', 'page', { kind: 'int', value: 20 });
    other.flush(circle, 'p.off1b');
    expect(await other.mapGet(circle, 'p.off1a', 'now', 'page')).toBeNull();
    network.heal();
    expect(await other.docJson(circle, 'p.off1a')).toEqual(await admin.docJson(circle, 'p.off1a'));
    expect(await admin.docJson(circle, 'p.off1b')).toEqual(await other.docJson(circle, 'p.off1b'));
    expect(await admin.mapGet(circle, 'p.off1b', 'now', 'page')).toEqual({ kind: 'int', value: 20 });
  });

  it('resolves a concurrent write to one value everywhere', async () => {
    const { network, admin, devices, circle } = await circleOf('off1a', 'off1b');
    const other = devices[1]!;
    network.partition(['off1a'], ['off1b']);
    await admin.mapSet(circle, 'd', 'c', 'k', text('from a'));
    admin.flush(circle, 'd');
    await other.mapSet(circle, 'd', 'c', 'k', text('from b'));
    other.flush(circle, 'd');
    network.heal();
    expect(await admin.mapGet(circle, 'd', 'c', 'k')).toEqual(await other.mapGet(circle, 'd', 'c', 'k'));
  });

  it('gives a late joiner the existing documents', async () => {
    const { network, admin, circle } = await circleOf('off1a');
    await admin.mapSet(circle, 'room', 'meta', 'book', text('{}'));
    admin.flush(circle, 'room');
    const late = network.createDevice('off1late');
    await late.startSync();
    await admin.invite(circle, 'off1late');
    expect(await late.mapGet(circle, 'room', 'meta', 'book')).toEqual(text('{}'));
  });

  it('does not replicate to a stopped device until it restarts', async () => {
    const { admin, devices, circle } = await circleOf('off1a', 'off1b');
    const other = devices[1]!;
    await other.stop();
    await admin.mapSet(circle, 'd', 'c', 'k', text('v'));
    admin.flush(circle, 'd');
    await other.startSync();
    expect(await other.mapGet(circle, 'd', 'c', 'k')).toEqual(text('v'));
  });
});

describe('files (lending)', () => {
  async function pair() {
    const network = new FakeMeshNetwork(() => 1000);
    const a = network.createDevice('off1a');
    const b = network.createDevice('off1b');
    await a.startSync();
    await b.startSync();
    return { network, a, b };
  }

  it('sends a file to someone nearby, with progress for the sender', async () => {
    const { a, b } = await pair();
    const got = record(b, 'file_received');
    const progress = record(a, 'file_progress');
    const id = await a.sendFile('off1b', 'QUJD', 'L1.jpg');
    expect(got).toEqual([
      { type: 'file_received', fileId: id, sender: 'off1a', fileName: 'L1.jpg', base64: 'QUJD' },
    ]);
    expect(progress.map(e => [e.fileId, e.percentage])).toEqual([
      [id, 50],
      [id, 100],
    ]);
  });

  it('can be told to fail the next file', async () => {
    const { a, b } = await pair();
    const got = record(b, 'file_received');
    const failed = record(b, 'file_receive_failed');
    b.failNextFile();
    const id = await a.sendFile('off1b', 'QUJD', 'L1.jpg');
    expect(got).toEqual([]);
    expect(failed).toEqual([
      { type: 'file_receive_failed', fileId: id, sender: 'off1a', fileName: 'L1.jpg', reason: 'test' },
    ]);
  });

  it('a blocked sender’s file never arrives', async () => {
    const { a, b } = await pair();
    const got = record(b, 'file_received');
    await b.block('off1a');
    await a.sendFile('off1b', 'QUJD', 'L1.jpg');
    expect(got).toEqual([]);
  });
});

describe('health controls', () => {
  test('setBluetooth changes bluetoothOn and tells listeners', async () => {
    const device = new FakeMeshNetwork(() => 1000).createDevice('a');
    const changed = record(device, 'bluetooth_changed');
    await expect(device.bluetoothOn()).resolves.toBe(true);
    device.setBluetooth(false);
    await expect(device.bluetoothOn()).resolves.toBe(false);
    expect(changed).toHaveLength(1);
    await device.turnOnBluetooth();
    await expect(device.bluetoothOn()).resolves.toBe(true);
  });

  test('failNextStart fails one start only', async () => {
    const device = new FakeMeshNetwork(() => 1000).createDevice('a');
    device.failNextStart('BLUETOOTH_DENIED');
    await expect(device.start()).rejects.toMatchObject({ code: 'BLUETOOTH_DENIED' });
    await expect(device.isRunning()).resolves.toBe(false);
    await device.startSync();
    await expect(device.isRunning()).resolves.toBe(true);
  });

  test('stall stops the mesh without a mesh_stopped', async () => {
    const device = new FakeMeshNetwork(() => 1000).createDevice('a');
    await device.startSync();
    const stopped = record(device, 'mesh_stopped');
    device.stall();
    await expect(device.isRunning()).resolves.toBe(false);
    expect(stopped).toHaveLength(0);
  });
});

describe('attachments (circle covers, 2026-12-05)', () => {
  test('a member who holds the bytes sends them; one who does not, or is out of reach, says so', async () => {
    const { network, devices, circle } = await circleOf('off1a', 'off1b', 'off1c');
    const [a, b, c] = devices as [FakeMeshService, FakeMeshService, FakeMeshService];
    const bytes = '/9j/AAAA';
    const hash = await a.attachmentHash(bytes);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    a.setAttachmentSource(async (_circle, wanted) => (wanted === hash ? bytes : null));
    c.setAttachmentSource(async () => null);
    const got = record(b, 'attachment_received');
    const missing = record(b, 'attachment_unavailable');

    await b.fetchAttachmentFrom(circle, 'off1a', hash);
    expect(got).toEqual([{ type: 'attachment_received', circle, from: 'off1a', hash, base64: bytes }]);

    await b.fetchAttachmentFrom(circle, 'off1c', hash);
    expect(missing.map(e => e.reason)).toEqual(['declined']);

    network.partition(['off1a'], ['off1b', 'off1c']);
    await b.fetchAttachmentFrom(circle, 'off1a', hash);
    expect(missing.map(e => e.reason)).toEqual(['declined', 'timeout']);
  });

  test('bytes that do not hash to what was asked for are refused', async () => {
    const { devices, circle } = await circleOf('off1a', 'off1b');
    const [a, b] = devices as [FakeMeshService, FakeMeshService];
    const hash = await a.attachmentHash('/9j/AAAA');
    a.setAttachmentSource(async () => '/9j/OTHER');
    const got = record(b, 'attachment_received');
    const missing = record(b, 'attachment_unavailable');
    await b.fetchAttachmentFrom(circle, 'off1a', hash);
    expect(got).toEqual([]);
    expect(missing).toHaveLength(1);
  });
});
