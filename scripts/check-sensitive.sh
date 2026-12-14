#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Refuses a commit that would put secrets, signing details or personal data into git.
#   check-sensitive.sh staged          the staged changes (from .githooks/pre-commit)
#   check-sensitive.sh message <file>  a commit message (from .githooks/commit-msg)
#   check-sensitive.sh tree            every tracked file, whole, before the repository is shared
#
# Hooks are switched on by `npm install` (the `prepare` script sets core.hooksPath).
set -uo pipefail

# Files that never belong in the repo. The React Native debug keystore is public and is the one exception.
FILE_PATTERN='(\.(jks|keystore|p8|p12|pfx|pem|key|mobileprovision|provisionprofile|cer|certSigningRequest)$)|((^|/)\.env(\.[^/]*)?$)|(google-services\.json$)|(GoogleService-Info\.plist$)|(\.xcode\.env\.local$)|((^|/)local\.properties$)|(xcuserdata/)'
FILE_ALLOWED='^android/app/debug\.keystore$'

# Text that never belongs in a commit, with the reason shown when it is found.
LABELS=(
  'an Apple signing team (keep it in your local Xcode only)'
  'a private key'
  'an AWS key'
  'a GitHub token'
  'an Anthropic API key'
  'a Slack token'
  'a Google API key'
  'a personal email address (use your GitHub noreply address)'
  'a real Stoddle device address'
  'an iPhone device ID (UDID)'
  'a hard-coded keystore password'
)
PATTERNS=(
  'DEVELOPMENT_TEAM *= *"?[A-Z0-9]{10}'
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'AKIA[0-9A-Z]{16}'
  '(gh[pousr]_[A-Za-z0-9]{36})|(github_pat_[A-Za-z0-9_]{40,})'
  'sk-ant-[A-Za-z0-9_-]{20,}'
  'xox[abprs]-[A-Za-z0-9-]{10,}'
  'AIza[0-9A-Za-z_-]{35}'
  '[A-Za-z0-9._%+-]+@(gmail|googlemail|yahoo|outlook|hotmail|icloud|me|live|proton|protonmail)\.(com|me)'
  'off1q[02-9ac-hj-np-z]{30,}'
  '(^|[^0-9A-Fa-f])0000[0-9A-Fa-f]{4}-[0-9A-Fa-f]{16}'
  "(store|key)Password[ =]+['\"][^'\"]+['\"]"
)

# Lock files hold hashes, not our text; this script holds the patterns themselves.
SKIP_CONTENT='^(package-lock\.json|ios/Podfile\.lock|scripts/check-sensitive\.sh)$'

problems=()

scan() { # scan <where> <text>
  local where=$1 text=$2 i
  for i in "${!PATTERNS[@]}"; do
    if grep -qE -- "${PATTERNS[$i]}" <<<"$text"; then
      # The React Native debug keystore's password is public.
      if [[ $i -eq 10 ]] && ! grep -E -- "${PATTERNS[$i]}" <<<"$text" | grep -qvE "['\"]android['\"]"; then
        continue
      fi
      problems+=("$where: ${LABELS[$i]}")
    fi
  done
}

case "${1:-}" in
  staged)
    while IFS= read -r file; do
      [[ -z $file ]] && continue
      if grep -qE "$FILE_PATTERN" <<<"$file" && ! grep -qE "$FILE_ALLOWED" <<<"$file"; then
        problems+=("$file: this kind of file must never be committed")
        continue
      fi
      grep -qE "$SKIP_CONTENT" <<<"$file" && continue
      added=$(git diff --cached -U0 --no-color --no-ext-diff -- "$file" | grep '^+' | grep -v '^+++' || true)
      [[ -n $added ]] && scan "$file" "$added"
    done < <(git diff --cached --name-only --diff-filter=ACMR)
    author=$(git var GIT_AUTHOR_IDENT 2>/dev/null || true)
    scan "commit author" "$author"
    ;;
  message)
    scan "commit message" "$(grep -v '^#' "${2:?message file}")"
    ;;
  tree)
    while IFS= read -r file; do
      [[ -z $file ]] && continue
      if grep -qE "$FILE_PATTERN" <<<"$file" && ! grep -qE "$FILE_ALLOWED" <<<"$file"; then
        problems+=("$file: this kind of file must never be committed")
        continue
      fi
      grep -qE "$SKIP_CONTENT" <<<"$file" && continue
      [[ -f $file ]] && grep -qI . "$file" || continue # text files only
      scan "$file" "$(cat "$file")"
    done < <(git ls-files)
    ;;
  *)
    echo "usage: $0 staged | message <file> | tree" >&2
    exit 2
    ;;
esac

if ((${#problems[@]} > 0)); then
  if [[ $1 == tree ]]; then
    echo "Sensitive data found in tracked files:" >&2
    printf '  - %s\n' "${problems[@]}" >&2
    exit 1
  fi
  echo "Commit refused: it would put sensitive data into git." >&2
  printf '  - %s\n' "${problems[@]}" >&2
  echo "Remove it, or for your own signing team, unstage that file's DEVELOPMENT_TEAM lines." >&2
  exit 1
fi
