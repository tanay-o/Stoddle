// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What goes with a lent book, between two phones (1.2). Each phone has its own copy of the stores
 * and its own database, and they meet on the fake mesh. Nothing here shows that it works on phones.
 */
import { AppState } from 'react-native';

import type { OwnPage } from '../../src/domain/bookPages';
import type { Loan, LoanSignal } from '../../src/domain/loans';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import type { LendPick } from '../../src/stores/loanFiles';

const FRONT = 'data:image/jpeg;base64,RlJPTlQ=';
const SPINE = 'data:image/jpeg;base64,U1BJTkU=';
const BACK = 'data:image/jpeg;base64,QkFDSw==';
const PHOTO = 'data:image/jpeg;base64,UEhPVE8=';
const NO_PICK = {
  rating: false,
  review: false,
  quotes: false,
  notes: false,
  words: false,
};
const NOTHING: LendPick = { pages: [], quotes: [], words: [], earlier: false };

const settle = async () => {
  for (let i = 0; i < 60; i++)
    await new Promise<void>(r => setImmediate(() => r()));
};

/** One phone: its own stores and database. */
async function makePhone(network: FakeMeshNetwork, address: string) {
  let own!: {
    loans: typeof import('../../src/stores/loans');
    files: typeof import('../../src/stores/loanFiles');
    arrivals: typeof import('../../src/stores/arrivals');
    library: typeof import('../../src/stores/library');
    pages: typeof import('../../src/stores/bookPages');
    copies: typeof import('../../src/data/bookCopies');
    friends: typeof import('../../src/data/friends');
    identity: typeof import('../../src/stores/identity');
    profiles: typeof import('../../src/stores/profiles');
    services: typeof import('../../src/stores/services');
    memory: typeof import('../../test-support/memoryDb');
    drafts: typeof import('../../src/domain/profiles');
    rules: typeof import('../../src/domain/loans');
    rulesOfFiles: typeof import('../../src/domain/loanFiles');
  };
  jest.isolateModules(() => {
    own = {
      loans: require('../../src/stores/loans'),
      files: require('../../src/stores/loanFiles'),
      arrivals: require('../../src/stores/arrivals'),
      library: require('../../src/stores/library'),
      pages: require('../../src/stores/bookPages'),
      copies: require('../../src/data/bookCopies'),
      friends: require('../../src/data/friends'),
      identity: require('../../src/stores/identity'),
      profiles: require('../../src/stores/profiles'),
      services: require('../../src/stores/services'),
      memory: require('../../test-support/memoryDb'),
      drafts: require('../../src/domain/profiles'),
      rules: require('../../src/domain/loans'),
      rulesOfFiles: require('../../src/domain/loanFiles'),
    };
  });
  const db = await own.memory.migratedMemoryDb();
  const mesh = network.createDevice(address);
  own.services.configureServices({ mesh, db: Promise.resolve(db) } as any);
  await own.identity.useIdentity.getState().bootstrap();
  await own.identity.useIdentity
    .getState()
    .completeOnboarding({ ...own.drafts.emptyDraft(address), genres: [] });
  await own.identity.useIdentity.getState().startSync();
  await own.library.useLibrary.getState().refresh();
  own.loans.attachLoans();
  mesh.on('direct_received', ({ sender, body, ts }) => {
    const signal = own.rules.decodeLoanSignal(body);
    if (signal) own.loans.handleLoanSignal(sender, signal, ts).catch(fail);
  });
  return {
    ...own,
    db,
    mesh,
    address,
    book: () => own.library.useLibrary.getState().books[0]!,
    loan: () => own.loans.useLoans.getState().loans[0]!,
    act: () => own.loans.useLoans.getState(),
  };
}
type Phone = Awaited<ReturnType<typeof makePhone>>;
const fail = (error: unknown) => {
  throw error;
};

async function befriend(phone: Phone, other: string, name: string) {
  await phone.friends.upsertFriend(phone.db, {
    address: other,
    profileId: phone.profiles.useProfiles.getState().profiles[0]!.id,
    days: 30,
    since: 0,
    lapsesAt: Date.now() + 40 * 86_400_000,
    lastReviewed: Date.now(),
    state: 'active',
    card: {
      name,
      handle: null,
      symbol: null,
      colour: null,
      about: null,
      genres: [],
      formats: [],
      pace: null,
      languages: [],
      interests: [],
      favourites: [],
      pastNames: [],
    } as any,
  });
}

let network: FakeMeshNetwork;
let tanvi: Phone;
let ana: Phone;
/** Every file that set out, by its name without the loan's id. */
let went: string[];
/** The two in range of each other, as the mesh says it. */
const meet = async () => {
  tanvi.mesh.emit({ type: 'neighbor_seen', address: ana.address });
  ana.mesh.emit({ type: 'neighbor_seen', address: tanvi.address });
  await settle();
};
const watch = (mesh: FakeMeshService) => {
  const send = mesh.sendFile.bind(mesh);
  jest.spyOn(mesh, 'sendFile').mockImplementation((peer, bytes, name) => {
    went.push(name.slice(name.indexOf('.') + 1));
    return send(peer, bytes, name);
  });
};

const page = (n: number, over: Partial<OwnPage> = {}) => ({
  page: n,
  kind: 'written' as const,
  text: `Page ${n} “quoted” and हिन्दी`,
  marks: [{ start: 0, end: 4, colour: 'pink' as const }],
  drawing: [
    { tool: 'pen' as const, colour: 'red' as const, points: [1, 2, 3, 4] },
  ],
  ...over,
});

beforeEach(async () => {
  jest.useFakeTimers({
    doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'],
  });
  jest.setSystemTime(new Date('2027-01-10T10:00:00Z'));
  went = [];
  network = new FakeMeshNetwork();
  tanvi = await makePhone(network, 'off1tanvi');
  ana = await makePhone(network, 'off1ana');
  watch(tanvi.mesh);
  watch(ana.mesh);
  await befriend(tanvi, ana.address, 'Ana');
  await befriend(ana, tanvi.address, 'Tanvi');
  const added = await tanvi.library.useLibrary.getState().addBook({
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    totalPages: 448,
    status: 'want',
  });
  if (!added.ok) throw new Error('not added');
  await tanvi.db.execute("UPDATE books SET isbn = '9780141439518'");
  await tanvi.library.useLibrary.getState().setOwned(added.id, true);
  await tanvi.copies.putCopy(tanvi.db, {
    bookId: added.id,
    front: FRONT,
    frontSource: 'photo',
    spine: SPINE,
    back: BACK,
    cameFrom: 'A secret',
    condition: 'read',
    updatedAt: 1,
  });
  await tanvi.library.useLibrary.getState().refresh();
});
afterEach(() => {
  jest.useRealTimers();
});

async function lend(pick: Partial<LendPick> = {}): Promise<string> {
  const lent = await tanvi.act().lend({
    bookId: tanvi.book().id,
    friend: ana.address,
    returnBy: null,
    send: { ...NOTHING, ...pick },
  });
  if (!lent.ok) throw new Error(lent.error);
  await settle();
  return lent.id;
}
const addPages = async (phone: Phone, ...pages: ReturnType<typeof page>[]) => {
  const ids: string[] = [];
  for (const one of pages)
    ids.push(
      (await phone.pages.useBookPages.getState().add(phone.book().id, one)).id,
    );
  return ids;
};
const inside = (id: string) => ana.files.lentCopyOf(id);
const waiting = (phone: Phone) =>
  Object.values(phone.files.useLoanFiles.getState().files)
    .flat()
    .filter(f => f.way === 'out' && !f.done).length;

test('nothing sets out before the friend accepts; then all of it arrives, once', async () => {
  const [first, , third] = await addPages(
    tanvi,
    page(58),
    page(171),
    page(212, { kind: 'photo' as any, photo: PHOTO, text: '' }),
  );
  await meet();
  const id = await lend({
    pages: [first!, third!],
    quotes: [{ text: 'Till this moment', page: 230 }],
  });
  expect(went).toEqual([]);
  await ana.act().accept(id);
  await settle();
  expect(went.map(n => n.split('.')[0])).toEqual([
    'jpg',
    'spine',
    'back',
    'inside',
    'page',
    'page',
  ]);
  const copy = await inside(id);
  expect(copy).toMatchObject({
    front: FRONT,
    spine: SPINE,
    back: BACK,
    condition: 'read',
    quotes: [{ text: 'Till this moment', page: 230 }],
    words: [],
  });
  expect(copy.pages).toHaveLength(2);
  expect(copy.pages.find(p => p.page === 58)).toMatchObject({
    text: 'Page 58 “quoted” and हिन्दी',
    marks: [{ start: 0, end: 4, colour: 'pink' }],
    drawing: [{ tool: 'pen', colour: 'red', points: [1, 2, 3, 4] }],
    earlier: null,
  });
  expect(copy.pages.find(p => p.page === 212)).toMatchObject({ photo: PHOTO });
  // Each is ticked off, and no longer held twice.
  expect(waiting(tanvi)).toBe(0);
  await meet();
  expect(went).toHaveLength(6);
  // Where it came from never goes, whatever is ticked.
  const kept = await ana.db.execute('SELECT * FROM loan_files');
  expect(JSON.stringify(kept.rows)).not.toContain('A secret');
});

test('the offer says how much comes; at the end both phones know all of it is there', async () => {
  const [first] = await addPages(tanvi, page(58));
  await meet();
  const weight = await tanvi.files.weighLoan(
    tanvi.book().id,
    { ...NOTHING, pages: [first!] },
    [],
  );
  expect(weight.sides).toEqual(['front', 'spine', 'back']);
  const id = await lend({ pages: [first!] });
  // Before anyone says yes, the friend's phone knows what would come.
  expect(ana.loan().coming).toEqual({ files: 5, bytes: weight.all });
  await ana.act().accept(id);
  await settle();
  for (const phone of [tanvi, ana]) {
    expect(phone.files.transferNow(phone.loan())).toMatchObject({
      there: true,
      agreed: true,
      moved: weight.all,
      bytes: weight.all,
    });
    expect(phone.files.useLoanFiles.getState().agreedAt[id]).toBeGreaterThan(0);
  }
});

test('halfway through a file the friend’s phone is told how far it is', async () => {
  await meet();
  // The first file sets out and stays on its way.
  jest.spyOn(tanvi.mesh, 'sendFile').mockResolvedValue('f1');
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const all = ana.loan().coming!.bytes;
  const front = tanvi.files.useLoanFiles
    .getState()
    .files[id]!.find(f => f.kind === 'front')!.size;
  tanvi.mesh.emit({ type: 'file_progress', fileId: 'f1', percentage: 60 });
  await settle();
  expect(ana.files.transferNow(ana.loan())).toMatchObject({
    way: 'in',
    there: false,
    agreed: false,
    moved: Math.round(front * 0.6),
    bytes: all,
  });
  // It is never taken for a message, nor does it change the loan.
  expect(ana.loan().state).toBe('active');
});

test('how far it is goes once and is never queued, but the last word of it is', async () => {
  await meet();
  const said = jest.spyOn(tanvi.mesh, 'sendDirect');
  const moving = () =>
    said.mock.calls
      .filter(([, body]) => body.includes('"moving"'))
      .map(([, , options]) => options?.live);
  const file = jest.spyOn(tanvi.mesh, 'sendFile').mockResolvedValue('f1');
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  said.mockClear();
  tanvi.mesh.emit({ type: 'file_progress', fileId: 'f1', percentage: 60 });
  await settle();
  expect(moving()).toEqual([true]);
  file.mockRestore();
  said.mockClear();
  await tanvi.loans.handleLoanSignal(
    ana.address,
    {
      rc: 'loan',
      id,
      t: 'accept',
      have: tanvi.files.useLoanFiles.getState().files[id]!.map(f => f.name),
    },
    1,
  );
  await settle();
  expect(moving()).toEqual([false]);
});

test('an offer taken back before the friend was near never reaches them', async () => {
  network.partition([tanvi.address], [ana.address]);
  const came: string[] = [];
  ana.mesh.on('direct_received', ({ body }) => came.push(body));
  const id = await lend();
  await tanvi.act().withdraw(id);
  network.heal();
  await settle();
  expect(came.filter(body => body.includes('"offer"'))).toEqual([]);
  expect(ana.act().loans).toEqual([]);
  expect(tanvi.loan().state).toBe('withdrawn');
});

test('pages going back are weighed too, for the lender’s waiting screen', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const [mine] = await addPages(ana, page(12));
  await ana
    .act()
    .giveBack(id, NO_PICK, {
      pages: [mine!],
      pass: { later: false, name: false },
    });
  await settle();
  expect(tanvi.files.transferNow(tanvi.loan())).toMatchObject({
    way: 'in',
    back: true,
    there: true,
    agreed: true,
  });
  expect(ana.files.transferNow(ana.loan())).toMatchObject({
    way: 'out',
    back: true,
    agreed: true,
  });
});

test('a book offered and a page of it are each felt on the friend’s phone, once', async () => {
  const felt = (phone: Phone) => phone.arrivals.useArrivals.getState().count;
  const quiet = () =>
    jest.advanceTimersByTime(ana.arrivals.ARRIVAL_QUIET_MS + 1);
  (AppState as { currentState: string }).currentState = 'active';
  const [first] = await addPages(tanvi, page(58));
  await meet();
  const id = await lend({ pages: [first!] });
  await settle();
  expect(felt(ana)).toBe(1);
  // The offer said again is no news.
  quiet();
  await meet();
  expect(felt(ana)).toBe(1);
  quiet();
  await ana.act().accept(id);
  await settle();
  expect((await inside(id)).pages).toHaveLength(1);
  expect(felt(ana)).toBe(2);
  // Nothing came for the lender.
  expect(felt(tanvi)).toBe(0);
});

test('nothing is ticked: only the copy itself goes', async () => {
  await addPages(tanvi, page(58));
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const copy = await inside(id);
  expect(copy).toMatchObject({ pages: [], quotes: [], words: [], earlier: [] });
});

test('a file lost on the way goes again after a while, and is kept once', async () => {
  await meet();
  const id = await lend();
  ana.mesh.loseFiles(2);
  await ana.act().accept(id);
  await settle();
  expect(waiting(tanvi)).toBe(2);
  expect((await inside(id)).front).toBeNull();
  jest.advanceTimersByTime(tanvi.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(waiting(tanvi)).toBe(0);
  expect(await inside(id)).toMatchObject({ front: FRONT, spine: SPINE });
});

test('a file never confirmed stops after five tries, until the two meet again later', async () => {
  await meet();
  const id = await lend();
  ana.mesh.loseFiles(1000);
  await ana.act().accept(id);
  await settle();
  const later = async () => {
    jest.advanceTimersByTime(tanvi.files.TRY_AGAIN_MS + 2000);
    await settle();
  };
  const fronts = () => went.filter(name => name === 'jpg').length;
  for (let i = 0; i < 5; i++) await later();
  expect(fronts()).toBe(tanvi.files.MOST_TRIES);
  // Out of range for a moment isn't a new meeting.
  await meet();
  for (let i = 0; i < 6; i++) await later();
  expect(fronts()).toBe(tanvi.files.MOST_TRIES);

  ana.mesh.loseFiles(0);
  await meet();
  expect(waiting(tanvi)).toBe(0);
  expect((await inside(id)).front).toBe(FRONT);
});

test('a file the SDK refuses goes again by itself, with the two still together', async () => {
  await meet();
  const id = await lend();
  jest
    .spyOn(tanvi.mesh, 'sendFile')
    .mockRejectedValueOnce(new Error('SESSION_NOT_READY'));
  await ana.act().accept(id);
  await settle();
  expect((await inside(id)).front).toBeNull();
  jest.advanceTimersByTime(tanvi.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(await inside(id)).toMatchObject({
    front: FRONT,
    spine: SPINE,
    back: BACK,
  });
});

test('sync restarted halfway through a file: it sets out again as soon as the two are linked', async () => {
  await meet();
  const id = await lend();
  // Taken, and then never heard of again: a restarted mesh has forgotten it.
  jest.spyOn(tanvi.mesh, 'sendFile').mockResolvedValueOnce('gone');
  await ana.act().accept(id);
  await settle();
  expect((await inside(id)).front).toBeNull();
  tanvi.mesh.emit({ type: 'identity_ready', address: tanvi.address });
  await meet();
  expect(await inside(id)).toMatchObject({
    front: FRONT,
    spine: SPINE,
    back: BACK,
  });
});

test('taken back while the friend’s yes was on its way: both phones agree it is over', async () => {
  await meet();
  const id = await lend();
  const { sendDirect } = tanvi.mesh;
  // The take-back and the yes cross.
  const held: (() => void)[] = [];
  jest.spyOn(tanvi.mesh, 'sendDirect').mockImplementation((...args) => {
    held.push(() => {
      sendDirect.apply(tanvi.mesh, args).catch(fail);
    });
    return Promise.resolve('held');
  });
  await tanvi.act().withdraw(id);
  await ana.act().accept(id);
  await settle();
  jest.mocked(tanvi.mesh.sendDirect).mockRestore();
  for (const go of held) go();
  await settle();
  expect(tanvi.loan().state).toBe('withdrawn');
  expect(ana.loan().state).toBe('returned');
  // The book and its reading stay with the friend.
  expect(ana.book().title).toBe('Pride and Prejudice');
});

test('an answer that got lost: the file sent again changes nothing, and is ticked off', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  await tanvi.db.execute(
    "UPDATE loan_files SET done = 0, body = ? WHERE kind = 'spine'",
    ['data:image/jpeg;base64,T1RIRVI='],
  );
  await tanvi.act().load();
  jest.advanceTimersByTime(tanvi.files.TRY_AGAIN_MS + 1);
  await meet();
  expect((await inside(id)).spine).toBe(SPINE);
  expect(waiting(tanvi)).toBe(0);
});

test('apart, nothing goes; the app opened again and the two met, the rest does', async () => {
  await meet();
  const id = await lend();
  ana.mesh.loseFiles(3);
  await ana.act().accept(id);
  await settle();
  // The app was closed: what it knew of the sending is gone, what it wrote down isn't.
  tanvi.files.useLoanFiles.getState().reset();
  await tanvi.act().load();
  const before = went.length;
  await tanvi.files.sendNext(ana.address);
  expect(went).toHaveLength(before);
  await meet();
  expect(await inside(id)).toMatchObject({
    front: FRONT,
    spine: SPINE,
    back: BACK,
  });
});

test('a friend on 1.1 gets the cover, once, and nothing else', async () => {
  await meet();
  const id = await lend({ quotes: [{ text: 'Q', page: 1 }] });
  await tanvi.loans.handleLoanSignal(
    ana.address,
    { rc: 'loan', id, t: 'accept' },
    1,
  );
  await meet();
  expect(went).toEqual(['jpg']);
});

test('the lender keeps the book’s own story: a stranger’s files, and files of no loan, are dropped', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const before = await ana.db.execute('SELECT name FROM loan_files');
  for (const [sender, name] of [
    ['off1eve', `${id}.page.x.json`],
    [tanvi.address, `${id}.left.x.json`],
    [tanvi.address, 'nothing.jpg'],
    [tanvi.address, `${id}.page.../../x.json`],
  ])
    expect(await ana.files.receiveFile(sender!, name!, 'e30=')).toBeNull();
  const after = await ana.db.execute('SELECT name FROM loan_files');
  expect(after.rows).toEqual(before.rows);
});

const COVER_B = 'data:image/jpeg;base64,Q09WRVJC';
const FOUND = 'data:image/jpeg;base64,Rk9VTkQ=';

test('a book lent in cover A shows cover A, beside the friend’s own copy in cover B', async () => {
  await meet();
  const own = await ana.library.useLibrary.getState().addBook({
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    totalPages: 448,
    isbn: '9780141439518',
    status: 'want',
    cover: COVER_B,
  });
  if (!own.ok) throw new Error('not added');
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const lentId = ana.loan().bookId;
  const covers = () => ana.library.useLibrary.getState().covers;
  expect(covers()).toEqual({ [own.id]: COVER_B, [lentId]: FRONT });
  await giveBack(id, []);
  await tanvi.act().markReturned(id);
  await settle();
  await ana.library.useLibrary.getState().refresh();
  expect(covers()).toEqual({ [own.id]: COVER_B, [lentId]: FRONT });
});

test('the lender’s cover replaces one looked up, and nothing replaces it', async () => {
  await meet();
  const id = await lend();
  ana.mesh.loseFiles(1);
  await ana.act().accept(id);
  await settle();
  const lentId = ana.loan().bookId;
  const { useLibrary, keepFoundCover } = ana.library;
  const worn = () => useLibrary.getState().covers[lentId];
  expect(await keepFoundCover(lentId, FOUND)).toBe(true);
  expect(worn()).toBe(FOUND);
  jest.advanceTimersByTime(tanvi.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(worn()).toBe(FRONT);
  const { title, author, totalPages, binding } = useLibrary
    .getState()
    .books.find(b => b.id === lentId)!;
  for (const cover of [COVER_B, null])
    await useLibrary
      .getState()
      .editBook(lentId, { title, author, totalPages, binding }, cover);
  expect(worn()).toBe(FRONT);
  useLibrary.setState({ covers: {} });
  expect(await keepFoundCover(lentId, FOUND)).toBe(false);
  await useLibrary.getState().refresh();
  expect(worn()).toBe(FRONT);
});

async function giveBack(
  id: string,
  pages: string[],
  pass: Loan['pass'] = { later: false, name: false },
) {
  await ana.act().giveBack(id, { ...NO_PICK, rating: false }, { pages, pass });
  await settle();
}

/** The owner's answer to what came back: all of it but these pages and these `leftKey`s. */
async function sayYes(id: string, notPages: number[] = [], not: string[] = []) {
  const loan = tanvi.act().loans.find(l => l.id === id)!;
  const shown = await tanvi.files.waitingPagesOf(loan);
  const keep = [
    ...shown.filter(p => !notPages.includes(p.page.page)).map(p => p.name),
    ...tanvi.rules
      .leftThings(loan.extras ?? {})
      .map(thing => thing.key)
      .filter(key => !not.includes(key)),
  ];
  await tanvi.act().putInBook(id, shown, new Set(keep));
  return shown;
}

test('a draft is never lent, nor given back', async () => {
  await meet();
  const [draft] = await addPages(tanvi, page(12, { draft: true }));
  const id = await lend({ pages: [draft!] });
  await ana.act().accept(id);
  await settle();
  expect((await inside(id)).pages).toEqual([]);
  const [hers] = await addPages(ana, page(90, { draft: true }));
  await ana.db.execute(
    "INSERT INTO book_quotes (id, book_id, text, created_at, draft) VALUES ('q', ?, 'Half', 1, 1)",
    [ana.loan().bookId],
  );
  await ana
    .act()
    .giveBack(
      id,
      { ...NO_PICK, quotes: true },
      { pages: [hers!], pass: { later: false, name: false } },
    );
  await settle();
  expect(waiting(ana)).toBe(0);
  expect(tanvi.act().loans.find(l => l.id === id)!.extras).toEqual({});
});

test('what is unticked goes from the owner’s phone, and a late page asks again', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const ids = await addPages(ana, page(90), page(91), page(92));
  // The last one is lost on the way, once.
  let lose = true;
  const send = jest.mocked(ana.mesh.sendFile).getMockImplementation()!;
  jest.spyOn(ana.mesh, 'sendFile').mockImplementation((peer, bytes, name) => {
    if (lose && name.includes(ids[2]!)) {
      lose = false;
      tanvi.mesh.loseFiles(1);
    }
    return send(peer, bytes, name);
  });
  await giveBack(id, ids, { later: true, name: true });
  await tanvi.act().markReturned(id);
  await settle();
  const loan = () => tanvi.act().loans.find(l => l.id === id)!;
  const files = () => tanvi.files.useLoanFiles.getState().files[id] ?? [];
  const waits = () => tanvi.rulesOfFiles.waitingFor(loan(), files());
  expect(waits()).toBe(2);
  // Not said yes to: a later reader gets none of it.
  const early = await lend({ earlier: true });
  expect(
    (tanvi.files.useLoanFiles.getState().files[early] ?? []).filter(
      f => f.kind === 'page',
    ),
  ).toEqual([]);
  await tanvi.act().withdraw(early);

  await sayYes(id, [91]);
  const inBook = () =>
    tanvi.pages.useBookPages
      .getState()
      .pages[tanvi.book().id]!.map(p => p.page);
  expect(inBook()).toEqual([90]);
  expect(waits()).toBe(0);
  const { rows } = await tanvi.db.execute(
    "SELECT body FROM loan_files WHERE loan_id = ? AND way = 'in'",
    [id],
  );
  expect(rows.map(row => row.body)).toEqual(['', '']);

  jest.advanceTimersByTime(ana.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(waits()).toBe(1);
  await sayYes(id);
  expect(inBook()).toEqual([90, 92]);
  // Ana keeps every page.
  expect((await ana.db.execute('SELECT id FROM book_pages')).rows).toHaveLength(
    3,
  );
});

test('quotes, words and the rating wait too, and only those kept stay', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const extras = {
    rating: 4.5,
    quotes: [{ text: 'One', page: 205 }],
    words: [{ word: 'Chagrin', meaning: null, page: 142 }],
  };
  await tanvi.loans.handleLoanSignal(
    ana.address,
    {
      rc: 'loan',
      id,
      t: 'giveback',
      extras,
      pass: { later: true, name: true },
    },
    1,
  );
  const loan = () => tanvi.act().loans.find(l => l.id === id)!;
  expect(tanvi.rules.stillIn(loan().extras!)).toEqual({});
  await tanvi.act().markReturned(id);
  await sayYes(id, [], ['word 0']);
  expect(loan().extras).toEqual({ rating: 4.5, quotes: extras.quotes });
});

test('pages come back in the borrower’s name, and what was lent goes from their phone', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const [mine] = await addPages(ana, page(90), page(91));
  await giveBack(id, [mine!]);
  const bookId = tanvi.book().id;
  await tanvi.act().markReturned(id);
  await settle();
  // It waits, out of the book, until Tanvi says yes.
  expect(tanvi.pages.useBookPages.getState().pages[bookId] ?? []).toEqual([]);
  await sayYes(id);
  const pages = tanvi.pages.useBookPages.getState().pages[bookId]!;
  expect(pages).toHaveLength(1);
  expect(pages[0]).toMatchObject({
    page: 90,
    leftBy: { name: 'Ana', loanId: id },
  });
  expect((await inside(id)).front).toBeNull();
  // The borrower's own pages stay with them.
  const own = await ana.db.execute('SELECT id FROM book_pages');
  expect(own.rows).toHaveLength(2);
});

test('a page still on its way when the book is back arrives afterwards', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const [mine] = await addPages(ana, page(90));
  tanvi.mesh.loseFiles(1);
  await giveBack(id, [mine!]);
  await tanvi.act().markReturned(id);
  await settle();
  expect(waiting(ana)).toBe(1);
  jest.advanceTimersByTime(ana.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(waiting(ana)).toBe(0);
  await sayYes(id);
  const bookId = tanvi.book().id;
  expect(tanvi.pages.useBookPages.getState().pages[bookId]).toHaveLength(1);
});

test('the lender’s tabs and the reader’s own stick out of a borrowed book until it is back', async () => {
  const tab = (id: string) => [
    {
      id,
      item: { kind: 'tab' as const, colour: 'neon-Pink' as const },
      side: 'right' as const,
      at: 0.5,
    },
  ];
  await meet();
  const [sent] = await addPages(tanvi, page(12, { stuck: tab('t1') as any }));
  const id = await lend({ pages: [sent!] });
  await ana.act().accept(id);
  await settle();
  await addPages(ana, page(40, { stuck: tab('t2') as any }));
  const bookId = ana.loan().bookId;
  const stuck = () => ana.pages.useBookPages.getState().stuck[bookId];
  expect(stuck()).toMatchObject({
    worn: true,
    pages: [{ page: 40 }, { page: 12 }],
  });
  await giveBack(id, []);
  await tanvi.act().markReturned(id);
  await settle();
  await ana.pages.useBookPages.getState().loadStuck();
  expect(stuck()).toBeUndefined();
});

test('both phones know how many pages are still on their way, also once the book is back', async () => {
  await meet();
  const id = await lend();
  await ana.act().accept(id);
  await settle();
  const ids = await addPages(ana, page(90), page(91));
  const left = (phone: Phone) =>
    phone.rulesOfFiles.pagesOnTheWay(
      phone.act().loans.find(l => l.id === id)!,
      phone.files.useLoanFiles.getState().files[id] ?? [],
      Date.now(),
    );
  expect(left(tanvi)).toBeNull();
  tanvi.mesh.loseFiles(1);
  await giveBack(id, ids);
  await tanvi.act().markReturned(id);
  await settle();
  expect(left(ana)).toEqual({ there: 1, all: 2 });
  expect(left(tanvi)).toEqual({ there: 1, all: 2 });
  jest.advanceTimersByTime(ana.files.TRY_AGAIN_MS + 2000);
  await settle();
  expect(left(ana)).toBeNull();
  expect(left(tanvi)).toBeNull();
});

test.each([
  [undefined, []],
  [{ later: false, name: true }, []],
  [{ later: true, name: false }, [null]],
  [{ later: true, name: true }, ['Ana']],
])(
  'what an earlier reader left goes on only as they said: %j',
  async (pass, names) => {
    await meet();
    const id = await lend();
    await ana.act().accept(id);
    await settle();
    const [mine] = await addPages(ana, page(90));
    await giveBack(id, [mine!], pass);
    await tanvi.act().markReturned(id);
    await settle();
    await sayYes(id);
    const again = await lend({ earlier: true });
    await ana.act().accept(again);
    await settle();
    const copy = await inside(again);
    expect(copy.pages.map(p => p.earlier?.name)).toEqual(names);
  },
);

test('what the owner took out of the book isn’t lent on', async () => {
  await meet();
  const id = await lend();
  const quotes = [
    { text: 'One', page: 1 },
    { text: 'Two', page: 2 },
  ];
  const back: LoanSignal = {
    rc: 'loan',
    id,
    t: 'giveback',
    extras: { quotes },
    pass: { later: true, name: false },
    have: [],
  };
  await tanvi.loans.handleLoanSignal(ana.address, back, 1);
  await tanvi.act().markReturned(id);
  await sayYes(id);
  await tanvi.act().keepLeft(id, 'quote 0', false);
  const again = await lend({ earlier: true });
  await ana.act().accept(again);
  await settle();
  expect((await inside(again)).earlier).toEqual([
    { name: null, extras: { quotes: [{ text: 'Two', page: 2 }] } },
  ]);
});
