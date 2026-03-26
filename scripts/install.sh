#!/usr/bin/env bash

set -euo pipefail

mkdir -p "$HOME/bin"

bun run compile:strict
chmod +x ./dist/mydb
mv ./dist/mydb "$HOME/bin"
