// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  GEMS,
  dialGems,
  earnedGems,
  moveGem,
  newlyEarned,
  parseGemList,
  parsePrefs,
} from '../../src/domain/gems';

const none = { inSharedCircle: false, meetupFromSomeoneElse: false };

describe('gems', () => {
  it('starts every phone with Shelf, Messages, Circles and Me, in that order', () => {
    expect(earnedGems(none, [])).toEqual(['log', 'people', 'circles', 'me']);
  });

  it('earns Events in a circle with someone else, or from someone else’s meetup', () => {
    expect(earnedGems({ ...none, inSharedCircle: true }, [])).toEqual([
      'log',
      'people',
      'circles',
      'events',
      'me',
    ]);
    expect(earnedGems({ ...none, meetupFromSomeoneElse: true }, [])).toContain(
      'events',
    );
  });

  it('keeps a gem once earned, even after leaving the circle', () => {
    expect(earnedGems(none, ['events'])).toContain('events');
  });

  it('says which gems are new since the last launch', () => {
    expect(
      newlyEarned(['circles', 'log', 'me'], ['circles', 'log', 'events', 'me']),
    ).toEqual(['events']);
    expect(
      newlyEarned(
        ['circles', 'log', 'events', 'me'],
        ['circles', 'log', 'events', 'me'],
      ),
    ).toEqual([]);
  });

  it('lays out the earned gems in the default order', () => {
    expect(
      dialGems(['circles', 'log', 'events', 'me'], { order: [], hidden: [] }),
    ).toEqual(['log', 'circles', 'events', 'me']);
  });

  it('follows the chosen order, adding newly earned gems where they belong by default', () => {
    expect(
      dialGems(['circles', 'log', 'events', 'me'], {
        order: ['me', 'log', 'circles'],
        hidden: [],
      }),
    ).toEqual(['me', 'log', 'circles', 'events']);
  });

  it('hides what you turned off, but never Me', () => {
    expect(
      dialGems(['circles', 'log', 'events', 'me'], {
        order: [],
        hidden: ['events', 'me', 'circles'],
      }),
    ).toEqual(['log', 'me']);
  });

  it('never shows a gem you have not earned, whatever the saved choices say', () => {
    expect(
      dialGems(['circles', 'log', 'me'], {
        order: ['events', 'me'],
        hidden: [],
      }),
    ).toEqual(['me', 'log', 'circles']);
  });

  it('moves a gem up or down, staying in bounds', () => {
    const order = ['circles', 'log', 'events', 'me'] as const;
    expect(moveGem([...order], 'events', -1)).toEqual([
      'circles',
      'events',
      'log',
      'me',
    ]);
    expect(moveGem([...order], 'circles', -1)).toEqual([...order]);
    expect(moveGem([...order], 'me', 1)).toEqual([...order]);
  });

  it('reads saved lists and choices, dropping anything unknown', () => {
    expect(parseGemList('["events","nope",3]')).toEqual(['events']);
    expect(parseGemList('not json')).toEqual([]);
    expect(parsePrefs('{"order":["log","x"],"hidden":["circles"]}')).toEqual({
      order: ['log'],
      hidden: ['circles'],
    });
    expect(parsePrefs(null)).toEqual({ order: [], hidden: [] });
  });

  it('names every gem’s tab and how to earn the locked ones', () => {
    expect(GEMS.map(g => g.route)).toEqual([
      'Log',
      'Messages',
      'Circles',
      'Events',
      'Me',
    ]);
    expect(GEMS.find(g => g.id === 'events')?.hint).toMatch(/circle/);
  });
});
