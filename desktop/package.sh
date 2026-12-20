#!/usr/bin/env bash
# Package the production UI in desktop/dist. The output directory must be new.
set -euo pipefail
output="${1:?Pass an empty output directory}"
mkdir -p "$output"
out=$(cd "$output" && pwd)
cd "$(dirname "$0")"
test -f dist/index.html
export CGO_ENABLED=1
tags=production
if [[ "$(uname -s)" == Linux ]]; then tags+=,gtk3; fi
go vet -tags "$tags" ./...
build() { go build -tags "$tags" -mod=readonly -trimpath -ldflags='-s -w' -o "$1" .; }
case "$(uname -s)" in
 Darwin)
  app="$out/MochiDock.app/Contents"
  mkdir -p "$app/MacOS" "$app/Resources"
  cp Info.plist "$app/Info.plist"
  icons="$out/bunny.iconset"
  mkdir "$icons"
  for size in 16 32 128 256 512; do
    sips -z "$size" "$size" bunny.png --out "$icons/icon_${size}x${size}.png" >/dev/null
    sips -z "$((size*2))" "$((size*2))" bunny.png --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
  done
  iconutil -c icns "$icons" -o "$app/Resources/bunny.icns"
  export MACOSX_DEPLOYMENT_TARGET=14.0
  GOARCH=arm64 CC="clang -arch arm64" build "$out/arm64"
  GOARCH=amd64 CC="clang -arch x86_64" build "$out/amd64"
  lipo -create "$out/arm64" "$out/amd64" -output "$app/MacOS/MochiDock"
  codesign --force --sign - "$out/MochiDock.app"
  codesign --verify --strict "$out/MochiDock.app"
  ditto -c -k --keepParent "$out/MochiDock.app" "$out/MochiDock-macos-universal.zip"
  ;;
 Linux)
  arch=$(dpkg --print-architecture)
  pkg="$out/package"
  mkdir -p "$pkg/DEBIAN" "$pkg/usr/bin" "$pkg/usr/share/applications" "$pkg/usr/share/icons/hicolor/256x256/apps"
  build "$pkg/usr/bin/mochidock"
  install -m 644 mochidock.desktop "$pkg/usr/share/applications/"
  install -m 644 bunny.png "$pkg/usr/share/icons/hicolor/256x256/apps/mochidock.png"
  cat > "$pkg/DEBIAN/control" <<CONTROL
Package: mochidock
Version: 0.4.1
Architecture: $arch
Section: utils
Priority: optional
Maintainer: MochiDock <mochidock@users.noreply.github.com>
Depends: libc6 (>= 2.35), libgtk-3-0, libwebkit2gtk-4.1-0, xdg-utils
Recommends: zenity
Description: Personal launchpad with a local SQLite database and optional OIDC
CONTROL
  dpkg-deb --build --root-owner-group "$pkg" "$out/MochiDock-ubuntu-$arch.deb"
  ;;
 *) exit 1 ;;
esac
