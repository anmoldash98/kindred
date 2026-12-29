# Future Ideas & Notes

## iMessage App (Messages Framework Extension)

- **Context:** Noticed the **iMessage App** section in App Store Connect (screenshots are only required once the app includes an iOS Messages framework extension).
- **Primary idea — Minimalist Greeting Cards:**
  - Send warm, thoughtfully designed birthday, anniversary, and milestone greeting cards directly from the iMessage drawer (matching Kindred's typography and palette, not cheesy GIFs).
  - Quick-pick a template, add a short personal note (or auto-fill the person's name/milestone), and send right inside Messages.
  - Built-in organic distribution: iMessage shows a subtle Kindred attribution beneath sent cards without needing accounts or social features.
- **Secondary ideas:**
  - Small Kindred-themed celebration/milestone sticker pack.
- **Technical / App Store notes:**
  - Requires adding a native iOS Messages App Extension target (via Expo config plugin / Xcode target) using Apple's `Messages` framework.
  - Once added, App Store Connect requires iMessage App screenshots (e.g., iPhone 6.1"/6.3" `1179×2556` or `1206×2622`, plus iPad 13" if supporting iPad).
