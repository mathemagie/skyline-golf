#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
blood test
blood check
blood lint
for tile in grass roof; do
  blood run --release -- "$tile" | cwebp -quiet -lossless -m 6 -o "../../src/$tile.webp" -- -
done
