import CoreSpotlight
import UniformTypeIdentifiers

enum Spotlight {
  // The timer and stopwatch share one screen. A single stable result opens
  // that screen without starting a new clock or exposing the current one.
  static func clock() -> CSSearchableItem {
    let attributes = CSSearchableItemAttributeSet(contentType: .item)
    attributes.title = "Übertime – Timer & Stopwatch"
    attributes.displayName = attributes.title
    attributes.keywords = ["time", "timer", "stopwatch", "countdown", "Ubertime"]
    attributes.contentDescription = "Count down or track elapsed time."
    let item = CSSearchableItem(
      uniqueIdentifier: "net.evbuilds.ubertime.clock",
      domainIdentifier: nil,
      attributeSet: attributes
    )
    item.expirationDate = .distantFuture
    return item
  }
}
