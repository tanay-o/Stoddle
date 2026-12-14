// SPDX-License-Identifier: AGPL-3.0-or-later
import { reportMailto, reportMessage } from '../../src/domain/report';

test('the report email is addressed to Stoddle, names the person and the version, and holds no address', () => {
  const url = reportMailto('report@stoddle.test', 'Asha', '1.0.0', '33');
  expect(url.startsWith('mailto:report@stoddle.test?')).toBe(true);
  const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
  expect(params.get('subject')).toBe('Report: Asha');
  expect(params.get('body')).toBe(
    'What happened (where, when, what was said):\n\n\n\nStoddle 1.0.0 (33)',
  );
  expect(url).not.toMatch(/off1/);
});

test('spaces and line breaks are encoded for the mail app', () => {
  const url = reportMailto('report@stoddle.test', 'Asha & Ravi', '1.0.0', '33');
  expect(url).toContain('subject=Report%3A%20Asha%20%26%20Ravi');
  expect(url).not.toContain(' ');
  expect(url).not.toContain('\n');
});

test('the question says the person is blocked, and offers email only when there is an address', () => {
  expect(reportMessage('Asha', true)).toBe(
    "Asha will be blocked on this phone, and you can email Stoddle about what happened. They won't be told.",
  );
  expect(reportMessage('Asha', false)).toBe(
    "Asha will be blocked on this phone. They won't be told.",
  );
});
