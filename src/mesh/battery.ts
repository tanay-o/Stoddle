// SPDX-License-Identifier: AGPL-3.0-or-later
import { NativeEventEmitter, NativeModules } from 'react-native';
import { getPowerState } from 'react-native-device-info';

export type BatteryReport = (level: number, charging: boolean) => void;

interface PowerSnapshot {
  batteryLevel?: number;
  batteryState?: string;
}

function report(state: PowerSnapshot, onChange: BatteryReport): void {
  const level = state.batteryLevel;
  // Simulators report -1, and the SDK wants 0-100.
  if (typeof level !== 'number' || level < 0) return;
  onChange(Math.round(level * 100), state.batteryState === 'charging' || state.batteryState === 'full');
}

/** Reports the battery now and on every change. Returns a function that stops the feed. */
export function startBatteryFeed(onChange: BatteryReport): () => void {
  const emitter = new NativeEventEmitter(NativeModules.RNDeviceInfo);
  const subscription = emitter.addListener('RNDeviceInfo_powerStateDidChange', (state: PowerSnapshot) =>
    report(state, onChange),
  );
  getPowerState()
    .then(state => report(state, onChange))
    .catch(() => {});
  return () => subscription.remove();
}
