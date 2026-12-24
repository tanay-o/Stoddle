// SPDX-License-Identifier: AGPL-3.0-or-later
import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  /// SceneDelegate makes the window and hands it over here. The photo picker asks the app delegate for
  /// it, and crashed the app when there was none.
  var window: UIWindow?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // Runs before React starts (in SceneDelegate), so the database opens in the right place.
    LocalStorage.prepare()
    return true
  }
}

/// Keeps rooms, names and chats on this phone: their folder is left out of iCloud and computer backups.
/// The SDK already keeps its own state out of backups and its keys in the Keychain, this device only.
enum LocalStorage {
  /// Must match `IOS_FOLDER` in src/data/db.ts.
  static let folderName = "Stoddle"
  static let databaseFiles = ["stoddle.db", "stoddle.db-wal", "stoddle.db-shm", "stoddle.db-journal"]

  static func prepare() {
    let files = FileManager.default
    guard let library = files.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
    var folder = library.appendingPathComponent(folderName, isDirectory: true)
    do {
      try files.createDirectory(at: folder, withIntermediateDirectories: true)
      // Up to 0.3.0 the database sat directly in Library, which backups include. Move it in once.
      if !files.fileExists(atPath: folder.appendingPathComponent(databaseFiles[0]).path) {
        for name in databaseFiles {
          let old = library.appendingPathComponent(name)
          if files.fileExists(atPath: old.path) {
            try files.moveItem(at: old, to: folder.appendingPathComponent(name))
          }
        }
      }
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try folder.setResourceValues(values)
    } catch {
      NSLog("Stoddle could not prepare its private storage: %@", error.localizedDescription)
    }
  }
}
