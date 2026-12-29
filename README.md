<div align="center">

<img src="assets/images/kindred-mark.png" alt="Kindred logo" width="96" />

# Kindred

**A free, source-available, privacy-first iOS app for remembering birthdays, anniversaries, and the people who matter.**

[![CI](https://github.com/anmoldash98/kindred/actions/workflows/ci.yml/badge.svg)](https://github.com/anmoldash98/kindred/actions/workflows/ci.yml)
[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-blue.svg)](LICENSE)
[![Platform: iOS](https://img.shields.io/badge/Platform-iOS-000000.svg?logo=apple&logoColor=white)](#getting-started)
[![Built with Expo](https://img.shields.io/badge/Built%20with-Expo-000020.svg?logo=expo&logoColor=white)](https://expo.dev)

<a href="https://apps.apple.com/us/app/kindred-birthdays-dates/id6799683538">
  <img src="https://tools.applemediaservices.com/api/badges/download-on-the-app-store/black/en-us?size=250x83" alt="Download on the App Store" height="44" />
</a>

_No accounts · No subscriptions · No analytics · 100% on-device_

[Features](#features) · [Screenshots](#screenshots) · [Privacy](#privacy) · [Getting Started](#getting-started) · [Architecture](#architecture) · [Contributing](#contributing)

</div>

---

## What is Kindred?

Kindred reads the birthdays and important dates already stored in your Apple Contacts and turns them into a calm, focused timeline—**Who matters today?** and **Coming Up**—complete with timely local notifications, Home & Lock Screen widgets, and one-tap birthday messages.

Everything stays on your iPhone. There is no server, no sign-up, and no paywall locking your dates behind a subscription.

## Screenshots

<table>
  <tr>
    <td align="center" width="25%">
      <img src="marketing/app-store-export/01-kindred-today-6.9.png" alt="Today and upcoming birthdays" />
    </td>
    <td align="center" width="25%">
      <img src="marketing/app-store-export/02-kindred-milestones-6.9.png" alt="Every milestone synced with Apple Contacts" />
    </td>
    <td align="center" width="25%">
      <img src="marketing/app-store-export/03-kindred-reminders-6.9.png" alt="Timely reminders and message templates" />
    </td>
    <td align="center" width="25%">
      <img src="marketing/app-store-export/04-kindred-private-6.9.png" alt="Free, private, light and dark mode" />
    </td>
  </tr>
</table>

<details>
<summary><strong>Adaptive Split View (iPhone Duo / Wide Displays)</strong></summary>
<br />
<p align="center">
  <img src="marketing/app-store-export/duo/02-kindred-duo-side-by-side.png" alt="Side-by-side split view on wide screens" width="720" />
</p>
</details>

## Features

- **Today & Coming Up** — A clean, calendar-aware chronological view of upcoming birthdays, anniversaries, and custom milestones, including yearless dates and leap-year (Feb 29) handling.
- **Synced with Apple Contacts** — Reads birthdays and labeled dates directly from Apple Contacts, and lets you add or update dates that save straight back to Contacts.
- **Configurable Local Reminders** — Get nudged ahead of time (e.g. 2 days before) and on the day of the event at your preferred time, with per-person custom reminder overrides and background refresh.
- **One-Tap & Scheduled Wishes** — Personalize reusable message templates (`{firstName}`, `{name}`, `{event}`), jump into Messages in one tap, or schedule messages via iOS App Intents & Shortcuts.
- **Home Screen & Lock Screen Widgets** — Glanceable _Upcoming dates_ widgets in Small, Medium, Large, and Lock Screen (`accessoryRectangular`, `accessoryInline`) sizes.
- **Favorites & Adaptive Layout** — Star the people you care about most, switch between Light and Dark mode, and browse side-by-side on wide/foldable screens.

## Privacy

Kindred is built to be private by design:

- **No accounts or cloud sync** — There is no backend server; your contacts never leave your device.
- **No tracking or analytics** — Zero third-party analytics, ad SDKs, or telemetry.
- **Minimal contact access** — Requests only names, thumbnails, birthdays, labeled dates, and contact identifiers.
- **Local storage** — Reminder settings, favorites, templates, and scheduled messages are stored locally on your device in SQLite.

## Tech Stack

- **Framework:** [Expo](https://expo.dev) (SDK 58) + [React Native](https://reactnative.dev) + [Expo Router](https://docs.expo.dev/router/introduction/)
- **Language:** TypeScript (with React Compiler & Typed Routes)
- **Storage:** `expo-sqlite`
- **Native Capabilities:** `expo-contacts`, `expo-notifications`, `expo-background-task`, `expo-widgets`, `expo-sms`, and custom Swift App Intents (`plugins/ios/KindredScheduledMessageIntents.swift`)
- **Testing & Quality:** Jest (`jest-expo`), ESLint, Prettier, GitHub Actions CI

## Getting Started

### Prerequisites

- **macOS** with **Xcode** installed (for the iOS Simulator or deploying to an iPhone)
- **Node.js 22+**

### Run Locally

```sh
git clone https://github.com/anmoldash98/kindred.git
cd kindred
npm install
npm run ios
```

You can also start Metro with `npm start` and press `i` to open the iOS Simulator.

> **Tip (Sample Contacts Mode):** A fresh iOS Simulator may have few or no contacts. Start Metro with `EXPO_PUBLIC_SAMPLE_CONTACTS=1 npx expo start --dev-client` to populate built-in sample people with dates relative to today (in-memory only; ignored in release builds).

### Native iOS Project

The `ios/` directory is generated and git-ignored. When changing native config in `app.json` or config plugins:

```sh
npx expo prebuild --platform ios
cd ios && LANG=en_US.UTF-8 pod install
```

### Verification & Checks

Run the full CI check suite locally before opening a pull request:

```sh
npm run typecheck
npm run lint
npm test
npm run format:check
```

## Architecture

```text
├── plugins/                     # Expo config plugins & native Swift App Intents
├── src/
│   ├── app/                     # Expo Router screens (Home, Person Detail, Settings)
│   ├── components/              # UI components, onboarding, modals
│   ├── database/                # SQLite client, migrations, and local repositories
│   ├── domain/                  # Platform-independent types, date math, templates, widget timeline
│   ├── hooks/                   # Adaptive split-layout & UI hooks
│   ├── services/                # Contacts, local notifications, messaging, widget sync
│   ├── theme/                   # Light/dark theme tokens and provider
│   └── widgets/                 # Home Screen & Lock Screen widget views (expo-widgets)
└── assets/                      # App icons, logo marks, and splash assets
```

- **Strict layer boundary:** `src/services/contacts` is the only layer that imports `expo-contacts`; records are normalized immediately into domain types (`{ month, day, year? }`).
- **Notification queue management:** Because iOS caps pending local notifications at 64, a background task (`src/services/notifications/reminder-refresh.ts`) periodically tops up scheduled reminders and widget timelines.
- **Widget timelines:** Precomputes 60 days of daily widget entries (`src/domain/widgets`) so widgets stay accurate even when the app isn't opened.

## Contributing

Contributions, bug reports, and feature ideas are welcome!

1. Fork the repository and create a feature branch (`git checkout -b feat/my-feature`).
2. Make your changes and add tests where appropriate.
3. Run `npm run typecheck && npm run lint && npm test && npm run format:check`.
4. Open a Pull Request describing what changed and why.

## License

Kindred is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE) — free for personal and non-commercial use. Commercial use or resale is not permitted without a separate license from Dash for Tech.

`Required Notice: Copyright Dash for Tech (https://github.com/anmoldash98/kindred)`
