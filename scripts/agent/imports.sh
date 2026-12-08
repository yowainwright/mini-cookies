#!/usr/bin/env bash
set -euo pipefail

main() {
  for directory in src scripts tests site; do
    src-lint check "$directory" --root . --config scripts/.src-lintrc
  done
}

main "$@"
