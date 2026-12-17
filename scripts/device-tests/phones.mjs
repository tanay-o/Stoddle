// SPDX-License-Identifier: AGPL-3.0-or-later
// Opens Appium sessions on the two phones. Device IDs and the signing team come from the
// environment, so none of them are ever written into the repo:
//   RC_ANDROID_SERIAL  `adb devices`
//   RC_IOS_UDID        `xcrun devicectl list devices`
//   RC_IOS_TEAM        the Apple team that signs WebDriverAgent
import { mkdirSync, writeFileSync } from 'node:fs';
import { remote } from 'webdriverio';

const APP_ID = 'com.dankat.stoddle';

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} first (see the top of phones.mjs).`);
  return value;
}

const connection = { hostname: '127.0.0.1', port: 4723, logLevel: 'error' };

export async function android() {
  const driver = await remote({
    ...connection,
    capabilities: {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:udid': env('RC_ANDROID_SERIAL'),
      'appium:appPackage': APP_ID,
      'appium:appActivity': '.MainActivity',
      'appium:noReset': true,
      'appium:newCommandTimeout': 900,
      // Some Android makers block the hidden-API setting Appium tries to change; the app doesn't need it.
      'appium:ignoreHiddenApiPolicyError': true,
      // Some also stop Appium's settings helper from starting; nothing here needs it.
      'appium:skipDeviceInitialization': true,
    },
  });
  return wrap(driver, 'android');
}

export async function ios() {
  const driver = await remote({
    ...connection,
    connectionRetryTimeout: 600_000,
    capabilities: {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:udid': env('RC_IOS_UDID'),
      'appium:bundleId': APP_ID,
      'appium:xcodeOrgId': env('RC_IOS_TEAM'),
      'appium:xcodeSigningId': 'Apple Development',
      'appium:updatedWDABundleId': 'com.dankat.stoddle.wda',
      // Reuse a WebDriverAgent already built here (scripts/device-tests/runs/wda-build) when there is one.
      ...(process.env.RC_WDA_DERIVED_DATA
        ? { 'appium:usePrebuiltWDA': true, 'appium:derivedDataPath': process.env.RC_WDA_DERIVED_DATA }
        : {}),
      'appium:showXcodeLog': true,
      'appium:noReset': true,
      'appium:wdaLaunchTimeout': 300_000,
      'appium:newCommandTimeout': 900,
    },
  });
  return wrap(driver, 'ios');
}

/** A phone with helpers that find things by their visible text, the same way on both platforms. */
function wrap(driver, platform) {
  const selector = text =>
    platform === 'ios'
      ? `-ios predicate string:label == ${JSON.stringify(text)} OR name == ${JSON.stringify(text)}`
      : `//*[@text=${JSON.stringify(text)} or @content-desc=${JSON.stringify(text)}]`;
  const containing = text =>
    platform === 'ios'
      ? `-ios predicate string:label CONTAINS ${JSON.stringify(text)}`
      : `//*[contains(@text, ${JSON.stringify(text)}) or contains(@content-desc, ${JSON.stringify(text)})]`;

  const phone = {
    driver,
    platform,
    async find(text, { timeout = 10_000, partial = false } = {}) {
      const element = await driver.$(partial ? containing(text) : selector(text));
      await element.waitForExist({ timeout, timeoutMsg: `${platform}: "${text}" did not appear` });
      return element;
    },
    async has(text, { partial = false } = {}) {
      const elements = await driver.$$(partial ? containing(text) : selector(text));
      return elements.length > 0;
    },
    async tap(text, options) {
      const element = await phone.find(text, options);
      await element.click();
    },
    async waitFor(text, timeout = 120_000, options = {}) {
      return phone.find(text, { ...options, timeout });
    },
    /** Every visible text on screen, for reports and debugging. */
    async texts() {
      const source = await driver.getPageSource();
      const pattern = platform === 'ios' ? /label="([^"]+)"/g : /text="([^"]+)"/g;
      return [...new Set([...source.matchAll(pattern)].map(m => m[1]))];
    },
    async shot(dir, name) {
      mkdirSync(dir, { recursive: true });
      const png = await driver.takeScreenshot();
      const file = `${dir}/${platform}-${name}.png`;
      writeFileSync(file, Buffer.from(png, 'base64'));
      return file;
    },
    async relaunch() {
      await driver.terminateApp(APP_ID);
      await driver.activateApp(APP_ID);
    },
  };
  return phone;
}
