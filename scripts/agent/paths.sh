#!/usr/bin/env bash
set -euo pipefail

main() {
  git ls-files --cached --others --exclude-standard --deduplicate -z |
    while IFS= read -r -d '' path; do
      if [[ -f "$path" ]]; then
        printf '%s\0' "$path"
      fi
    done |
    fs-lint check --root . --config scripts/.fs-lintrc --stdin0
}

main "$@"
