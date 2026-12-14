// SPDX-License-Identifier: AGPL-3.0-or-later
// Keeps one Appium session per phone open and takes commands over HTTP on 127.0.0.1:4799,
// so a test run can drive both phones step by step without reconnecting each time.
//   node session.mjs            (needs the env vars in phones.mjs)
//   ./rc android tap "Create a circle"   ./rc ios texts     ./rc android shot runs/x name
import { createServer } from 'node:http';
import { android, ios } from './phones.mjs';

const which = new Set((process.env.RC_PHONES ?? 'android,ios').split(','));
const phones = {};
if (which.has('android')) phones.android = await android();
if (which.has('ios')) phones.ios = await ios();
console.log('ready:', Object.keys(phones).join(', '));

const commands = {
  texts: phone => phone.texts(),
  has: (phone, text) => phone.has(text, { partial: true }),
  tap: async (phone, text, timeout) => (await phone.tap(text, { timeout: Number(timeout ?? 10_000) }), 'ok'),
  tappart: async (phone, text) => (await phone.tap(text, { partial: true }), 'ok'),
  /** Taps the last match: the tab bar comes after a header with the same title. */
  taplast: async (phone, text) => {
    await phone.find(text);
    const all = await phone.driver.$$(
      phone.platform === 'ios'
        ? `-ios predicate string:label == ${JSON.stringify(text)}`
        : `//*[@text=${JSON.stringify(text)} or @content-desc=${JSON.stringify(text)}]`,
    );
    await all[all.length - 1].click();
    return `ok (${all.length} matches)`;
  },
  type: async (phone, label, value) => {
    // A form row shows its label as text too; on iOS go for the field itself.
    const field =
      phone.platform === 'ios'
        ? await phone.driver.$(
            `-ios predicate string:label == ${JSON.stringify(label)} AND (type == "XCUIElementTypeTextField" OR type == "XCUIElementTypeTextView")`,
          )
        : await phone.find(label);
    await field.clearValue().catch(() => {});
    await field.setValue(value);
    return 'ok';
  },
  wait: async (phone, text, seconds) => {
    const started = Date.now();
    await phone.waitFor(text, Number(seconds ?? 120) * 1000, { partial: true });
    return `ok after ${Math.round((Date.now() - started) / 1000)} s`;
  },
  gone: async (phone, text, seconds) => {
    const deadline = Date.now() + Number(seconds ?? 120) * 1000;
    while (Date.now() < deadline) {
      if (!(await phone.has(text, { partial: true }))) return 'gone';
      await new Promise(r => setTimeout(r, 2000));
    }
    throw new Error(`"${text}" still on screen`);
  },
  shot: async (phone, dir, name) => {
    if (phone.platform !== 'android') return phone.shot(dir, name);
    // adb survives the UiAutomator2 helper being killed by the phone's battery saver.
    const { execFileSync } = await import('node:child_process');
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(dir, { recursive: true });
    const png = execFileSync('adb', ['-s', process.env.RC_ANDROID_SERIAL, 'exec-out', 'screencap', '-p'], {
      maxBuffer: 64 * 1024 * 1024,
    });
    const file = `${dir}/android-${name}.png`;
    writeFileSync(file, png);
    return file;
  },
  /** Opens a fresh session on this phone, after its automation helper died. */
  restart: async phone => {
    const fresh = phone.platform === 'ios' ? await ios() : await android();
    await phone.driver.deleteSession().catch(() => {});
    phones[phone.platform] = fresh;
    return 'restarted';
  },
  relaunch: async phone => (await phone.relaunch(), 'ok'),
  back: async phone => (await phone.driver.back(), 'ok'),
  home: async phone =>
    phone.platform === 'ios'
      ? (await phone.driver.execute('mobile: activateApp', { bundleId: 'com.apple.springboard' }), 'ok')
      : (await phone.driver.pressKeyCode(3), 'ok'),
  hidekeyboard: async phone => (await phone.driver.hideKeyboard().catch(() => {}), 'ok'),
  /** Accepts a system alert (permissions) on iOS; on Android taps the given button text. */
  alert: async (phone, button) => {
    if (phone.platform === 'ios') {
      await phone.driver.execute('mobile: alert', { action: 'accept', ...(button ? { buttonLabel: button } : {}) });
    } else {
      await phone.tap(button ?? 'Allow');
    }
    return 'ok';
  },
  source: phone => phone.driver.getPageSource(),
  /** Screen size in points (iOS) or pixels (Android), for swipe and tapxy. */
  size: async phone => JSON.stringify(await phone.driver.getWindowSize()),
  /** Drags from (x1, y1) to (x2, y2) over ms milliseconds, in the units `size` reports. */
  swipe: async (phone, x1, y1, x2, y2, ms) => {
    await phone.driver.performActions([
      {
        type: 'pointer',
        id: 'finger',
        parameters: { pointerType: 'touch' },
        actions: [
          { type: 'pointerMove', duration: 0, x: Number(x1), y: Number(y1) },
          { type: 'pointerDown', button: 0 },
          { type: 'pause', duration: 100 },
          { type: 'pointerMove', duration: Number(ms ?? 400), x: Number(x2), y: Number(y2) },
          { type: 'pointerUp', button: 0 },
        ],
      },
    ]);
    await phone.driver.releaseActions().catch(() => {});
    return 'ok';
  },
  tapxy: async (phone, x, y) => {
    await phone.driver.performActions([
      {
        type: 'pointer',
        id: 'finger',
        parameters: { pointerType: 'touch' },
        actions: [
          { type: 'pointerMove', duration: 0, x: Number(x), y: Number(y) },
          { type: 'pointerDown', button: 0 },
          { type: 'pause', duration: 80 },
          { type: 'pointerUp', button: 0 },
        ],
      },
    ]);
    await phone.driver.releaseActions().catch(() => {});
    return 'ok';
  },
};

createServer(async (req, res) => {
  const [, platform, cmd] = (req.url ?? '').split('/');
  let body = '';
  for await (const chunk of req) body += chunk;
  const args = body ? JSON.parse(body) : [];
  try {
    const phone = phones[platform];
    if (!phone) throw new Error(`no session for ${platform}`);
    const run = commands[cmd];
    if (!run) throw new Error(`unknown command ${cmd}`);
    const result = await run(phone, ...args);
    res.end(typeof result === 'string' ? result : JSON.stringify(result, null, 1));
  } catch (error) {
    res.statusCode = 500;
    res.end(String(error?.message ?? error).split('\n')[0]);
  }
}).listen(4799, '127.0.0.1');
