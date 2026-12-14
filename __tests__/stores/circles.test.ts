// SPDX-License-Identifier: AGPL-3.0-or-later
import { DEFAULT_PLACE, withFocus } from '../../src/domain/paintingPlace';
import { bindingForTitle } from '../../src/domain/bindings';
import { pendingCirclesFor } from '../../src/data/invites';
import { listCircleIds } from '../../src/data/circles';
import { putCircleCover } from '../../src/data/circleCovers';
import type { Db } from '../../src/data/schema';
import { listBloom } from '../../src/data/bloom';
import { contributionValue } from '../../src/domain/contributions';
import { joinRequestMessage, memberDocName } from '../../src/domain/docs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useIdentity } from '../../src/stores/identity';
import { attachCircle, useCircle } from '../../src/stores/circle';
import {
  attachCircles,
  changeMyName,
  changeMyProfile,
  useCircles,
} from '../../src/stores/circles';
import { configureServices } from '../../src/stores/services';
import { useCelebrate } from '../../src/stores/celebrate';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const input = {
  name: 'Sunday Readers',
  title: 'Dune',
  author: 'Frank Herbert',
  totalPages: 600,
  startDate: '2026-11-01',
  targetFinish: '2026-12-31',
};
const settle = () =>
  new Promise<void>(resolve => setImmediate(() => resolve()));
const flushAll = async () => {
  for (let i = 0; i < 12; i++) await settle();
};

let db: Db;
let me: FakeMeshService;
let peer: FakeMeshService;
let network: FakeMeshNetwork;

const circles = () => useCircles.getState();
const circle = () => useCircle.getState();

async function createdCircle(): Promise<string> {
  const result = await circles().createCircle(input);
  if (!result.ok) throw new Error('create failed');
  return result.id;
}

/** Runs the whole handshake from the other phone's side. */
async function peerJoins(circleId: string): Promise<void> {
  useCircles.setState({ activeCircleId: circleId });
  await circle().load(circleId);
  peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
  await circle().invite('off1peer');
  await flushAll();
}

beforeEach(async () => {
  db = await migratedMemoryDb();
  network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  peer = network.createDevice('off1peer');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  attachCircles();
  attachCircle();
  useCircles.setState({
    circles: [],
    activeCircleId: null,
    requests: [],
    joinRequests: [],
    pendingJoin: null,
    alarms: {},
  });
  useCircle.setState({
    circleId: null,
    name: null,
    book: null,
    members: [],
    myRole: null,
    isLastAdmin: false,
    binding: null,
    undelivered: [],
  });
  useIdentity.setState({
    name: 'Ada',
    about: '',
    picture: 'initials',
    symbol: null,
    colour: null,
    photo: null,
  });
  await me.start();
  await peer.start();
});

test('a circle with no book is only a chat: no book, nothing added to the library (0.11.0)', async () => {
  const result = await circles().createCircle({
    name: 'Thursday chats',
    noBook: true,
    title: '',
    author: '',
    totalPages: 0,
    startDate: '',
    targetFinish: '',
    background: 6,
  });
  if (!result.ok) throw new Error('create failed');
  expect(await me.mapGet(result.id, 'room', 'meta', 'book')).toBeNull();
  expect(circles().circles[0]).toMatchObject({
    name: 'Thursday chats',
    books: [],
    bookTitle: null,
    background: 6,
  });
  await circle().load(result.id);
  expect(circle().book).toBeNull();
  expect(circle().background).toBe(6);
});

test('only the background number travels, and every phone in the circle sees it', async () => {
  const id = await createdCircle();
  expect(circles().circles[0].background).toBeNull();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  await circle().setBackground(3);
  expect(await me.mapGet(id, 'room', 'meta', 'background')).toEqual({
    kind: 'int',
    value: 3,
  });
  expect(circle().background).toBe(3);
  expect(circles().circles[0].background).toBe(3);
});

test('the admin places the painting in each view; a new painting starts centred', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  await circle().setBackground(3);
  const place = withFocus(DEFAULT_PLACE, 'reading', { x: 0.2, y: 0.3 });
  await circle().setBackgroundPlace(place);
  expect(await me.mapGet(id, 'room', 'meta', 'background_place')).toEqual({
    kind: 'text',
    value: '20,30;50,50;50,50',
  });
  expect(circle().backgroundPlace).toEqual(place);
  expect(circles().circles[0].backgroundPlace).toEqual(place);
  await circle().load(id);
  expect(circle().backgroundPlace).toEqual(place);

  await circle().setBackground(5);
  expect(await me.mapGet(id, 'room', 'meta', 'background_place')).toBeNull();
  expect(circle().backgroundPlace).toEqual(DEFAULT_PLACE);
});

test('a circle wears the binding its admin picked, on every phone', async () => {
  const result = await circles().createCircle({ ...input, binding: 'plum' });
  if (!result.ok) throw new Error('create failed');
  expect(await me.mapGet(result.id, 'room', 'meta', 'palette')).toEqual({
    kind: 'text',
    value: 'plum',
  });
  expect(circles().circles[0].binding).toBe('plum');
  await circle().load(result.id);
  expect(circle().binding).toBe('plum');
});

test('without a pick, or with a name this version does not know, the title picks the binding', async () => {
  const id = await createdCircle();
  expect(await me.mapGet(id, 'room', 'meta', 'palette')).toBeNull();
  await circle().load(id);
  expect(circle().binding).toBe(bindingForTitle('Dune'));

  await me.mapSet(id, 'room', 'meta', 'palette', {
    kind: 'text',
    value: 'neon',
  });
  await circles().refresh();
  await circle().load(id);
  expect(circles().circles[0].binding).toBe(bindingForTitle('Dune'));
  expect(circle().binding).toBe(bindingForTitle('Dune'));
});

test('creating a circle makes you admin, writes the book and lists it', async () => {
  const id = await createdCircle();
  expect(circles().circles).toEqual([
    {
      id,
      name: 'Sunday Readers',
      unread: 0,
      bookTitle: 'Dune',
      background: null,
      backgroundPlace: DEFAULT_PLACE,
      binding: bindingForTitle('Dune'),
      books: [
        expect.objectContaining({ id: 'main', title: 'Dune', cover: null }),
      ],
    },
  ]);
  expect(circles().loaded).toBe(true);
  expect(await listCircleIds(db)).toEqual([id]);
  await circle().load(id);
  expect(circle().myRole).toBe('admin');
  expect(circle().book?.wordsPerPage).toBe(275);
  expect(circle().members).toEqual([
    expect.objectContaining({ address: 'off1me', name: 'Ada', role: 'admin' }),
  ]);
});

test('bad input is refused before touching the mesh', async () => {
  const create = jest.spyOn(me, 'createCircle');
  const result = await circles().createCircle({
    ...input,
    totalPages: 0,
    targetFinish: '2026-10-01',
  });
  expect(result).toEqual({
    ok: false,
    errors: ['PAGES_NOT_POSITIVE', 'FINISH_BEFORE_START'],
  });
  expect(create).not.toHaveBeenCalled();
});

test('the invite is sent only after the peer accepts, then the pending row goes', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);

  let request: { from: string; initialMessage: string | null } | undefined;
  peer.on('connection_request', e => {
    request = e;
  });
  await circle().invite('off1peer');
  expect(request).toMatchObject({
    from: 'off1me',
    initialMessage: 'Sunday Readers',
  });
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([id]);
  expect(await me.roles(id)).not.toHaveProperty('off1peer');

  await peer.acceptConnection('off1me', 'Bo');
  await flushAll();
  expect(await me.roles(id)).toHaveProperty('off1peer', 'member');
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
});

test('an admin can invite someone to a circle that is not open (Scan a code, 0.12.0)', async () => {
  const id = await createdCircle();
  useCircle.setState({ circleId: null, name: null, members: [] });
  useIdentity.setState({ name: 'Ada' });
  let request: { from: string; initialMessage: string | null } | undefined;
  peer.on('connection_request', e => {
    request = e;
  });
  await circle().invite('off1peer', id);
  expect(request).toMatchObject({
    from: 'off1me',
    initialMessage: 'Sunday Readers',
  });
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([id]);
});

test('a failed invite is kept and retried when the peer is next seen', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  await circle().invite('off1peer');
  const invite = jest
    .spyOn(me, 'invite')
    .mockRejectedValueOnce(new Error('No key package available'));

  me.emit({ type: 'connection_accepted', peer: 'off1peer', name: 'Bo' });
  await flushAll();
  expect(invite).toHaveBeenCalledTimes(1);
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([id]);

  me.emit({ type: 'neighbor_seen', address: 'off1peer' });
  await flushAll();
  expect(invite).toHaveBeenCalledTimes(2);
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
});

test('an invite to a full circle is refused and leaves no pending row', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  jest
    .spyOn(me, 'circleInfo')
    .mockResolvedValue({ name: 'x', members: new Array(50).fill('off1x') });
  await expect(circle().invite('off1peer')).rejects.toMatchObject({
    code: 'CIRCLE_FULL',
  });
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
});

/** A restart as the stores see it: everything in memory goes, then the mesh comes up again. */
async function restart(): Promise<void> {
  useIdentity.setState({ address: null });
  useIdentity.setState({ address: 'off1me' });
  await flushAll();
}

test('an invite still owed is sent at the next start', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  await circle().invite('off1peer');
  jest
    .spyOn(me, 'invite')
    .mockRejectedValueOnce(new Error('No key package available'));
  me.emit({ type: 'connection_accepted', peer: 'off1peer', name: 'Bo' });
  await flushAll();
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([id]);

  await restart();
  expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
});

describe('being invited', () => {
  let adminCircle: string;

  beforeEach(async () => {
    adminCircle = await peer.createCircle('Book Club');
    peer.on('connection_accepted', e => peer.invite(adminCircle, e.peer));
    await peer.connectTo('off1me', 'Cy', 'Book Club');
    await flushAll();
  });

  test('shows who is asking and for which circle', () => {
    expect(circles().requests).toEqual([
      { from: 'off1peer', name: 'Cy', circleName: 'Book Club' },
    ]);
  });

  test('joining is celebrated once, when the circle arrives', async () => {
    const kinds: string[] = [];
    const stop = useCelebrate.subscribe(state => kinds.push(state.kind ?? ''));
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    stop();
    expect(kinds).toEqual(['circle']);
  });

  test('accepting adds the circle and writes your own profile doc', async () => {
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    expect(circles().requests).toEqual([]);
    expect(circles().circles.map(r => r.name)).toEqual(['Book Club']);
    expect(
      await me.mapGet(adminCircle, memberDocName('off1me'), 'profile', 'name'),
    ).toEqual({
      kind: 'text',
      value: 'Ada',
    });
  });

  test('declining removes the request and joins nothing', async () => {
    await circles().declineRequest(circles().requests[0]);
    await flushAll();
    expect(circles().requests).toEqual([]);
    expect(circles().circles).toEqual([]);
    await restart();
    expect(circles().requests).toEqual([]);
  });

  test('an invite waits through a restart, and accepting it still joins (2026-12-05)', async () => {
    await restart();
    expect(circles().requests).toEqual([
      { from: 'off1peer', name: 'Cy', circleName: 'Book Club' },
    ]);
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    expect(circles().circles.map(r => r.name)).toEqual(['Book Club']);
    await restart();
    expect(circles().requests).toEqual([]);
  });

  test('being removed takes the circle away, and cleans up like leaving (2026-12-05)', async () => {
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    await putCircleCover(db, adminCircle, 'main', {
      isbn: '1',
      image: 'data:image/jpeg;base64,/9j/X',
    });
    useCircles.setState({ activeCircleId: adminCircle });
    await peer.remove(adminCircle, 'off1me');
    await flushAll();
    expect(circles().circles).toEqual([]);
    expect(circles().activeCircleId).toBeNull();
    const { rows } = await db.execute(
      'SELECT COUNT(*) AS n FROM circle_covers WHERE room_id = ?',
      [adminCircle],
    );
    expect(Number(rows[0].n)).toBe(0);
  });

  test('a non-admin cannot do admin writes', async () => {
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    useCircles.setState({ activeCircleId: adminCircle });
    await circle().load(adminCircle);
    expect(circle().myRole).toBe('member');
    await expect(circle().setHidden('off1peer', true)).rejects.toMatchObject({
      code: 'NOT_ADMIN',
    });
    await expect(circle().setRole('off1peer', 'member')).rejects.toMatchObject({
      code: 'NOT_ADMIN',
    });
    await expect(circle().removeMember('off1peer')).rejects.toMatchObject({
      code: 'NOT_ADMIN',
    });
  });

  test('a member can leave', async () => {
    await circles().acceptRequest(circles().requests[0]);
    await flushAll();
    useCircles.setState({ activeCircleId: adminCircle });
    await circle().load(adminCircle);
    await expect(circle().leave()).resolves.toBe(true);
    expect(circles().circles).toEqual([]);
    expect(circles().activeCircleId).toBeNull();
  });
});

describe('managing members', () => {
  let id: string;

  beforeEach(async () => {
    id = await createdCircle();
    await peerJoins(id);
  });

  test('the list shows both members', () => {
    expect(
      circle()
        .members.map(m => m.address)
        .sort(),
    ).toEqual(['off1me', 'off1peer']);
  });

  test('the last admin cannot leave', async () => {
    expect(circle().isLastAdmin).toBe(true);
    await expect(circle().leave()).resolves.toBe(false);
    expect(circles().circles).toHaveLength(1);
  });

  test('promoting someone else lets you leave', async () => {
    await circle().setRole('off1peer', 'admin');
    expect(circle().isLastAdmin).toBe(false);
    await expect(circle().leave()).resolves.toBe(true);
  });

  test('hide from board writes the flag to the circle doc', async () => {
    await circle().setHidden('off1peer', true);
    expect(circle().members.find(m => m.address === 'off1peer')?.hidden).toBe(
      true,
    );
  });

  test('remove takes them off the list', async () => {
    await circle().removeMember('off1peer');
    expect(circle().members.map(m => m.address)).toEqual(['off1me']);
  });
});

test('a circle part of which stopped syncing says so; a warning alone does not (2026-12-05)', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  me.emit({ type: 'doc_too_big', circle: id, doc: 'room', stopped: false });
  expect(circle().tooBig).toBe(false);
  me.emit({ type: 'doc_too_big', circle: id, doc: 'room', stopped: true });
  expect(circle().tooBig).toBe(true);
  await circle().load(id);
  expect(circle().tooBig).toBe(true);
});

test('a membership alarm is recorded for the circle with who did it', () => {
  me.emit({ type: 'membership_alarm', circle: 'r1', actor: 'off1bad' });
  expect(circles().alarms).toEqual({ r1: 'off1bad' });
});

test('an invite that has not reached the other phone is marked until they accept', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await circle().load(id);
  await circle().invite('off1peer');

  me.emit({ type: 'connection_undeliverable', peer: 'off1peer' });
  me.emit({ type: 'connection_undeliverable', peer: 'off1peer' });
  expect(circle().undelivered).toEqual(['off1peer']);

  me.emit({ type: 'connection_accepted', peer: 'off1peer', name: 'Bo' });
  await flushAll();
  expect(circle().undelivered).toEqual([]);
});

describe('joining by circle code, on the admin phone', () => {
  let id: string;

  beforeEach(async () => {
    id = await createdCircle();
  });

  async function peerAsks(circleId = id): Promise<void> {
    await peer.connectTo('off1me', 'Bo', joinRequestMessage(circleId));
    await flushAll();
  }

  test('shows who wants to join which circle, apart from invites', async () => {
    await peerAsks();
    expect(circles().joinRequests).toEqual([
      {
        from: 'off1peer',
        name: 'Bo',
        circleId: id,
        circleName: 'Sunday Readers',
      },
    ]);
    expect(circles().requests).toEqual([]);
  });

  test('asking twice shows one request', async () => {
    await peerAsks();
    await peerAsks();
    expect(circles().joinRequests).toHaveLength(1);
  });

  test('a join request waits through a restart until answered (2026-12-05)', async () => {
    await peerAsks();
    await restart();
    expect(circles().joinRequests).toEqual([
      {
        from: 'off1peer',
        name: 'Bo',
        circleId: id,
        circleName: 'Sunday Readers',
      },
    ]);
    await circles().declineJoin(circles().joinRequests[0]);
    await flushAll();
    await restart();
    expect(circles().joinRequests).toEqual([]);
  });

  test('accepting adds them to the circle', async () => {
    await peerAsks();
    await circles().acceptJoin(circles().joinRequests[0]);
    await flushAll();
    expect(circles().joinRequests).toEqual([]);
    expect(await me.roles(id)).toHaveProperty('off1peer', 'member');
    expect(await peer.listCircles()).toEqual([id]);
    expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
  });

  test('declining adds no one', async () => {
    await peerAsks();
    await circles().declineJoin(circles().joinRequests[0]);
    await flushAll();
    expect(circles().joinRequests).toEqual([]);
    expect(await me.roles(id)).not.toHaveProperty('off1peer');
  });

  test('a request for a circle this phone does not admin is ignored', async () => {
    await peerAsks('circle-somewhere-else');
    expect(circles().joinRequests).toEqual([]);
    expect(circles().requests).toEqual([]);
  });

  test('a full circle refuses and keeps no pending row', async () => {
    await peerAsks();
    jest
      .spyOn(me, 'circleInfo')
      .mockResolvedValue({ name: 'x', members: new Array(50).fill('off1x') });
    await expect(
      circles().acceptJoin(circles().joinRequests[0]),
    ).rejects.toMatchObject({ code: 'CIRCLE_FULL' });
    expect(await pendingCirclesFor(db, 'off1peer')).toEqual([]);
  });

  test('someone already in the circle is not invited again', async () => {
    await peerJoins(id);
    const invite = jest.spyOn(me, 'invite');
    await peerAsks();
    await circles().acceptJoin(circles().joinRequests[0]);
    await flushAll();
    expect(invite).not.toHaveBeenCalled();
    expect(circles().joinRequests).toEqual([]);
  });
});

describe('joining by circle code, on the joining phone', () => {
  let adminCircle: string;

  beforeEach(async () => {
    adminCircle = await peer.createCircle('Book Club');
  });

  test('asks every admin named, then holds the circle once one adds you', async () => {
    const asked: Array<string | null> = [];
    peer.on('connection_request', e => {
      asked.push(e.initialMessage);
      peer
        .acceptConnection(e.from, 'Cy')
        .then(() => peer.invite(adminCircle, e.from));
    });
    await expect(
      circles().requestJoin({
        id: adminCircle,
        name: 'Book Club',
        admins: ['off1peer'],
      }),
    ).resolves.toBe('sent');
    expect(circles().pendingJoin).toEqual({
      circleId: adminCircle,
      name: 'Book Club',
    });
    await flushAll();
    expect(asked).toEqual([joinRequestMessage(adminCircle)]);
    expect(circles().circles.map(c => c.name)).toEqual(['Book Club']);
    expect(circles().pendingJoin).toBeNull();
  });

  test('a circle you are already in sends nothing', async () => {
    const connect = jest.spyOn(me, 'connectTo');
    await createdCircle();
    const mine = circles().circles[0];
    await expect(
      circles().requestJoin({
        id: mine.id,
        name: mine.name,
        admins: ['off1peer'],
      }),
    ).resolves.toBe('member');
    expect(connect).not.toHaveBeenCalled();
  });
});

test('a new name is kept on this phone and written to my profile in every circle', async () => {
  const first = await createdCircle();
  const second = await createdCircle();
  expect(await changeMyName('  Ada L.  ')).toBe(true);
  expect(useIdentity.getState().name).toBe('Ada L.');
  for (const id of [first, second]) {
    expect(
      await me.mapGet(id, memberDocName('off1me'), 'profile', 'name'),
    ).toEqual({
      kind: 'text',
      value: 'Ada L.',
    });
  }
});

test('a name that fails validation changes nothing', async () => {
  const id = await createdCircle();
  expect(await changeMyName('A')).toBe(false);
  expect(useIdentity.getState().name).toBe('Ada');
  expect(
    await me.mapGet(id, memberDocName('off1me'), 'profile', 'name'),
  ).toEqual({
    kind: 'text',
    value: 'Ada',
  });
});

test('making a circle is celebrated once', async () => {
  const kinds: string[] = [];
  const stop = useCelebrate.subscribe(state => kinds.push(state.kind ?? ''));
  await createdCircle();
  stop();
  expect(kinds).toEqual(['circle']);
});

test('my About, symbol and colour are written to my profile doc in every circle', async () => {
  const first = await createdCircle();
  const second = await createdCircle();
  await changeMyProfile({
    about: '  Slow reader  ',
    look: { symbol: 'moon', colour: 'plum' },
  });
  expect(useIdentity.getState()).toMatchObject({
    about: 'Slow reader',
    symbol: 'moon',
    colour: 'plum',
    picture: 'symbol',
  });
  for (const id of [first, second]) {
    const get = (key: string) =>
      me.mapGet(id, memberDocName('off1me'), 'profile', key);
    expect(await get('about')).toEqual({ kind: 'text', value: 'Slow reader' });
    expect(await get('symbol')).toEqual({ kind: 'text', value: 'moon' });
    expect(await get('colour')).toEqual({ kind: 'text', value: 'plum' });
    expect(await get('name')).toEqual({ kind: 'text', value: 'Ada' });
  }
});

test('a cleared look is written as empty text and read back as none', async () => {
  const id = await createdCircle();
  await changeMyProfile({ look: { symbol: 'moon', colour: 'plum' } });
  await changeMyProfile({ look: { symbol: null, colour: null } });
  expect(
    await me.mapGet(id, memberDocName('off1me'), 'profile', 'symbol'),
  ).toEqual({ kind: 'text', value: '' });
  await circle().load(id);
  expect(circle().members[0]).toMatchObject({
    about: '',
    look: { symbol: null, colour: null },
  });
});

test('a member doc without the new keys loads with no About and no look', async () => {
  const id = await createdCircle();
  await circle().load(id);
  expect(circle().members[0]).toMatchObject({
    about: '',
    look: { symbol: null, colour: null },
  });
});

test("a peer's About and look are read back, unknown names ignored", async () => {
  const id = await createdCircle();
  await me.mapSet(id, memberDocName('off1me'), 'profile', 'about', {
    kind: 'text',
    value: 'Loves Russians',
  });
  await me.mapSet(id, memberDocName('off1me'), 'profile', 'symbol', {
    kind: 'text',
    value: 'dragon',
  });
  await me.mapSet(id, memberDocName('off1me'), 'profile', 'colour', {
    kind: 'text',
    value: 'madder',
  });
  await circle().load(id);
  expect(circle().members[0]).toMatchObject({
    about: 'Loves Russians',
    look: { symbol: null, colour: 'madder' },
  });
});

test('About and a picture each pay Bloom once', async () => {
  const paid = async (kind: string) =>
    (await listBloom(db)).filter(row => row.kind === kind);
  await changeMyProfile({ about: 'Hello' });
  await changeMyProfile({ about: 'Hello again' });
  expect(await paid('about')).toHaveLength(1);
  expect(await paid('picture')).toHaveLength(0);
  await changeMyProfile({ look: { symbol: 'moon', colour: 'plum' } });
  await changeMyProfile({ look: { symbol: 'rocket', colour: 'plum' } });
  expect(await paid('picture')).toHaveLength(1);
  expect(await paid('about')).toHaveLength(1);
});

test('the photo never reaches the mesh: no key holds it, and the member doc has no picture or photo', async () => {
  const id = await createdCircle();
  const photo = 'data:image/jpeg;base64,AAAA';
  const writes = jest.spyOn(me, 'mapSet');
  await changeMyProfile({ photo, picture: 'photo' });
  expect(useIdentity.getState()).toMatchObject({ photo, picture: 'photo' });
  expect(writes).toHaveBeenCalled();
  for (const [, , , key, value] of writes.mock.calls) {
    expect(['picture', 'photo']).not.toContain(key);
    expect(JSON.stringify(value)).not.toContain('AAAA');
  }
  const doc = await me.docJson(id, memberDocName('off1me'));
  expect(JSON.stringify(doc)).not.toContain('AAAA');
  for (const key of ['picture', 'photo'])
    expect(
      await me.mapGet(id, memberDocName('off1me'), 'profile', key),
    ).toBeNull();
  writes.mockRestore();
});

test('clearing the symbol while the picture is the symbol goes back to initials', async () => {
  await changeMyProfile({ look: { symbol: 'moon', colour: 'plum' } });
  expect(useIdentity.getState().picture).toBe('symbol');
  await changeMyProfile({ look: { symbol: null, colour: 'plum' } });
  expect(useIdentity.getState()).toMatchObject({
    picture: 'initials',
    symbol: null,
    colour: 'plum',
  });
});

test('clearing the symbol keeps a photo as the picture', async () => {
  await changeMyProfile({ look: { symbol: 'moon', colour: null } });
  await changeMyProfile({
    photo: 'data:image/jpeg;base64,AAAA',
    picture: 'photo',
  });
  await changeMyProfile({ look: { symbol: null, colour: null } });
  expect(useIdentity.getState().picture).toBe('photo');
});

describe('sharing with the circle (0.11.0)', () => {
  test('a later joiner still gets what a member shared before leaving (2026-12-05)', async () => {
    const id = await createdCircle();
    await peerJoins(id);
    await peer.mapSet(
      id,
      memberDocName('off1peer'),
      'shared',
      'quote.s1',
      contributionValue({
        book: 'main',
        kind: 'quote',
        text: 'Fear is the mind-killer.',
        at: 1,
      }),
    );
    peer.flush(id, memberDocName('off1peer'));
    await peer.leave(id);
    await flushAll();
    // The giver is gone and out of range; a third phone joins from the admin.
    const third = network.createDevice('off1third');
    await third.start();
    network.partition(['off1peer'], ['off1me', 'off1third']);
    const thirdDb = await migratedMemoryDb();
    third.on('connection_request', e => third.acceptConnection(e.from, 'Cy'));
    await circle().invite('off1third');
    await flushAll();
    configureServices({ mesh: third, db: Promise.resolve(thirdDb) });
    useCircles.setState({ activeCircleId: id });
    await circle().load(id);
    expect(circle().members.map(m => m.address)).not.toContain('off1peer');
    expect(circle().shared).toEqual([
      expect.objectContaining({
        by: 'off1peer',
        text: 'Fear is the mind-killer.',
      }),
    ]);
  });

  test('a quote you share is kept by the circle, and a shared cover id is what its cover is fetched by', async () => {
    const id = await createdCircle();
    useCircles.setState({ activeCircleId: id });
    await circle().load(id);
    await circle().share([
      {
        key: 'quote.s1',
        item: {
          book: 'main',
          kind: 'quote',
          text: 'Fear is the mind-killer.',
          page: 8,
          at: 1,
        },
      },
      {
        key: 'cover.main',
        item: { book: 'main', kind: 'cover', coverId: 4242, at: 2 },
      },
    ]);
    expect(circle().shared.map(c => c.kind)).toEqual(['quote', 'cover']);
    expect(circle().shared[0]).toMatchObject({
      by: 'off1me',
      text: 'Fear is the mind-killer.',
    });
    expect(circle().coversWanted).toContain('main');
    // Home's card shows a cover kept for a shared cover id too.
    await putCircleCover(db, id, 'main', {
      isbn: 'cover:4242',
      image: 'data:image/jpeg;base64,SHARED',
    });
    await circles().refresh();
    expect(circles().circles[0].books[0].cover).toBe(
      'data:image/jpeg;base64,SHARED',
    );
    // Kept on this phone: still there when the member docs no longer carry it.
    await me.mapDelete(id, memberDocName('off1me'), 'shared', 'quote.s1');
    await circle().load(id);
    expect(circle().shared.some(c => c.key === 'quote.s1')).toBe(true);
  });
});
