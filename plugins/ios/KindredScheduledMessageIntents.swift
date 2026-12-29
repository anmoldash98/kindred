import AppIntents
import Foundation
import SQLite3
import UserNotifications

private let scheduledMessageDueGraceSeconds: TimeInterval = 120
private let sqliteTransient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

struct KindredScheduledMessageEntity: AppEntity, Sendable {
  static var typeDisplayRepresentation: TypeDisplayRepresentation {
    TypeDisplayRepresentation(name: "Scheduled Message")
  }

  static let defaultQuery = KindredScheduledMessageQuery()

  var id: String

  @Property(title: "Recipient Name")
  var contactName: String

  @Property(title: "Phone Number")
  var phoneNumber: String

  @Property(title: "Message")
  var body: String

  @Property(title: "Scheduled For")
  var scheduledFor: Date

  init(
    id: String,
    contactName: String,
    phoneNumber: String,
    body: String,
    scheduledFor: Date
  ) {
    self.id = id
    self.contactName = contactName
    self.phoneNumber = phoneNumber
    self.body = body
    self.scheduledFor = scheduledFor
  }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(
      title: LocalizedStringResource(stringLiteral: contactName),
      subtitle: LocalizedStringResource(stringLiteral: KindredMessageStore.previewText(body))
    )
  }
}

struct KindredScheduledMessageQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [KindredScheduledMessageEntity] {
    let lookup = Set(identifiers)
    return KindredMessageStore.loadScheduledMessages(onlyDue: false).filter { lookup.contains($0.id) }
  }

  func suggestedEntities() async throws -> [KindredScheduledMessageEntity] {
    KindredMessageStore.loadScheduledMessages(onlyDue: false)
  }
}

/// Returns every scheduled message in Kindred whose send time has arrived (with a small grace
/// window so a Time of Day Shortcuts automation always catches messages scheduled for that hour).
struct GetDueScheduledMessagesIntent: AppIntent {
  static let title: LocalizedStringResource = "Get Due Scheduled Messages"

  static let description = IntentDescription(
    "Gets messages you scheduled in Kindred that are ready to send automatically."
  )

  static let openAppWhenRun: Bool = false

  func perform() async throws -> some IntentResult & ReturnsValue<[KindredScheduledMessageEntity]> {
    let due = KindredMessageStore.loadScheduledMessages(onlyDue: true)
    return .result(value: due)
  }
}

/// Marks a scheduled message as sent in Kindred's local SQLite database, cancels its pending
/// fallback reminder, and optionally sends you a confirmation notification.
struct MarkScheduledMessageSentIntent: AppIntent {
  static let title: LocalizedStringResource = "Mark Scheduled Message Sent"

  static let description = IntentDescription(
    "Marks a scheduled message as sent in Kindred and notifies you that it went out."
  )

  static let openAppWhenRun: Bool = false

  @Parameter(title: "Message")
  var message: KindredScheduledMessageEntity

  @Parameter(title: "Notify Me When Sent", default: true)
  var notifySender: Bool

  func perform() async throws -> some IntentResult {
    KindredMessageStore.markSent(id: message.id)
    await KindredMessageStore.cancelPendingReminder(for: message.id)
    if notifySender {
      await KindredMessageStore.postSentConfirmationNotification(for: message)
    }
    return .result()
  }
}

struct KindredAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: GetDueScheduledMessagesIntent(),
      phrases: [
        "Get due scheduled messages in \(.applicationName)",
        "Check scheduled messages in \(.applicationName)",
      ],
      shortTitle: "Due Scheduled Messages",
      systemImageName: "paperplane.fill"
    )
  }
}

private enum KindredMessageStore {
  static func databasePath() -> String? {
    guard
      let documentsDir = FileManager.default.urls(
        for: .documentDirectory,
        in: .userDomainMask
      ).first
    else {
      return nil
    }
    return documentsDir
      .appendingPathComponent("SQLite", isDirectory: true)
      .appendingPathComponent("kindred.db")
      .path
  }

  static func parseISO8601(_ value: String) -> Date? {
    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let parsed = withFraction.date(from: value) {
      return parsed
    }
    let withoutFraction = ISO8601DateFormatter()
    withoutFraction.formatOptions = [.withInternetDateTime]
    return withoutFraction.date(from: value)
  }

  static func formatISO8601(_ date: Date) -> String {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter.string(from: date)
  }

  static func previewText(_ body: String, maxLength: Int = 110) -> String {
    let collapsed = body
      .components(separatedBy: .whitespacesAndNewlines)
      .filter { !$0.isEmpty }
      .joined(separator: " ")
    if collapsed.count <= maxLength {
      return collapsed
    }
    let endIndex = collapsed.index(collapsed.startIndex, offsetBy: maxLength - 1)
    return "\(collapsed[..<endIndex])…"
  }

  static func loadScheduledMessages(onlyDue: Bool, now: Date = Date()) -> [KindredScheduledMessageEntity] {
    guard let path = databasePath(), FileManager.default.fileExists(atPath: path) else {
      return []
    }

    var db: OpaquePointer?
    guard sqlite3_open_v2(path, &db, SQLITE_OPEN_READONLY, nil) == SQLITE_OK, let db else {
      if let db { sqlite3_close(db) }
      return []
    }
    defer { sqlite3_close(db) }
    sqlite3_busy_timeout(db, 3000)

    let sql = """
      SELECT id, contact_name, phone_number, body, scheduled_for
      FROM scheduled_messages
      WHERE status = 'scheduled'
        AND phone_number IS NOT NULL
        AND TRIM(phone_number) != ''
      ORDER BY scheduled_for ASC
      """

    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK, let statement else {
      return []
    }
    defer { sqlite3_finalize(statement) }

    let cutoff = now.addingTimeInterval(scheduledMessageDueGraceSeconds)
    var results: [KindredScheduledMessageEntity] = []

    while sqlite3_step(statement) == SQLITE_ROW {
      guard
        let idCString = sqlite3_column_text(statement, 0),
        let nameCString = sqlite3_column_text(statement, 1),
        let phoneCString = sqlite3_column_text(statement, 2),
        let bodyCString = sqlite3_column_text(statement, 3),
        let scheduledCString = sqlite3_column_text(statement, 4)
      else {
        continue
      }

      let id = String(cString: idCString)
      let contactName = String(cString: nameCString)
      let phoneNumber = String(cString: phoneCString).trimmingCharacters(in: .whitespacesAndNewlines)
      let body = String(cString: bodyCString)
      let scheduledString = String(cString: scheduledCString)

      guard !phoneNumber.isEmpty, let scheduledDate = parseISO8601(scheduledString) else {
        continue
      }

      if onlyDue && scheduledDate > cutoff {
        continue
      }

      results.append(
        KindredScheduledMessageEntity(
          id: id,
          contactName: contactName,
          phoneNumber: phoneNumber,
          body: body,
          scheduledFor: scheduledDate
        )
      )
    }

    return results
  }

  static func markSent(id: String, now: Date = Date()) {
    guard let path = databasePath(), FileManager.default.fileExists(atPath: path) else {
      return
    }

    var db: OpaquePointer?
    guard sqlite3_open_v2(path, &db, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK, let db else {
      if let db { sqlite3_close(db) }
      return
    }
    defer { sqlite3_close(db) }
    sqlite3_busy_timeout(db, 3000)

    let sql = "UPDATE scheduled_messages SET status = 'sent', updated_at = ? WHERE id = ?"
    var statement: OpaquePointer?
    guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK, let statement else {
      return
    }
    defer { sqlite3_finalize(statement) }

    let updatedAt = formatISO8601(now)
    sqlite3_bind_text(statement, 1, updatedAt, -1, sqliteTransient)
    sqlite3_bind_text(statement, 2, id, -1, sqliteTransient)
    _ = sqlite3_step(statement)
  }

  static func cancelPendingReminder(for scheduledMessageId: String) async {
    let center = UNUserNotificationCenter.current()
    let pending = await center.pendingNotificationRequests()
    let matchingIds = pending
      .filter { request in
        guard let storedId = request.content.userInfo["scheduledMessageId"] as? String else {
          return false
        }
        return storedId == scheduledMessageId
      }
      .map(\.identifier)
    if !matchingIds.isEmpty {
      center.removePendingNotificationRequests(withIdentifiers: matchingIds)
    }
  }

  static func postSentConfirmationNotification(for message: KindredScheduledMessageEntity) async {
    let center = UNUserNotificationCenter.current()
    let settings = await center.notificationSettings()
    guard
      settings.authorizationStatus == .authorized
        || settings.authorizationStatus == .provisional
        || settings.authorizationStatus == .ephemeral
    else {
      return
    }

    let firstName =
      message.contactName
      .trimmingCharacters(in: .whitespacesAndNewlines)
      .split(separator: " ")
      .first
      .map(String.init) ?? message.contactName

    let content = UNMutableNotificationContent()
    content.title = "Sent to \(firstName) ✓"
    content.body = previewText(message.body)
    content.sound = .default
    content.userInfo = [
      "kindredMarker": "kindred-scheduled-message-sent",
      "scheduledMessageId": message.id,
    ]

    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)
    let request = UNNotificationRequest(
      identifier: "kindred-sent-\(message.id)",
      content: content,
      trigger: trigger
    )
    try? await center.add(request)
  }
}
