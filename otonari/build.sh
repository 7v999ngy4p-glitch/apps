#!/bin/sh
# src/ を古いSafariでも読めるES5に変換して app.js を作る(要 typescript 5: npm i -g typescript@5)
cd "$(dirname "$0")" && cat src/relay.js src/app.js > /tmp/otonari-in.js && ${TSC:-tsc} --allowJs --checkJs false --target ES5 --lib ES2020,DOM --downlevelIteration --skipLibCheck --outFile app.js /tmp/otonari-in.js
