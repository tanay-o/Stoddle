// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './src/App';
import { registerWake } from './src/stores/listening';
import { name as appName } from './app.json';

// Registered here, not in a component: Android runs it with no screen.
registerWake();
AppRegistry.registerComponent(appName, () => App);
