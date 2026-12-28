// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  mistCapsule,
  nextMistTone,
  retryDelay,
  syncProblem,
  syncProblemText,
  syncTone,
} from '../../src/domain/syncHealth';
import type {
  PermissionState,
  SyncProblem,
  SyncStatus,
} from '../../src/domain/syncHealth';

const fine = { access: 'allowed' as const, bluetoothOn: true };

describe('syncProblem', () => {
  test('running with access and the radio on is fine', () => {
    expect(syncProblem({ status: 'on', ...fine })).toBeNull();
  });

  test('off comes first, whatever the phone allows: nobody has started sync', () => {
    const states: PermissionState[] = [
      'allowed',
      'askable',
      'blocked',
      'unavailable',
    ];
    for (const access of states)
      for (const bluetoothOn of [true, false, null])
        expect(syncProblem({ status: 'off', access, bluetoothOn })).toBe(
          'sync_off',
        );
  });

  test('access comes before the radio, and askable before blocked', () => {
    expect(
      syncProblem({ status: 'on', access: 'askable', bluetoothOn: false }),
    ).toBe('access_askable');
    expect(
      syncProblem({ status: 'failed', access: 'blocked', bluetoothOn: false }),
    ).toBe('access_blocked');
  });

  test('a refusal not yet checked needs Settings; once allowed it is starting again', () => {
    expect(
      syncProblem({
        status: 'bluetooth_denied',
        access: null,
        bluetoothOn: null,
      }),
    ).toBe('access_blocked');
    expect(
      syncProblem({
        status: 'bluetooth_denied',
        access: 'allowed',
        bluetoothOn: true,
      }),
    ).toBe('starting');
  });

  test('the radio off shows while running, starting or failed', () => {
    const statuses: SyncStatus[] = ['on', 'starting', 'failed'];
    for (const status of statuses)
      expect(
        syncProblem({ status, access: 'allowed', bluetoothOn: false }),
      ).toBe('bluetooth_off');
  });

  test('a radio the phone could not report is not called off', () => {
    expect(
      syncProblem({ status: 'on', access: 'allowed', bluetoothOn: null }),
    ).toBeNull();
  });

  test('a phone with no Bluetooth at all shows no radio problem', () => {
    expect(
      syncProblem({
        status: 'on',
        access: 'unavailable',
        bluetoothOn: false,
      }),
    ).toBeNull();
  });

  test('failed and starting, with everything else fine', () => {
    expect(syncProblem({ status: 'failed', ...fine })).toBe('not_running');
    expect(syncProblem({ status: 'starting', ...fine })).toBe('starting');
    expect(
      syncProblem({ status: 'failed', access: null, bluetoothOn: null }),
    ).toBe('not_running');
  });
});

describe('syncProblemText', () => {
  const problems: SyncProblem[] = [
    'sync_off',
    'access_askable',
    'access_blocked',
    'bluetooth_off',
    'not_running',
    'starting',
  ];

  test.each(['ios', 'android'])('every problem has words on %s', os => {
    for (const problem of problems) {
      const text = syncProblemText(problem, os);
      expect(text.line).not.toBe('');
      expect(text.title).not.toBe('');
      expect(text.error).not.toBe('');
      expect(text.action === null).toBe(text.actionLabel === null);
    }
  });

  test('Android turns Bluetooth on; iOS can only point to Control Centre', () => {
    expect(syncProblemText('bluetooth_off', 'android')).toMatchObject({
      action: 'turnOn',
      actionLabel: 'Turn on',
    });
    const ios = syncProblemText('bluetooth_off', 'ios');
    expect(ios.action).toBeNull();
    expect(ios.message).toContain('Control Centre');
  });

  test('each fix has its button', () => {
    expect(syncProblemText('access_askable', 'ios').action).toBe('ask');
    expect(syncProblemText('access_blocked', 'ios').action).toBe('settings');
    expect(syncProblemText('not_running', 'android').action).toBe('retry');
    expect(syncProblemText('starting', 'android').action).toBeNull();
  });
});

describe('retryDelay', () => {
  test('backs off, then holds at a minute', () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(retryDelay)).toEqual([
      2_000, 5_000, 15_000, 30_000, 60_000, 60_000, 60_000,
    ]);
  });

  test('a bad attempt count starts from the beginning', () => {
    expect(retryDelay(-3)).toBe(2_000);
  });
});

describe('syncTone', () => {
  it('is red for sync that is off, and for every Bluetooth problem', () => {
    expect(syncTone('sync_off')).toBe('alarm');
    expect(syncTone('access_askable')).toBe('alarm');
    expect(syncTone('access_blocked')).toBe('alarm');
    expect(syncTone('bluetooth_off')).toBe('alarm');
  });
  it('is amber when sync is down for another reason', () => {
    expect(syncTone('not_running')).toBe('struggle');
  });
  it('has no colour while starting or with no problem', () => {
    expect(syncTone('starting')).toBeNull();
    expect(syncTone(null)).toBeNull();
  });
});

describe('nextMistTone', () => {
  it('flashes green once sync runs after red or amber', () => {
    expect(nextMistTone('alarm', null)).toEqual({
      tone: null,
      recovered: true,
    });
    expect(nextMistTone('struggle', null)).toEqual({
      tone: null,
      recovered: true,
    });
  });
  it('keeps its colour while sync is starting', () => {
    expect(nextMistTone('struggle', 'starting')).toEqual({
      tone: 'struggle',
      recovered: false,
    });
    expect(nextMistTone(null, 'starting')).toEqual({
      tone: null,
      recovered: false,
    });
  });
  it('follows the problem otherwise, without a flash', () => {
    expect(nextMistTone(null, null).recovered).toBe(false);
    expect(nextMistTone(null, 'bluetooth_off')).toEqual({
      tone: 'alarm',
      recovered: false,
    });
    expect(nextMistTone('alarm', 'not_running')).toEqual({
      tone: 'struggle',
      recovered: false,
    });
  });
});

describe('mistCapsule', () => {
  it('says nothing with the usual mist', () => {
    expect(mistCapsule('normal', null)).toBeNull();
    expect(mistCapsule('normal', 'bluetooth_off')).toBeNull();
  });
  it('names the Bluetooth problem on red, with its fix', () => {
    expect(mistCapsule('alarm', 'access_askable')).toEqual({
      text: "Stoddle can't use Bluetooth",
      fix: 'access_askable',
    });
    expect(mistCapsule('alarm', 'access_blocked')).toEqual({
      text: "Stoddle can't use Bluetooth",
      fix: 'access_blocked',
    });
    expect(mistCapsule('alarm', 'bluetooth_off')).toEqual({
      text: 'Bluetooth is off',
      fix: 'bluetooth_off',
    });
  });
  it('says sync is down on amber, with its fix', () => {
    expect(mistCapsule('struggle', 'not_running')).toEqual({
      text: 'Not looking for phones',
      fix: 'not_running',
    });
  });
  it('has nothing to fix while a retry starts', () => {
    expect(mistCapsule('struggle', 'starting')).toEqual({
      text: 'Trying again…',
      fix: null,
    });
    expect(mistCapsule('alarm', 'starting')?.fix).toBeNull();
  });
  it('says sync is back on green, with nothing to fix', () => {
    expect(mistCapsule('recovered', null)).toEqual({
      text: 'Sync is on',
      fix: null,
    });
  });
});
