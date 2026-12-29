#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

if [ -f ".env.local" ]; then
  # shellcheck disable=SC1091
  source ".env.local"
fi

: "${ASC_KEY_ID:?Missing ASC_KEY_ID in .env.local}"
: "${ASC_ISSUER_ID:?Missing ASC_ISSUER_ID in .env.local}"
: "${ASC_KEY_PATH:?Missing ASC_KEY_PATH in .env.local}"
: "${ASC_TEAM_ID:?Missing ASC_TEAM_ID in .env.local}"

# Read current build number and bump by 1 unless --no-bump is passed
CURRENT_BUILD="$(plutil -extract CFBundleVersion raw ios/Kindred/Info.plist)"
if [[ "${1:-}" == "--no-bump" ]]; then
  NEXT_BUILD="$CURRENT_BUILD"
else
  NEXT_BUILD=$((CURRENT_BUILD + 1))
  echo "Bumping build number: $CURRENT_BUILD -> $NEXT_BUILD"
  plutil -replace CFBundleVersion -string "$NEXT_BUILD" ios/Kindred/Info.plist
  node -e "
    const fs = require('fs');
    const pkg = JSON.parse(fs.readFileSync('app.json', 'utf8'));
    pkg.expo.ios.buildNumber = String(${NEXT_BUILD});
    fs.writeFileSync('app.json', JSON.stringify(pkg, null, 2) + '\n');
  "
  sed -i '' "s/CURRENT_PROJECT_VERSION = [0-9]*;/CURRENT_PROJECT_VERSION = ${NEXT_BUILD};/g" ios/Kindred.xcodeproj/project.pbxproj
fi

DATE_DIR="$(date +%Y-%m-%d)"
ARCHIVE_DIR="$HOME/Library/Developer/Xcode/Archives/$DATE_DIR"
mkdir -p "$ARCHIVE_DIR"
ARCHIVE_PATH="$ARCHIVE_DIR/Kindred-Build-${NEXT_BUILD}.xcarchive"
rm -rf "$ARCHIVE_PATH"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

cat > "$TMP_DIR/ExportOptions.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>destination</key>
  <string>upload</string>
  <key>method</key>
  <string>app-store-connect</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>teamID</key>
  <string>${ASC_TEAM_ID}</string>
  <key>uploadSymbols</key>
  <true/>
</dict>
</plist>
EOF

echo "Archiving Kindred (Build $NEXT_BUILD)..."
caffeinate -i xcodebuild -quiet \
  -workspace ios/Kindred.xcworkspace \
  -scheme Kindred \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE_PATH" \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$ASC_KEY_PATH" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID" \
  archive

echo "Uploading Build $NEXT_BUILD to TestFlight..."
caffeinate -i xcodebuild -exportArchive \
  -archivePath "$ARCHIVE_PATH" \
  -exportOptionsPlist "$TMP_DIR/ExportOptions.plist" \
  -exportPath "$TMP_DIR/export" \
  -allowProvisioningUpdates \
  -authenticationKeyPath "$ASC_KEY_PATH" \
  -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID"

echo "Uploaded Kindred Build $NEXT_BUILD to TestFlight!"
