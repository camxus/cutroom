#!/bin/bash
# Builds Cutroom.app and Cutroom.dmg. Run on a Mac from anywhere.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm install --no-frozen-lockfile
rm -rf .next out   # settings from .env are baked in, so never reuse an old build
pnpm build
swift build -c release --package-path mac --arch arm64 --arch x86_64
BIN=$(swift build -c release --package-path mac --arch arm64 --arch x86_64 --show-bin-path)
APP=mac/dist/Cutroom.app
rm -rf mac/dist && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN/Cutroom" "$APP/Contents/MacOS/"
cp -R out "$APP/Contents/Resources/web"
cp mac/icon.icns "$APP/Contents/Resources/"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Cutroom</string>
<key>CFBundleIdentifier</key><string>com.cutroom.desktop</string>
<key>CFBundleName</key><string>Cutroom</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleIconFile</key><string>icon</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
codesign --force --deep --sign - "$APP"
hdiutil create -volname Cutroom -srcfolder "$APP" -ov -format UDZO mac/dist/Cutroom.dmg
echo "Done: mac/dist/Cutroom.dmg"
