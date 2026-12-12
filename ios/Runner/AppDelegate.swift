import CoreSpotlight
import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    let launched = super.application(application, didFinishLaunchingWithOptions: launchOptions)
    if launched && CSSearchableIndex.isIndexingAvailable() {
      CSSearchableIndex.default().indexSearchableItems([Spotlight.clock()]) { error in
        if let error { NSLog("Übertime Spotlight indexing failed: %@", error.localizedDescription) }
      }
    }
    return launched
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
  }
}
