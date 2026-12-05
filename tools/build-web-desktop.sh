#!/bin/bash
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
runtime=${1:-"$root/desktop/web-shell/node_modules/electron/dist/Electron.app"}
dest="$root/build/Shipyard Studio.app"
test -x "$runtime/Contents/MacOS/Electron"
/usr/bin/ditto "$runtime" "$dest"
resources="$dest/Contents/Resources"
mkdir -p "$resources/app"
cp "$root/desktop/web-shell/"{main.cjs,package.json} "$resources/app/"
/usr/bin/ditto "$root/web" "$resources/app/web"
plist="$dest/Contents/Info.plist"
cp "$root/desktop/assets/Shipyard.icns" "$resources/Shipyard.icns"
/usr/libexec/PlistBuddy -c 'Set :CFBundleIconFile Shipyard.icns' "$plist"
for key in CFBundleName CFBundleDisplayName; do
  /usr/libexec/PlistBuddy -c "Set :$key Shipyard Studio" "$plist"
done
/usr/libexec/PlistBuddy -c 'Set :CFBundleIdentifier local.shipyard.studio' "$plist"
/usr/bin/codesign --force --deep --sign - "$dest"
