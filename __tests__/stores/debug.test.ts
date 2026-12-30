// SPDX-License-Identifier: AGPL-3.0-or-later
/** The Debug screen's list of a circle's documents and their sizes (step 12a, 2026-12-30). */
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { configureDebug, useDebug } from '../../src/stores/debug';

let mesh: FakeMeshService;
let circle: string;

beforeEach(async () => {
  mesh = new FakeMeshNetwork().createDevice('off1me');
  await mesh.start();
  circle = await mesh.createCircle('Sizes');
  configureDebug(mesh);
  await mesh.mapSet(circle, 'room', 'meta', 'a', { kind: 'text', value: 'x' });
  await mesh.mapSet(circle, 'rsvp', 'responses', 'b', {
    kind: 'text',
    value: 'x'.repeat(500),
  });
});

test("lists the circle's documents with their sizes, largest first", async () => {
  await useDebug.getState().showSizes(circle);
  const sizes = useDebug.getState().sizes!;
  const named = sizes.filter(s => ['room', 'rsvp'].includes(s.doc));
  expect(named.map(s => s.doc)).toEqual(['rsvp', 'room']);
  expect(named[0].bytes).toBeGreaterThan(500);
});

test('a document that can\'t be measured is left out, and the rest still show', async () => {
  const docSize = mesh.docSize.bind(mesh);
  jest
    .spyOn(mesh, 'docSize')
    .mockImplementation((c, doc) =>
      doc === 'rsvp' ? Promise.reject(new Error('no')) : docSize(c, doc),
    );
  await useDebug.getState().showSizes(circle);
  const docs = useDebug.getState().sizes!.map(s => s.doc);
  expect(docs).toContain('room');
  expect(docs).not.toContain('rsvp');
});
