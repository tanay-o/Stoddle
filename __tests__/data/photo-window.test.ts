// SPDX-License-Identifier: AGPL-3.0-or-later
const fs = require('fs');

export {};

// Jest runs from the repo root.
const read = (path: string): string => fs.readFileSync(path, 'utf8');

/**
 * iPhone: the photo picker shows itself over `UIApplication.delegate.window`. The window is made by
 * SceneDelegate, so AppDelegate has to hold it too: without it, choosing or taking a photo crashed.
 */
describe('the window the photo picker opens over (iPhone)', () => {
  it('is asked for on the app delegate by the picker', () => {
    expect(
      read(
        'node_modules/react-native-image-crop-picker/ios/src/ImageCropPicker.mm',
      ),
    ).toContain('[[[UIApplication sharedApplication] delegate] window]');
  });

  it('is on the app delegate', () => {
    const appDelegate = read('ios/Stoddle/AppDelegate.swift');
    const body = appDelegate.slice(
      appDelegate.indexOf('class AppDelegate'),
      appDelegate.indexOf('enum LocalStorage'),
    );
    expect(body).toMatch(/^ {2}var window: UIWindow\?$/m);
  });

  it('is handed over by the scene once it has made it', () => {
    const scene = read('ios/Stoddle/SceneDelegate.swift');
    const made = scene.indexOf('window = UIWindow(windowScene: windowScene)');
    const handed = scene.indexOf(
      '(UIApplication.shared.delegate as? AppDelegate)?.window = window',
    );
    expect(made).toBeGreaterThan(-1);
    expect(handed).toBeGreaterThan(made);
  });
});
