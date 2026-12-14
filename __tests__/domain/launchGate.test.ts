// SPDX-License-Identifier: AGPL-3.0-or-later
import { LAUNCH_COVER_CAP_MS, launchReady } from '../../src/domain/launchGate';

const ready = {
  base: true,
  libraryLoaded: true,
  coversWanted: 3,
  coversLoaded: 3,
  waitedMs: 0,
};

describe('launchReady', () => {
  it('waits while the app itself is still opening', () => {
    expect(launchReady({ ...ready, base: false, waitedMs: 5000 })).toBe(false);
  });

  it('waits for the library to load', () => {
    expect(launchReady({ ...ready, libraryLoaded: false })).toBe(false);
  });

  it('waits until every wanted cover has drawn', () => {
    expect(launchReady({ ...ready, coversLoaded: 2, waitedMs: 200 })).toBe(
      false,
    );
    expect(launchReady(ready)).toBe(true);
  });

  it('opens at once when there are no covers to wait for', () => {
    expect(launchReady({ ...ready, coversWanted: 0, coversLoaded: 0 })).toBe(
      true,
    );
  });

  it('keeps waiting for the reading cover past 3 s, while the logo turns', () => {
    expect(launchReady({ ...ready, coversWanted: 1, coversLoaded: 0, waitedMs: 3000 })).toBe(
      false,
    );
  });

  it('opens anyway once the covers have had 8 s', () => {
    expect(LAUNCH_COVER_CAP_MS).toBe(8000);
    expect(
      launchReady({ ...ready, coversLoaded: 0, waitedMs: LAUNCH_COVER_CAP_MS }),
    ).toBe(true);
  });

  it('opens anyway once the library has had 8 s', () => {
    expect(
      launchReady({ ...ready, libraryLoaded: false, waitedMs: LAUNCH_COVER_CAP_MS }),
    ).toBe(true);
  });
});
