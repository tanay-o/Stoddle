// SPDX-License-Identifier: AGPL-3.0-or-later
// Talks to Google Play's publishing API for this app, with Node's own modules only. The package
// is the applicationId in android/app/build.gradle, so a fork publishes its own app. The service
// account key never touches a file or the repo; it comes, base64-encoded, from:
//   PLAY_SERVICE_ACCOUNT   an environment variable (any system, or CI's secret store), else
//   the macOS login Keychain entry PLAY_KEYCHAIN_SERVICE names (default "stoddle-play-publisher"),
//   added with -T "" so macOS asks on every read.
// See "Play publishing from the terminal" in docs/RELEASING.md.
//
//   node scripts/play.mjs check
//       shows the tracks and the releases on them; changes nothing
//   node scripts/play.mjs upload <file.aab> --track internal|alpha [--notes "..."] [--draft]
//       uploads the bundle and puts it on the track (alpha is Play's name for Closed testing)
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { request } from 'node:https';
import { userInfo } from 'node:os';

function fail(message) {
  console.error(`play: ${message}`);
  process.exit(1);
}

const gradle = readFileSync(
  new URL('../android/app/build.gradle', import.meta.url),
  'utf8',
);
const PACKAGE = gradle.match(/applicationId\s+["']([\w.]+)["']/)?.[1];
if (!PACKAGE) fail('no applicationId in android/app/build.gradle.');
const KEYCHAIN_SERVICE =
  process.env.PLAY_KEYCHAIN_SERVICE || 'stoddle-play-publisher';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}`;
const UPLOAD = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PACKAGE}`;
const TRACKS = ['internal', 'alpha'];

function storedKey() {
  if (process.env.PLAY_SERVICE_ACCOUNT) return process.env.PLAY_SERVICE_ACCOUNT;
  if (process.platform !== 'darwin') {
    fail('set PLAY_SERVICE_ACCOUNT to the base64 service account key.');
  }
  try {
    return execFileSync(
      'security',
      [
        'find-generic-password',
        '-a',
        userInfo().username,
        '-s',
        KEYCHAIN_SERVICE,
        '-w',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
  } catch {
    fail(
      `no "${KEYCHAIN_SERVICE}" key in the Keychain, or the prompt was denied. Or set PLAY_SERVICE_ACCOUNT.`,
    );
  }
}

function serviceAccount() {
  const stored = storedKey();
  try {
    const key = JSON.parse(Buffer.from(stored, 'base64').toString('utf8'));
    if (!key.client_email || !key.private_key) throw new Error();
    return key;
  } catch {
    // Never print the stored value: it is the key.
    fail(
      'the stored service account key is not base64 JSON with a private key.',
    );
  }
}

const base64url = data => Buffer.from(data).toString('base64url');

async function accessToken() {
  const key = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = key.token_uri ?? 'https://oauth2.googleapis.com/token';
  const unsigned = `${base64url(
    JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
  )}.${base64url(
    JSON.stringify({
      iss: key.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const signature = createSign('RSA-SHA256')
    .update(unsigned)
    .sign(key.private_key, 'base64url');
  const response = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    fail(
      `Google refused the service account (${response.status} ${
        body.error ?? ''
      }).`,
    );
  }
  return body.access_token;
}

async function api(token, method, path, json) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(json ? { 'Content-Type': 'application/json' } : {}),
    },
    body: json ? JSON.stringify(json) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    let reason = text;
    try {
      reason = JSON.parse(text).error?.message ?? text;
    } catch {}
    throw new Error(`${method} ${path}: ${response.status} ${reason}`);
  }
  return text ? JSON.parse(text) : {};
}

// fetch() gives up waiting for headers after five minutes; a large bundle can take longer.
function uploadBundle(token, editId, file) {
  const size = statSync(file).size;
  return new Promise((resolve, reject) => {
    const req = request(
      `${UPLOAD}/edits/${editId}/bundles?uploadType=media`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/octet-stream',
          'Content-Length': size,
        },
      },
      res => {
        let text = '';
        res.on('data', chunk => (text += chunk));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300)
            resolve(JSON.parse(text));
          else {
            let reason = text;
            try {
              reason = JSON.parse(text).error?.message ?? text;
            } catch {}
            reject(new Error(`bundle upload: ${res.statusCode} ${reason}`));
          }
        });
      },
    );
    req.on('error', reject);
    let sent = 0;
    let shown = -1;
    const stream = createReadStream(file);
    stream.on('data', chunk => {
      sent += chunk.length;
      const percent = Math.floor((sent / size) * 10) * 10;
      if (percent !== shown) {
        shown = percent;
        process.stdout.write(`  uploaded ${percent}%\n`);
      }
    });
    stream.on('error', reject);
    stream.pipe(req);
  });
}

function describe(track) {
  const releases = track.releases ?? [];
  if (releases.length === 0) return `  ${track.track}: no releases`;
  return releases
    .map(
      r =>
        `  ${track.track}: ${r.name ?? '(no name)'}, builds ${
          (r.versionCodes ?? []).join(', ') || '-'
        }, ${r.status}`,
    )
    .join('\n');
}

// An edit is Play's draft of changes: nothing is visible until it is committed.
async function withEdit(token, work, { commit }) {
  const edit = await api(token, 'POST', '/edits');
  try {
    const result = await work(edit.id);
    if (commit) await api(token, 'POST', `/edits/${edit.id}:commit`);
    else await api(token, 'DELETE', `/edits/${edit.id}`);
    return result;
  } catch (error) {
    await api(token, 'DELETE', `/edits/${edit.id}`).catch(() => {});
    throw error;
  }
}

function option(args, name) {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'check') {
    const token = await accessToken();
    await withEdit(
      token,
      async id => {
        const details = await api(token, 'GET', `/edits/${id}/details`);
        const { tracks = [] } = await api(token, 'GET', `/edits/${id}/tracks`);
        console.log(
          `Connected to ${PACKAGE} (listing language ${details.defaultLanguage}).`,
        );
        console.log(tracks.map(describe).join('\n') || '  no tracks yet');
      },
      { commit: false },
    );
    return;
  }
  if (command === 'upload') {
    const file = args[0];
    const track = option(args, '--track');
    const notes = option(args, '--notes');
    const draft = args.includes('--draft');
    if (!file || !file.endsWith('.aab')) fail('upload needs an .aab file.');
    if (!TRACKS.includes(track))
      fail(`--track must be one of: ${TRACKS.join(', ')}.`);
    statSync(file);
    const token = await accessToken();
    await withEdit(
      token,
      async id => {
        const details = await api(token, 'GET', `/edits/${id}/details`);
        console.log(`Uploading ${file} ...`);
        const bundle = await uploadBundle(token, id, file);
        console.log(`Play accepted build ${bundle.versionCode}.`);
        const release = {
          versionCodes: [String(bundle.versionCode)],
          status: draft ? 'draft' : 'completed',
          ...(notes
            ? {
                releaseNotes: [
                  { language: details.defaultLanguage, text: notes },
                ],
              }
            : {}),
        };
        const result = await api(token, 'PUT', `/edits/${id}/tracks/${track}`, {
          track,
          releases: [release],
        });
        console.log(describe(result));
      },
      { commit: true },
    );
    console.log(
      draft
        ? 'Saved as a draft release in Play Console.'
        : 'Rolled out to testers.',
    );
    return;
  }
  fail(
    'usage: node scripts/play.mjs check | upload <file.aab> --track internal|alpha [--notes "..."] [--draft]',
  );
}

main().catch(error => fail(error.message));
