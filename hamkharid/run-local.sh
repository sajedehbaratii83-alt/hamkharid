#!/usr/bin/env bash
# macOS / Linux:  bash run-local.sh   (first run installs and prepares everything; later runs just start the site)
set -e
if [ ! -f .env.local ]; then npm run setup:local; fi
npm run dev
