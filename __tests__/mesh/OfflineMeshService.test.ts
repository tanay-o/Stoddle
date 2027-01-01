// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState, Platform } from 'react-native';

import { MeshError, toMeshError } from '../../src/mesh/MeshError';
import { OfflineMeshService } from '../../src/mesh/OfflineMeshService';
import { requestMeshPermissions } from '../../src/mesh/permissions';
import { startBatteryFeed } from '../../src/mesh/battery';

type Handler = (event: Record<string, unknown>) => void;

interface MockProtocol {
  config: Record<string, any>;
  handlers: Map<string, Handler>;
  state: string;
  stop: jest.Mock;
  destroy: jest.Mock;
  setBatteryState: jest.Mock;
  enableTransport: jest.Mock;
  disableTransport: jest.Mock;
  meshGetGroupInfo: jest.Mock;
  meshInviteToGroup: jest.Mock;
  wipePersistedState: jest.Mock;
}

const mockLog: string[] = [];
const mockProtocols: MockProtocol[] = [];
const mockStores: any[] = [];

jest.mock('@offline-protocol/mesh-sdk', () => ({
  ProtocolState: { Stopped: 'Stopped', Running: 'Running', Paused: 'Paused' },
  MessagePriority: { Low: 0, Medium: 1, High: 2, Critical: 3 },
  OfflineProtocol: class {
    config: unknown;
    handlers = new Map();
    state = 'Running';
    stop = jest.fn(async () => {
      mockLog.push('stop');
    });
    destroy = jest.fn(async () => {
      mockLog.push('destroy');
    });
    setBatteryState = jest.fn(async () => {});
    enableTransport = jest.fn(async (type: string) => {
      mockLog.push(`enable:${type}`);
    });
    setBleVisibility = jest.fn(async (mode: string) => {
      mockLog.push(`visibility:${mode}`);
    });
    disableTransport = jest.fn(async () => {});
    isBluetoothEnabled = jest.fn(async () => true);
    requestEnableBluetooth = jest.fn(async () => false);
    enableTelemetry = jest.fn(async () => {});
    meshGetGroupInfo = jest.fn(async () => ({ memberIds: [] }));
    meshInviteToGroup = jest.fn(async () => {});
    sendMessage = jest.fn(async () => 'sdk-direct-1');
    cancelOutgoingMessage = jest.fn(async () => true);
    blockUser = jest.fn(async () => {});
    unblockUser = jest.fn(async () => {});
    wipePersistedState = jest.fn(async () => {
      mockLog.push('wipe');
    });
    constructor(config: unknown) {
      this.config = config;
      mockLog.push('new');
      mockProtocols.push(this as never);
    }
    on(type: string, fn: unknown) {
      mockLog.push(`on:${type}`);
      this.handlers.set(type, fn);
      return this;
    }
    async start() {
      mockLog.push('start');
    }
    async localAddress() {
      return 'off1me';
    }
    async getState() {
      return this.state;
    }
  },
  DataStore: class {
    setInterest = jest.fn(async (circle: string) => {
      mockLog.push(`interest:${circle}`);
    });
    flush = jest.fn(async () => {});
    flushAll = jest.fn(async () => {});
    docSize = jest.fn(async () => 2048);
    probeDocs = new Map<string, string>();
    createDoc = jest.fn(async () => {});
    mapSet = jest.fn(
      async (
        _s: string,
        doc: string,
        _c: string,
        _k: string,
        v: { value: string },
      ) => {
        this.probeDocs.set(doc, v.value);
      },
    );
    mapGet = jest.fn(async (_s: string, doc: string) => ({
      kind: 'text',
      value: this.probeDocs.get(doc),
    }));
    deleteDoc = jest.fn(async (_s: string, doc: string) => {
      this.probeDocs.delete(doc);
    });
    removeSpace = jest.fn(async () => {});
    declineAttachment = jest.fn(async () => {});
    provideAttachment = jest.fn(async () => {});
    attachmentHash = jest.fn(async (b: string) => `hash-of-${b}`);
    fetchAttachmentFrom = jest.fn(async () => {});
    constructor() {
      mockStores.push(this);
    }
  },
}));
jest.mock('../../src/mesh/permissions', () => ({
  requestMeshPermissions: jest.fn(async () => 'allowed'),
}));
jest.mock('../../src/mesh/battery', () => ({
  startBatteryFeed: jest.fn(() => () => {}),
}));

const permission = requestMeshPermissions as jest.Mock;
const battery = startBatteryFeed as jest.Mock;

function build(saved: boolean[] = []) {
  const saveIncomingChat = jest.fn(async () => {
    mockLog.push('save');
    return saved.shift() ?? true;
  });
  const saveIncomingDirect = jest.fn(async () => {
    mockLog.push('save-direct');
    return saved.shift() ?? true;
  });
  const service = new OfflineMeshService({
    circleIds: async () => ['circle1', 'circle2'],
    saveIncomingChat,
    saveIncomingDirect,
  });
  return { service, saveIncomingChat, saveIncomingDirect };
}

const latest = () => mockProtocols[mockProtocols.length - 1];
const latestStore = () => mockStores[mockStores.length - 1];

beforeEach(() => {
  mockLog.length = 0;
  mockProtocols.length = 0;
  mockStores.length = 0;
  permission.mockClear();
  permission.mockResolvedValue('allowed');
  battery.mockClear();
});

describe('startup', () => {
  test('follows the spec order and resolves with the address', async () => {
    const { service } = build();
    await expect(service.start()).resolves.toBe('off1me');

    const first = (entry: string) => mockLog.indexOf(entry);
    const lastListener = mockLog
      .map(e => e.startsWith('on:'))
      .lastIndexOf(true);
    expect(first('new')).toBe(0);
    expect(lastListener).toBeLessThan(first('interest:circle1'));
    expect(first('interest:circle2')).toBeLessThan(first('start'));
    // Opening asks for nothing and turns no radio on (2026-12-28).
    expect(permission).not.toHaveBeenCalled();
    expect(latest().enableTransport).not.toHaveBeenCalled();
    expect(battery).toHaveBeenCalledTimes(1);
    expect(service.address()).toBe('off1me');
  });

  test('registers every SDK listener synchronously after construction', async () => {
    const { service } = build();
    await service.start();
    const newAt = mockLog.indexOf('new');
    const listeners = mockLog
      .slice(newAt + 1)
      .findIndex(e => !e.startsWith('on:'));
    expect(listeners).toBeGreaterThan(15);
    for (const type of [
      'group_message_received',
      'message_received',
      'data_changed',
      'neighbor_discovered',
    ]) {
      expect(latest().handlers.has(type)).toBe(true);
    }
  });

  test('reports a connection request that has not reached the other phone', async () => {
    const { service } = build();
    await service.start();
    const seen: string[] = [];
    service.on('connection_undeliverable', e => seen.push(e.peer));
    latest().handlers.get('connection_request_undeliverable')!({
      type: 'connection_request_undeliverable',
      recipient: 'off1peer',
      message_id: 'm1',
      reason: 'recipient_unreachable',
    });
    expect(seen).toEqual(['off1peer']);
  });

  test('a circle message is delivered once its report names a member who has it', async () => {
    const { service } = build();
    await service.start();
    const seen: unknown[] = [];
    service.on('chat_status', e => seen.push(e));
    const report = latest().handlers.get('group_message_delivery_report')!;
    report({
      group_id: 'c1',
      message_id: 'm1',
      delivered: [],
      pushed: ['off1a'],
      missed_reissued: [],
    });
    report({
      group_id: 'c1',
      message_id: 'm1',
      delivered: ['off1a'],
      pushed: [],
      missed_reissued: [],
    });
    expect(seen).toEqual([
      { type: 'chat_status', messageId: 'm1', status: 'delivered' },
    ]);
  });

  test('reports a circle doc near or past the size cap', async () => {
    const { service } = build();
    await service.start();
    const seen: unknown[] = [];
    service.on('doc_too_big', e => seen.push(e));
    latest().handlers.get('data_doc_size_warning')!({
      type: 'data_doc_size_warning',
      space_id: 'c1',
      doc_id: 'p.off1a',
      compacted_bytes: 900_000,
      cap_bytes: 1_000_000,
    });
    latest().handlers.get('data_doc_unsyncable')!({
      type: 'data_doc_unsyncable',
      space_id: 'c1',
      doc_id: 'room',
      bytes: 1_200_000,
      reason: 'too_large',
    });
    expect(seen).toEqual([
      { type: 'doc_too_big', circle: 'c1', doc: 'p.off1a', stopped: false },
      { type: 'doc_too_big', circle: 'c1', doc: 'room', stopped: true },
    ]);
  });

  test('save waits for the SDK to have kept the changes', async () => {
    const { service } = build();
    await service.start();
    latestStore().flush.mockRejectedValueOnce(new Error('full'));
    await expect(service.save('c1', 'room')).rejects.toThrow('full');
    await expect(service.save('c1', 'room')).resolves.toBeUndefined();
  });

  test("asks the SDK for a document's size", async () => {
    const { service } = build();
    await service.start();
    await expect(service.docSize('c1', 'rsvp')).resolves.toBe(2048);
    expect(latestStore().docSize).toHaveBeenCalledWith('c1', 'rsvp');
  });

  test('uses the nearby-only config with the data layer on', async () => {
    const { service } = build();
    await service.start();
    expect(latest().config).toMatchObject({
      appLabel: 'com.dankat.stoddle',
      profile: 'default',
      transports: {
        ble: { enabled: true },
        internet: { enabled: false },
        nostr: { enabled: false },
      },
      dors: { preferOnline: false },
      data: { enabled: true },
    });
    expect(latest().config).not.toHaveProperty('appId');
  });

  test("words Android's nearby notification", async () => {
    const { service } = build();
    await service.start();
    expect(latest().config.androidNotification).toEqual({
      title: 'Stoddle',
      text: 'Listening for your circles nearby',
      channelName: 'Nearby sync',
      channelDescription:
        "Shows while Stoddle listens for your circles' phones nearby",
      stopActionLabel: 'Stop',
    });
  });

  test('Start sync asks for access, then turns Bluetooth on', async () => {
    const { service } = build();
    await service.start();
    await expect(service.startSync()).resolves.toBe('off1me');
    expect(permission).toHaveBeenCalledTimes(1);
    expect(latest().enableTransport).toHaveBeenCalledWith('ble');
    expect(mockProtocols).toHaveLength(1);
  });

  test('Start sync opens the mesh when it is not', async () => {
    const { service } = build();
    await expect(service.startSync()).resolves.toBe('off1me');
    expect(mockLog).toContain('start');
    expect(latest().enableTransport).toHaveBeenCalledWith('ble');
  });

  test('with Bluetooth refused no radio goes on', async () => {
    permission.mockResolvedValue('blocked');
    const { service } = build();
    await service.start();
    await expect(service.startSync()).rejects.toMatchObject({
      code: 'BLUETOOTH_DENIED',
    });
    expect(latest().enableTransport).not.toHaveBeenCalled();
    expect(service.address()).toBe('off1me');
  });

  test('Stop sync turns the radios off, says so, and keeps the mesh open', async () => {
    const { service } = build();
    await service.startSync();
    const stopped = jest.fn();
    service.on('sync_stopped', stopped);
    await service.stopSync();
    expect(latest().disableTransport).toHaveBeenCalledWith('ble');
    expect(latest().destroy).not.toHaveBeenCalled();
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(service.address()).toBe('off1me');
  });

  describe('on Android', () => {
    beforeEach(() => jest.replaceProperty(Platform, 'OS', 'android'));
    afterEach(() => jest.restoreAllMocks());

    test('Wi-Fi Direct goes on and off with it, and its failure stops nothing', async () => {
      const { service } = build();
      await service.start();
      latest().enableTransport.mockImplementation(async type => {
        if (type === 'wifiDirect') throw new Error('no Wi-Fi Direct');
      });
      await expect(service.startSync()).resolves.toBe('off1me');
      expect(latest().enableTransport).toHaveBeenCalledWith('wifiDirect', {
        enabled: true,
        autoAccept: true,
      });
      await service.stopSync();
      expect(latest().disableTransport).toHaveBeenCalledWith('wifiDirect');
    });
  });

  test('concurrent starts share one instance', async () => {
    const { service } = build();
    await Promise.all([service.start(), service.start()]);
    expect(mockProtocols).toHaveLength(1);
  });
});

describe('health', () => {
  function appStateHandler() {
    const spy = AppState.addEventListener as jest.Mock;
    return spy.mock.calls[spy.mock.calls.length - 1][1] as (
      status: string,
    ) => void;
  }
  const settle = () =>
    new Promise<void>(resolve => setImmediate(() => resolve()));

  test('coming back leaves restarting to the app: the service builds nothing new', async () => {
    const { service } = build();
    await service.start();
    latest().state = 'Stopped';
    appStateHandler()('active');
    await settle();
    expect(mockProtocols).toHaveLength(1);
  });

  test('isRunning follows the SDK, and is false before a start or after a stop', async () => {
    const { service } = build();
    await expect(service.isRunning()).resolves.toBe(false);
    await service.start();
    await expect(service.isRunning()).resolves.toBe(true);
    latest().state = 'Stopped';
    await expect(service.isRunning()).resolves.toBe(false);
    await service.stop();
    await expect(service.isRunning()).resolves.toBe(false);
  });

  test('bluetoothOn asks the SDK, and is unknown without an instance', async () => {
    const { service } = build();
    await expect(service.bluetoothOn()).resolves.toBeNull();
    await service.start();
    (latest() as any).isBluetoothEnabled.mockResolvedValue(false);
    await expect(service.bluetoothOn()).resolves.toBe(false);
    (latest() as any).isBluetoothEnabled.mockRejectedValue(
      new Error('Protocol not initialized'),
    );
    await expect(service.bluetoothOn()).resolves.toBeNull();
  });

  test("iOS's Bluetooth diagnostics become bluetooth_changed; others don't", async () => {
    const { service } = build();
    await service.start();
    const changed = jest.fn();
    service.on('bluetooth_changed', changed);
    const diagnostic = latest().handlers.get('diagnostic')!;
    diagnostic({
      type: 'diagnostic',
      level: 'info',
      message: 'Central manager state changed',
    });
    diagnostic({
      type: 'diagnostic',
      level: 'warning',
      message: 'Bluetooth is powered off or resetting',
    });
    diagnostic({
      type: 'diagnostic',
      level: 'info',
      message: 'Fragment fallback used',
    });
    expect(changed).toHaveBeenCalledTimes(2);
  });

  describe('turnOnBluetooth on Android', () => {
    const { Linking, Platform } = jest.requireActual('react-native');
    let send: jest.SpyInstance;
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'android');
      send = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);
    });
    afterEach(() => jest.restoreAllMocks());

    test("uses the SDK's dialog when it can", async () => {
      const { service } = build();
      await service.start();
      await service.turnOnBluetooth();
      expect((latest() as any).requestEnableBluetooth).toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    });

    test("falls back to Android's own request, then its Bluetooth page", async () => {
      const { service } = build();
      await service.start();
      (latest() as any).requestEnableBluetooth.mockRejectedValue(
        new Error('No activity'),
      );
      send.mockRejectedValueOnce(new Error('No handler'));
      await service.turnOnBluetooth();
      expect(send.mock.calls.map(call => call[0])).toEqual([
        'android.bluetooth.adapter.action.REQUEST_ENABLE',
        'android.settings.BLUETOOTH_SETTINGS',
      ]);
    });
  });
});

describe('chat persistence', () => {
  const inbound = {
    message_id: 'm1',
    group_id: 'circle1',
    sender: 'off1peer',
    content: 'hi',
    timestamp: '1700000000000',
  };

  test('writes to storage before emitting', async () => {
    const { service } = build();
    await service.start();
    service.on('chat_received', () => mockLog.push('emit'));
    latest().handlers.get('group_message_received')!(inbound);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(mockLog.indexOf('save')).toBeLessThan(mockLog.indexOf('emit'));
  });

  test('does not emit a message already stored', async () => {
    const { service } = build([false]);
    await service.start();
    const received = jest.fn();
    service.on('chat_received', received);
    latest().handlers.get('group_message_received')!(inbound);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(received).not.toHaveBeenCalled();
  });
});

describe('direct messages', () => {
  const inbound = {
    message_id: 'd1',
    sender: 'off1peer',
    recipient: 'off1me',
    content: 'hi',
    timestamp: 1700000000000,
    reply_to_msg: 'm0',
  };

  test('hidden until told otherwise, and before the radio starts', async () => {
    const { service } = build();
    await service.start();
    expect((latest() as any).config.transports.ble).toEqual({
      enabled: true,
      visibility: 'hidden',
    });
    await service.startSync();
    expect(mockLog.indexOf('visibility:hidden')).toBeGreaterThan(-1);
    expect(mockLog.indexOf('visibility:hidden')).toBeLessThan(
      mockLog.indexOf('enable:ble'),
    );
  });

  test('a choice made with sync off waits for it; with sync on it counts at once', async () => {
    const { service } = build();
    await service.start();
    await service.setVisible(true);
    const calls = () =>
      (latest() as any).setBleVisibility.mock.calls.map((c: any[]) => c[0]);
    expect(calls()).toEqual([]);
    await service.startSync();
    expect(calls()).toEqual(['everyone']);
    await service.setVisible(false);
    expect(calls()).toEqual(['everyone', 'hidden']);
    await service.stopSync();
    await service.setVisible(true);
    expect(calls()).toEqual(['everyone', 'hidden']);
    await service.setVisible(false);
    // Kept when the mesh is closed and opened again.
    await service.stop();
    await service.startSync();
    expect((latest() as any).config.transports.ble.visibility).toBe('hidden');
    expect(calls()).toEqual(['hidden']);
  });

  test('sends one message to the peer through the SDK and returns its id', async () => {
    const { service } = build();
    await service.start();
    await expect(service.sendDirect('off1peer', 'hello', { replyTo: 'm0' })).resolves.toBe(
      'sdk-direct-1',
    );
    expect((latest() as any).sendMessage).toHaveBeenCalledWith({
      recipient: 'off1peer',
      content: 'hello',
      replyToMsg: 'm0',
      priority: 1,
    });
  });

  test('sends what a reader waits on first, and background syncs last', async () => {
    const { service } = build();
    await service.start();
    await service.sendDirect('off1peer', 'a', { priority: 'high' });
    await service.sendDirect('off1peer', 'b', { priority: 'low' });
    const calls = (latest() as any).sendMessage.mock.calls.map(
      (c: any[]) => c[0].priority,
    );
    expect(calls).toEqual([2, 0]);
  });

  test('a hello runs out, and news the next one replaces goes once', async () => {
    const { service } = build();
    await service.start();
    await service.sendDirect('off1peer', 'a', { expiresAt: 99 });
    await service.sendDirect('off1peer', 'b', { live: true });
    expect((latest() as any).sendMessage.mock.calls).toEqual([
      [{ recipient: 'off1peer', content: 'a', priority: 1, expiresAtMs: 99 }],
      [{ recipient: 'off1peer', content: 'b', priority: 1, ephemeral: true }],
    ]);
  });

  test('takes back a message by the SDK id', async () => {
    const { service } = build();
    await service.start();
    await expect(service.cancelMessage('sdk-direct-1')).resolves.toBe(true);
    expect((latest() as any).cancelOutgoingMessage).toHaveBeenCalledWith(
      'sdk-direct-1',
    );
  });

  test('writes a received message to storage before emitting it', async () => {
    const { service, saveIncomingDirect } = build();
    await service.start();
    const received = jest.fn(() => mockLog.push('emit'));
    service.on('direct_received', received);
    latest().handlers.get('message_received')!(inbound);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(saveIncomingDirect).toHaveBeenCalledWith({
      messageId: 'd1',
      sender: 'off1peer',
      body: 'hi',
      replyTo: 'm0',
      ts: 1700000000000,
    });
    expect(mockLog.indexOf('save-direct')).toBeLessThan(
      mockLog.indexOf('emit'),
    );
  });

  test('handles incoming messages one at a time, in arrival order', async () => {
    const { service, saveIncomingDirect } = build();
    await service.start();
    const order: string[] = [];
    let release: () => void = () => {};
    (saveIncomingDirect as jest.Mock).mockImplementationOnce(async (d: any) => {
      order.push(`start ${d.messageId}`);
      await new Promise<void>(r => (release = r));
      order.push(`end ${d.messageId}`);
      return true;
    });
    (saveIncomingDirect as jest.Mock).mockImplementationOnce(async (d: any) => {
      order.push(`start ${d.messageId}`);
      return true;
    });
    latest().handlers.get('message_received')!({
      ...inbound,
      message_id: 'yes',
    });
    latest().handlers.get('message_received')!({
      ...inbound,
      message_id: 'offer',
    });
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(order).toEqual(['start yes']);
    release();
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(order).toEqual(['start yes', 'end yes', 'start offer']);
  });

  test('a message held for someone out of range is waiting; one given up on has failed', async () => {
    const { service } = build();
    await service.start();
    const seen: unknown[] = [];
    service.on('chat_status', e => seen.push(e.status));
    latest().handlers.get('message_deferred')!({
      message_id: 'm',
      recipient: 'p',
      reason: 'no_route',
      retry_count: 1,
    });
    latest().handlers.get('message_retrying')!({
      message_id: 'm',
      recipient: 'p',
      retry_count: 2,
      next_retry_at: 1,
    });
    latest().handlers.get('message_undeliverable')!({
      message_id: 'm',
      recipient: 'p',
      reason: 'expired',
    });
    expect(seen).toEqual(['waiting', 'waiting', 'failed']);
  });

  test('does not emit one already stored', async () => {
    const { service } = build([false]);
    await service.start();
    const received = jest.fn();
    service.on('direct_received', received);
    latest().handlers.get('message_received')!(inbound);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    expect(received).not.toHaveBeenCalled();
  });

  test('blocking and unblocking go to the SDK', async () => {
    const { service } = build();
    await service.start();
    await service.block('off1peer');
    await service.unblock('off1peer');
    expect((latest() as any).blockUser).toHaveBeenCalledWith('off1peer');
    expect((latest() as any).unblockUser).toHaveBeenCalledWith('off1peer');
  });
});

describe('flush throttle', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('coalesces calls per document within 500 ms', async () => {
    const { service } = build();
    await service.start();
    const store = latestStore();
    service.flush('circle1', 'doc');
    service.flush('circle1', 'doc');
    service.flush('circle1', 'other');
    expect(store.flush).not.toHaveBeenCalled();
    jest.advanceTimersByTime(500);
    expect(store.flush).toHaveBeenCalledTimes(2);
  });

  test('a change the reader made is sent at once, and the batched one is not sent twice', async () => {
    const { service } = build();
    await service.start();
    const store = latestStore();
    service.flush('circle1', 'doc');
    service.flush('circle1', 'doc', true);
    expect(store.flush).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(500);
    expect(store.flush).toHaveBeenCalledTimes(1);
  });

  test('flushes immediately when the app goes to the background', async () => {
    const { service } = build();
    await service.start();
    const store = latestStore();
    service.flush('circle1', 'doc');
    const spy = AppState.addEventListener as jest.Mock;
    spy.mock.calls[spy.mock.calls.length - 1][1]('background');
    expect(store.flushAll).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(500);
    expect(store.flush).not.toHaveBeenCalled();
  });
});

test('answers every attachment request: the bytes it holds, or a decline', async () => {
  const { service } = build();
  await service.start();
  service.setAttachmentSource(async (_circle, hash) =>
    hash === 'h1' ? '/9j/A' : null,
  );
  latest().handlers.get('data_attachment_requested')!({
    space_id: 's',
    peer_id: 'p',
    hash: 'h1',
  });
  latest().handlers.get('data_attachment_requested')!({
    space_id: 's',
    peer_id: 'p',
    hash: 'h2',
  });
  await new Promise<void>(r => setImmediate(r));
  expect(latestStore().provideAttachment).toHaveBeenCalledWith(
    's',
    'p',
    'h1',
    '/9j/A',
  );
  expect(latestStore().declineAttachment).toHaveBeenCalledWith('s', 'p', 'h2');
});

test('reports received bytes only when they hash to what was asked for', async () => {
  const { service } = build();
  await service.start();
  const got: unknown[] = [];
  service.on('attachment_received', e => got.push(e));
  service.on('attachment_unavailable', e => got.push(e));
  latest().handlers.get('data_attachment_received')!({
    space_id: 's',
    peer_id: 'p',
    hash: 'hash-of-/9j/A',
    data: '/9j/A',
  });
  latest().handlers.get('data_attachment_received')!({
    space_id: 's',
    peer_id: 'p',
    hash: 'other',
    data: '/9j/A',
  });
  latest().handlers.get('data_attachment_unavailable')!({
    space_id: 's',
    peer_id: 'q',
    hash: 'h',
    reason: 'declined',
  });
  await new Promise<void>(r => setImmediate(r));
  expect(got).toEqual([
    {
      type: 'attachment_unavailable',
      circle: 's',
      from: 'q',
      hash: 'h',
      reason: 'declined',
    },
    {
      type: 'attachment_received',
      circle: 's',
      from: 'p',
      hash: 'hash-of-/9j/A',
      base64: '/9j/A',
    },
    {
      type: 'attachment_unavailable',
      circle: 's',
      from: 'p',
      hash: 'other',
      reason: 'hash mismatch',
    },
  ]);
});

test('refuses an invite at 50 members', async () => {
  const { service } = build();
  await service.start();
  latest().meshGetGroupInfo.mockResolvedValue({
    memberIds: new Array(50).fill('x'),
  });
  await expect(service.invite('circle1', 'off1peer')).rejects.toMatchObject({
    code: 'CIRCLE_FULL',
  });
  expect(latest().meshInviteToGroup).not.toHaveBeenCalled();
});

test('wipe destroys before erasing', async () => {
  const { service } = build();
  await service.start();
  await service.wipe();
  expect(mockLog.lastIndexOf('destroy')).toBeLessThan(mockLog.indexOf('wipe'));
  expect(service.address()).toBeNull();
});

describe('toMeshError', () => {
  test.each([
    ['Only an admin can do that: NotAdmin', 'NOT_ADMIN'],
    ['SessionNotReady for peer', 'SESSION_NOT_READY'],
    ['document too large', 'DOC_TOO_LARGE'],
    ['something else', 'UNKNOWN'],
  ])('maps %s', (message, code) => {
    expect(toMeshError(new Error(message)).code).toBe(code);
  });

  test('passes a MeshError through', () => {
    const error = new MeshError('CIRCLE_FULL', 'full');
    expect(toMeshError(error)).toBe(error);
  });
});

describe('document name probe', () => {
  test('can run twice: it creates the doc first and evicts it rather than removing the space', async () => {
    const { service } = build();
    await service.start();
    await expect(service.probeDocName('p.off1me')).resolves.toEqual({
      ok: true,
    });
    await expect(service.probeDocName('p.off1me')).resolves.toEqual({
      ok: true,
    });
    const store = latestStore();
    expect(store.createDoc).toHaveBeenCalledTimes(2);
    expect(store.deleteDoc).toHaveBeenCalledTimes(2);
    expect(store.removeSpace).not.toHaveBeenCalled();
  });
});

describe('privacy', () => {
  test('nothing goes to a server: no internet or Nostr transport, and telemetry is never enabled', async () => {
    const { service } = build();
    await service.start();
    const config = latest().config;
    expect(config.transports.internet.enabled).toBe(false);
    expect(config.transports.nostr.enabled).toBe(false);
    expect(
      (latest() as unknown as { enableTelemetry: jest.Mock }).enableTelemetry,
    ).not.toHaveBeenCalled();
  });
});

describe('files (lending)', () => {
  test('sends base64 with sendFile and reports file events', async () => {
    const { service } = build();
    await service.start();
    const protocol = latest() as unknown as { sendFile: jest.Mock };
    protocol.sendFile = jest.fn(async () => 'file-1');
    expect(await service.sendFile('off1peer', 'QUJD', 'L1.jpg')).toBe('file-1');
    expect(protocol.sendFile).toHaveBeenCalledWith({
      recipient: 'off1peer',
      fileData: 'QUJD',
      fileName: 'L1.jpg',
    });
    const seen: unknown[] = [];
    service.on('file_progress', e => seen.push(e));
    service.on('file_received', e => seen.push(e));
    service.on('file_receive_failed', e => seen.push(e));
    latest().handlers.get('file_progress')!({
      type: 'file_progress',
      file_id: 'file-1',
      chunks_sent: 1,
      total_chunks: 2,
      percentage: 50,
    });
    latest().handlers.get('file_received')!({
      type: 'file_received',
      file_id: 'f2',
      file_name: 'L1.jpg',
      file_size: 3,
      sender: 'off1peer',
      content_type: 'image/jpeg',
      file_data: 'QUJD',
    });
    latest().handlers.get('file_receive_failed')!({
      type: 'file_receive_failed',
      file_id: 'f3',
      file_name: 'L1.jpg',
      sender: 'off1peer',
      reason: 'timeout',
    });
    expect(seen).toEqual([
      { type: 'file_progress', fileId: 'file-1', percentage: 50 },
      {
        type: 'file_received',
        fileId: 'f2',
        sender: 'off1peer',
        fileName: 'L1.jpg',
        base64: 'QUJD',
      },
      {
        type: 'file_receive_failed',
        fileId: 'f3',
        sender: 'off1peer',
        fileName: 'L1.jpg',
        reason: 'timeout',
      },
    ]);
  });
});
