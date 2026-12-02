import AppIntents
import UIKit

/// "Open SafeHer SOS" — an App Intent exposed to Shortcuts, Siri and (iPhone 15 Pro and later)
/// the Action Button. This is Apple's supported way to give users a hardware shortcut;
/// third-party apps cannot detect power/side-button presses.
///
/// Design choice: the intent OPENS the SOS screen rather than sending an alert silently, so the
/// usual hold / triple-tap confirmation prevents accidental alerts from a pocket press.
/// A "send immediately" variant could call the API directly, but must be an explicit user opt-in.
///
/// Reference source — NOT compiled in this repository (needs an Xcode project, iOS 16+).
@available(iOS 16.0, *)
struct OpenSOSIntent: AppIntent {
    static var title: LocalizedStringResource = "Open SafeHer SOS"
    static var description = IntentDescription("Opens the SafeHer emergency screen.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        if let url = URL(string: "\(AppConfig.appURL)/dashboard/emergency") {
            await UIApplication.shared.open(url)
        }
        return .result()
    }
}

@available(iOS 16.0, *)
struct SafeHerShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenSOSIntent(),
            phrases: ["Open \(.applicationName) SOS"],
            shortTitle: "SafeHer SOS",
            systemImageName: "shield.lefthalf.filled"
        )
    }
}

/// iOS background limits that SafeHer respects (and documents to users):
/// - No continuous background microphone listening for keyword detection. Voice activation works
///   only while the app/web page is open in the foreground.
/// - Push notifications via APNs carry generic text only; APNs confirms acceptance, not delivery.
enum AppConfig {
    static let appURL = "https://safeher.example.org" // replace with the deployed origin
}
