#!/usr/bin/env bash
# Bundle + obfuscate OUR code into dist/ (three.js stays on the CDN via the import map).
# Requires Node.js and internet. Run: npm install && npm run build
set -e
rm -rf dist && mkdir -p dist
npx esbuild js/main.js --bundle --format=esm \
  --external:three --external:'three/addons/*' --outfile=dist/app.src.js
npx javascript-obfuscator dist/app.src.js --output dist/app.js \
  --compact true --control-flow-flattening true --string-array true \
  --string-array-encoding base64 --self-defending true
rm dist/app.src.js
cp -r css assets dist/
sed 's#js/main.js#app.js#' index.html > dist/index.html
echo "Done -> dist/ (serve it with: npx serve dist)"
