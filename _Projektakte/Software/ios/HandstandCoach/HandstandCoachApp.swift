import SwiftUI

@main
struct HandstandCoachApp: App {
    @Environment(\.scenePhase) private var phase

    init() { LocalServer.shared.start() }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(UIColor { $0.userInterfaceStyle == .dark
                    ? UIColor(red: 0x14 / 255, green: 0x11 / 255, blue: 0x0f / 255, alpha: 1)
                    : UIColor(red: 0xf6 / 255, green: 0xf3 / 255, blue: 0xef / 255, alpha: 1) })
                    .ignoresSafeArea()
                WebView(url: LocalServer.url)
            }
        }
        .onChange(of: phase) { _, p in
            // Keep the screen on while training; restart the local server after the app was suspended.
            UIApplication.shared.isIdleTimerDisabled = (p == .active)
            if p == .active { LocalServer.shared.start() }
        }
    }
}
