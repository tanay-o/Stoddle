// SPDX-License-Identifier: AGPL-3.0-or-later
import { create } from 'zustand';

import { memberDocName } from '../domain/docs';
import { largestFirst } from '../domain/docSizes';
import type { DocSize } from '../domain/docSizes';
import type {
  DocNameProbe,
  MeshDebugEntry,
  MeshDebugInfo,
  MeshService,
} from '../mesh/MeshService';

const MAX_EVENTS = 50;

interface DebugState {
  events: MeshDebugEntry[];
  neighbors: string[];
  info: MeshDebugInfo | null;
  probe: DocNameProbe | null;
  /** This phone's own reading doc as the SDK's docJson returns it, to check its real shape on a phone. */
  readingDoc: string | null;
  /** The open circle's documents, largest first (2026-12-30). */
  sizes: DocSize[] | null;
  refresh(): Promise<void>;
  probeMemberDocName(address: string): Promise<void>;
  showReadingDoc(circle: string, address: string): Promise<void>;
  showSizes(circle: string): Promise<void>;
}

const MAX_DOC_CHARS = 4000;

let mesh: MeshService | null = null;

export const useDebug = create<DebugState>()(set => ({
  events: [],
  neighbors: [],
  info: null,
  probe: null,
  readingDoc: null,
  sizes: null,

  async refresh() {
    if (!mesh) return;
    try {
      set({ info: await mesh.debugInfo() });
    } catch {
      set({ info: null });
    }
  },

  async probeMemberDocName(address) {
    if (mesh) set({ probe: await mesh.probeDocName(memberDocName(address)) });
  },

  async showReadingDoc(circle, address) {
    if (!mesh) return;
    try {
      const json = JSON.stringify(
        await mesh.docJson(circle, memberDocName(address)),
        null,
        2,
      );
      set({
        readingDoc:
          json.length > MAX_DOC_CHARS
            ? `${json.slice(0, MAX_DOC_CHARS)}\n…`
            : json,
      });
    } catch (error) {
      set({
        readingDoc: `Could not read it: ${
          error instanceof Error ? error.message : String(error)
        }`,
      });
    }
  },

  async showSizes(circle) {
    const service = mesh;
    if (!service) return;
    const docs = await service.listDocs(circle).catch(() => []);
    const sizes = await Promise.all(
      docs.map(async doc => ({
        doc,
        bytes: await service.docSize(circle, doc).catch(() => null),
      })),
    );
    set({
      sizes: largestFirst(
        sizes.filter((s): s is DocSize => s.bytes !== null),
      ),
    });
  },
}));

/** Adds the app's own line to the Debug screen's events, newest first. */
export function noteDebug(type: string, detail: string, at = Date.now()): void {
  useDebug.setState(state => ({
    events: [{ at, type, detail }, ...state.events].slice(0, MAX_EVENTS),
  }));
}

/** Call before the mesh starts, so the earliest events are captured. */
export function configureDebug(service: MeshService): void {
  mesh = service;
  service.onDebug(entry => {
    useDebug.setState(state => ({
      events: [entry, ...state.events].slice(0, MAX_EVENTS),
    }));
  });
  service.on('neighbor_seen', ({ address }) => {
    useDebug.setState(state =>
      state.neighbors.includes(address)
        ? state
        : { neighbors: [...state.neighbors, address] },
    );
  });
  service.on('neighbor_lost', ({ address }) => {
    useDebug.setState(state => ({
      neighbors: state.neighbors.filter(peer => peer !== address),
    }));
  });
}
