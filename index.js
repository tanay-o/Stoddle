// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './src/App';
import { saveNow } from './src/data/db';
import { catchCrashes } from './src/stores/crashReport';
import { registerWake } from './src/stores/listening';
import { name as appName } from './app.json';

// In development the red box shows the error instead.
if (!__DEV__) catchCrashes(saveNow);
// Registered here, not in a component: Android runs it with no screen.
registerWake();
AppRegistry.registerComponent(appName, () => App);
