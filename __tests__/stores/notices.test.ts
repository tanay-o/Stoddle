// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';

import type { Db } from '../../src/data/schema';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useCircles } from '../../src/stores/circles';
import { handleFriendSignal, useFriends } from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import {
  acceptNotice,
  declineNotice,
  useNoticeState,
  useNotices,
} from '../../src/stores/notices';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let mesh: FakeMeshService;
const initialIdentity = useIdentity.getState();
const card = { name: 'Bo', handle: 'bo' };

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  useFriends.getState().reset();
  useCircles.setState({ requests: [], joinRequests: [] });
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding(emptyDraft('Ana'));
  await useNoticeState.getState().load();
  jest.spyOn(mesh, 'sendDirect').mockResolvedValue('id');
});

test('a friend request waits as a notice; accepting clears it', async () => {
  await handleFriendSignal(
    'off1bo',
    { rc: 'friend', t: 'ask', days: 7, card },
    Date.now(),
  );
  const { result } = await renderHook(() => useNotices());
  expect(result.current.map(n => n.kind)).toEqual(['friend_request']);
  expect(result.current[0].title).toBe('Bo');
  await act(() => acceptNotice(result.current[0]));
  expect(useFriends.getState().stateOf('off1bo')).toBe('active');
  // Now a friendship made since notices began: news once, until seen.
  expect(result.current.map(n => n.kind)).toEqual(['friend_new']);
  await act(() => useNoticeState.getState().markSeen(result.current));
  expect(result.current).toEqual([]);
});

test('a circle invite can be declined from its notice', async () => {
  const decline = jest
    .spyOn(useCircles.getState(), 'declineRequest')
    .mockResolvedValue();
  useCircles.setState({
    requests: [{ from: 'off1cy', name: 'Cy', circleName: 'Sunday' }],
  });
  const { result } = await renderHook(() => useNotices());
  expect(result.current[0]).toMatchObject({
    kind: 'circle_invite',
    title: 'Sunday',
    line: 'Cy invited you',
  });
  await act(() => declineNotice(result.current[0]));
  expect(decline).toHaveBeenCalledWith({
    from: 'off1cy',
    name: 'Cy',
    circleName: 'Sunday',
  });
});

test('seen notices stay seen after a restart', async () => {
  await handleFriendSignal(
    'off1bo',
    { rc: 'friend', t: 'yes', days: 7, card },
    Date.now(),
  );
  await useFriends
    .getState()
    .ask('off1cy', useProfiles.getState().profiles[0].id, 7);
  await handleFriendSignal(
    'off1cy',
    { rc: 'friend', t: 'yes', days: 7, card: { name: 'Cy', handle: 'cy' } },
    Date.now() + 1,
  );
  const { result } = await renderHook(() => useNotices());
  expect(result.current.map(n => n.title)).toEqual(['Cy']);
  await act(() => useNoticeState.getState().markSeen(result.current));
  useNoticeState.setState({ seen: new Set() });
  await act(() => useNoticeState.getState().load());
  expect(result.current).toEqual([]);
});
