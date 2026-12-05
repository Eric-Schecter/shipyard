#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -n "${OCCT_WEB_DIR:-}" ]; then
  mkdir -p web/vendor/occt
  cp "$OCCT_WEB_DIR"/opencascade.full.* "$OCCT_WEB_DIR/node.js" "$OCCT_WEB_DIR/package.json" "$OCCT_WEB_DIR/LICENSE" web/vendor/occt/
fi
sh tools/install-nova-web.sh
node tools/bake-web-presets.mjs
