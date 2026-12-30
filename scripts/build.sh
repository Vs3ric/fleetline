#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai dist/drizzle
cp .openai/hosting.json dist/.openai/
cp drizzle/*.sql dist/drizzle/
node scripts/bundle.mjs
