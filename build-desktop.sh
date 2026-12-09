#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
destination="$(mkdir -p "$1" && cd "$1" && pwd)"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
export CGO_ENABLED=0
case "${2:-all}" in
linux|all) GOOS=linux GOARCH=amd64 go build -buildvcs=false -o "$destination/turf-linux" . ;;
esac
case "${2:-all}" in
windows|all) GOOS=windows GOARCH=amd64 go build -buildvcs=false -ldflags='-s -w' -o "$destination/Turf-Piepoli-Windows-x64.exe" . ;;
esac
case "${2:-all}" in
mac|all)
for arch in amd64 arm64; do
  tag=arm64
  if [ "$arch" = amd64 ]; then tag=Intel; fi
  bundle="$temp/$tag/Turf Piepoli.app"
  mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
  cp packaging/TurfPiepoli.icns "$bundle/Contents/Resources/"
  GOOS=darwin GOARCH="$arch" go build -buildvcs=false -ldflags='-s -w' -o "$bundle/Contents/MacOS/turf-piepoli" .
  cat > "$bundle/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>turf-piepoli</string>
<key>CFBundleIdentifier</key><string>ar.turfpiepoli.desktop</string>
<key>CFBundleName</key><string>Turf Piepoli</string>
<key>CFBundleDisplayName</key><string>Turf Piepoli</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>TurfPiepoli.icns</string>
<key>CFBundleShortVersionString</key><string>0.4.0</string>
<key>CFBundleVersion</key><string>4</string>
<key>LSMinimumSystemVersion</key><string>12.0</string>
<key>LSUIElement</key><true/>
</dict></plist>
PLIST
  artifact="$temp/Turf-Piepoli-macOS-$tag.zip"
  (cd "$temp/$tag" && zip -q -r "$artifact" 'Turf Piepoli.app')
  mv "$artifact" "$destination/"
done ;;
esac
