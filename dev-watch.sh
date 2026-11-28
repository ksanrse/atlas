#!/usr/bin/env bash
# Rebuild/relaunch Atlas on save (not HMR). Ctrl+C stops watch and the app.
# ./dev-watch.sh — rebuild on save
set -euo pipefail
cd "$(dirname "$0")"

if [[ $# -ne 0 ]]; then
    echo "Usage: $0" >&2
    exit 2
fi
exec cargo watch \
    --watch src --watch assets --watch Cargo.toml --watch Cargo.lock --watch build.rs \
    -s "cargo run --bin atlas"
