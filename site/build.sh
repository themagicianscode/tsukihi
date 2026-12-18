#!/bin/sh
# Builds the landing page into _site/: the page, the built component and the
# Allo font. The Pages workflow runs it; run it locally, then serve _site/.
set -eu
cd "$(dirname "$0")/.."

# Allo comes from npm for the page only. It is not a dependency of the package,
# so the build fetches one pinned version and checks the file's hash.
ALLO_VERSION=1.2.5
ALLO_SHA256=d7179b8324fe9bf458bf50a6d212c58d6e0dfbb49334899526f0852eed3b76f5

npm run build
rm -rf _site
mkdir -p _site/dist _site/fonts
cp site/index.html site/site.css site/site.js site/favicon.svg site/apple-touch-icon.png _site/
cp -R dist/component dist/core _site/dist/

work=$(mktemp -d)
npm pack "allo-font@$ALLO_VERSION" --pack-destination "$work" --silent >/dev/null
tar -xzf "$work/allo-font-$ALLO_VERSION.tgz" -C "$work"
echo "$ALLO_SHA256  $work/package/fonts/webfonts/AlloVariable.woff2" | shasum -a 256 -c -s
cp "$work/package/fonts/webfonts/AlloVariable.woff2" _site/fonts/
cp "$work/package/OFL.txt" _site/fonts/Allo-OFL.txt
rm -rf "$work"
