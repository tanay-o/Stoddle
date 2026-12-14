// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from 'zustand';

import {
  META_COLLECTION,
  CIRCLE_DOC,
  RSVP_DOC,
  fromJsonValue,
  memberDocName,
  shortAddress,
} from '../domain/docs';
import { responsesFromDoc } from '../domain/eventDocs';
import { eventsAttended } from '../domain/events';
import { MAIN_BOOK } from '../domain/circleBooks';
import { memberLogFromDoc } from '../domain/memberDoc';
import { memberStats, circleSummary } from '../domain/circleStats';
import type {
  MemberStats,
  CircleMemberStats,
  CircleSummary,
} from '../domain/circleStats';
import type { MemberLog } from '../domain/stats';
import type { Schedule } from '../domain/types';
import { useCircle } from './circle';
import { deviceTimeZone } from './device';
import { services } from './services';

/** Doc changes arrive in bursts while phones catch up, so recompute at most this often. */
export const STATS_DEBOUNCE_MS = 300;

interface StatsState {
  circleId: string | null;
  members: CircleMemberStats[];
  summary: CircleSummary | null;
  mine: MemberStats | null;
  /** This phone's own log in the circle, for the editable history. */
  myLog: MemberLog | null;
  /** Meetups this phone's member has checked in to in the circle. */
  myEventsAttended: number | null;
  refresh(): Promise<void>;
}

const EMPTY = {
  circleId: null,
  members: [],
  summary: null,
  mine: null,
  myLog: null,
  myEventsAttended: null,
};

export { deviceLocale, deviceTimeZone } from './device';

/** One refresh at a time; a request during one triggers one more pass. */
let inFlight: Promise<void> | null = null;
let dirty = false;

export const useStats = create<StatsState>()(set => ({
  ...EMPTY,

  async refresh() {
    if (inFlight) {
      dirty = true;
      return inFlight;
    }
    const run = async () => {
      do {
        dirty = false;
        const { circleId, book, bookId, members } = useCircle.getState();
        if (!circleId || !book || !bookId) {
          set({ ...EMPTY, circleId });
          continue;
        }
        const { mesh } = services();
        const me = mesh.address();
        const now = Date.now();
        const timeZone = deviceTimeZone();
        // Milestones exist only for the main book; the others run straight from start to finish.
        const schedule = (bookId === MAIN_BOOK
          ? fromJsonValue<Schedule>(
              await mesh
                .mapGet(circleId, CIRCLE_DOC, META_COLLECTION, 'schedule')
                .catch(() => null),
            )
          : null) ?? { milestones: [] };
        const logs = await Promise.all(
          members.map(async m =>
            memberLogFromDoc(
              await mesh
                .docJson(circleId, memberDocName(m.address))
                .catch(() => null),
              bookId,
            ),
          ),
        );
        const responses = responsesFromDoc(
          await mesh.docJson(circleId, RSVP_DOC).catch(() => null),
        );
        const rows: CircleMemberStats[] = members.map((m, i) => ({
          address: m.address,
          name: m.name ?? shortAddress(m.address),
          hidden: m.hidden,
          stats: memberStats(logs[i], book, schedule, now, timeZone),
        }));
        const mineIndex = members.findIndex(m => m.address === me);
        const current = useCircle.getState();
        if (current.circleId === circleId && current.bookId === bookId) {
          set({
            circleId,
            members: rows,
            summary: circleSummary(rows),
            mine: mineIndex >= 0 ? rows[mineIndex].stats : null,
            myLog: mineIndex >= 0 ? logs[mineIndex] : null,
            myEventsAttended: me ? eventsAttended(responses, me) : null,
          });
        }
      } while (dirty);
    };
    inFlight = run().finally(() => {
      inFlight = null;
    });
    return inFlight;
  },
}));

/** Registers listeners. Call once, before the mesh starts. */
export function attachStats(): void {
  const { mesh } = services();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      useStats
        .getState()
        .refresh()
        .catch(error => console.warn('[stats]', error));
    }, STATS_DEBOUNCE_MS);
  };
  mesh.on('doc_changed', e => {
    if (e.circle === useCircle.getState().circleId) schedule();
  });
  // The circle store reloads members, names and the book on its own events; follow it.
  useCircle.subscribe((state, previous) => {
    if (state.circleId !== previous.circleId)
      useStats.setState({ ...EMPTY, circleId: state.circleId });
    if (
      state.circleId !== previous.circleId ||
      state.members !== previous.members ||
      state.book !== previous.book ||
      state.bookId !== previous.bookId
    ) {
      schedule();
    }
  });
}
