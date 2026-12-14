// SPDX-License-Identifier: AGPL-3.0-or-later
// Checks both phones answer: opens the app on each, prints what is on screen and saves a screenshot.
import { android, ios } from './phones.mjs';

const dir = `runs/smoke-${Date.now()}`;
const phones = await Promise.all([android(), ios()]);
for (const phone of phones) {
  console.log(`${phone.platform}:`, (await phone.texts()).slice(0, 25).join(' | '));
  console.log('  saved', await phone.shot(dir, 'start'));
  await phone.driver.deleteSession();
}
