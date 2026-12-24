// SPDX-License-Identifier: AGPL-3.0-or-later
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit

class SceneDelegate: RCTDefaultReactNativeFactoryDelegate, UIWindowSceneDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }

    dependencyProvider = RCTAppDependencyProvider()
    reactNativeFactory = RCTReactNativeFactory(delegate: self)
    window = UIWindow(windowScene: windowScene)
    (UIApplication.shared.delegate as? AppDelegate)?.window = window
    // The launch screen's paper (light or dark), so nothing else shows before React's first frame.
    window?.backgroundColor = UIColor(named: "LaunchPaper")
    
    #if DEBUG
    let devMenuConfiguration = RCTDevMenuConfiguration(
      devMenuEnabled: true,
      shakeGestureEnabled: true,
      keyboardShortcutsEnabled: true
    )
    reactNativeFactory?.devMenuConfiguration = devMenuConfiguration
    // Metro's "Downloading…" banner is white whatever the theme. Without it, a dev build opens
    // like a release one: launch screen, then the app's own reveal once it has loaded.
    RCTDevLoadingViewSetEnabled(false)
    #endif
    
    reactNativeFactory?.startReactNative(
      withModuleName: "Stoddle",
      in: window,
      connectionOptions: connectionOptions
    )
    coverUntilFirstFrame()
    announceInterfaceStyle()
  }

  /// The launch screen itself, laid over React's root view until React mounts its first view
  /// (the app's own reveal layer, drawn identically), then taken away. So the logo never
  /// blinks out between the launch screen and the app.
  private func coverUntilFirstFrame() {
    guard
      let root = window?.rootViewController?.view,
      let cover = UIStoryboard(name: "LaunchScreen", bundle: nil)
        .instantiateInitialViewController()?.view
    else { return }
    cover.frame = root.bounds
    cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    root.addSubview(cover)
    var observer: NSObjectProtocol?
    observer = NotificationCenter.default.addObserver(
      forName: .RCTContentDidAppear, object: nil, queue: .main
    ) { _ in
      if let observer { NotificationCenter.default.removeObserver(observer) }
      // The reveal layer's logo image decodes a moment after its view mounts. The two pictures
      // are the same, so waiting costs nothing, and the reveal itself starts later than this.
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
        cover.removeFromSuperview()
      }
    }
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    announceInterfaceStyle()
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    announceInterfaceStyle()
  }

  /// React Native's Appearance module reads light or dark once, from the key window. On a fast
  /// launch that happens before the scene is in the foreground, when there is no key window yet,
  /// so it settles on light and the app draws light on a dark phone. Telling it the window's real
  /// style (the phone's, or the choice on Me) puts it right; it only emits when the value changes.
  private func announceInterfaceStyle() {
    guard let traits = window?.traitCollection else { return }
    NotificationCenter.default.post(
      name: .RCTUserInterfaceStyleDidChange,
      object: nil,
      userInfo: [RCTUserInterfaceStyleDidChangeNotificationTraitCollectionKey: traits]
    )
  }

  /// React's root view starts as the system background (white, or black in dark mode) until the
  /// first frame. Paper instead, so the launch screen hands over without a flash.
  override func customize(_ rootView: RCTRootView) {
    super.customize(rootView)
    rootView.backgroundColor = UIColor(named: "LaunchPaper")
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    RCTLinkingManager.scene(scene, continue: userActivity)
  }

  override func bundleURL() -> URL? {
    #if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
    #else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
    #endif
  }
}
