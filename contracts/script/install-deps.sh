#!/usr/bin/env bash
# Versioned archive fallback for forge install on nested Git worktrees.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
archive="$(mktemp -t gpd3-openzeppelin.XXXXXX)"
trap 'rm -f "$archive"' EXIT
curl -fsSL --max-time 60 https://codeload.github.com/OpenZeppelin/openzeppelin-contracts/tar.gz/refs/tags/v5.4.0 -o "$archive"
printf '%s  %s\n' b89829be48bc501051002191733268a93ef6e238a4bb65d8fd1cbdf3969050d1 "$archive" | shasum -a 256 -c -
mkdir -p "$root/lib/openzeppelin-contracts"
tar -xzf "$archive" -C "$root/lib/openzeppelin-contracts" --strip-components=1
