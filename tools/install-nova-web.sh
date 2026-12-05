#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
version=0.10.43
archive=nova-render-web-$version.tgz
digest=9187ea174f753ac8cf11cf66c72533c63efbd415702e3440288fcd05cf0f59b5
mkdir -p build/sdk-cache web/vendor
stage=$(mktemp -d web/vendor/.nova-install.XXXXXX)
trap 'if [ -d "$stage/previous" ] && [ ! -d web/vendor/nova ]; then mv "$stage/previous" web/vendor/nova; fi; rm -rf "$stage"' EXIT
cache="build/sdk-cache/$archive"
valid() { [ -f "$1" ] && [ "$(shasum -a 256 "$1" | cut -d " " -f 1)" = "$digest" ]; }
if ! valid "$cache"; then
  if command -v gh >/dev/null 2>&1 && gh release download "v$version" --repo Eric-Schecter/nova-render -p "$archive" -D "$stage"; then
    :
  else
    curl -fL --retry 2 -o "$stage/$archive" "https://github.com/Eric-Schecter/nova-render/releases/download/v$version/$archive"
  fi
  valid "$stage/$archive" || { echo "SDK checksum mismatch" >&2; exit 1; }
  mv "$stage/$archive" "$cache"
fi
tar -xzf "$cache" -C "$stage"
if [ -d web/vendor/nova ]; then mv web/vendor/nova "$stage/previous"; fi
mv "$stage/package" web/vendor/nova
echo "Installed Nova Web SDK $version"

# Serve a compact OCCT payload even on static hosts without transfer compression.
gzip -9nc web/vendor/occt/opencascade.full.wasm > web/vendor/occt/opencascade.full.wasm.gzip
engine=web/vendor/occt/opencascade.full.wasm
printf '{"version":"%s","packed":%d,"raw":%d}\n' \
  "$(shasum -a 256 "$engine" | cut -d ' ' -f 1)" \
  "$(wc -c < "$engine.gzip")" "$(wc -c < "$engine")" > web/vendor/occt/download.json
