#!/usr/bin/env bash

set -euo pipefail

cd "$GITHUB_WORKSPACE"
workspace="$(pwd -P)"
files=()
while IFS= read -r file; do
  file="${file%$'\r'}"
  [[ "$file" =~ ^[[:space:]]*$ ]] && continue
  if [[ "$file" == /* || ! -f "$file" || ! -r "$file" ]] ||
    [[ "$(realpath "./$file")" != "$workspace/"* ]]; then
    printf 'Expected a readable Brewfile in the workspace: %s\n' "$file" >&2
    exit 1
  fi
  files+=("$file")
done <<< "$BREWFILES"

brew_path="$(command -v brew || true)"
if [[ -z "$brew_path" ]]; then
  for candidate in /home/linuxbrew/.linuxbrew/bin/brew /opt/homebrew/bin/brew /usr/local/bin/brew; do
    if [[ -x "$candidate" ]]; then
      brew_path="$candidate"
      break
    fi
  done
fi
if [[ -z "$brew_path" ]]; then
  echo '::error::Homebrew not found. Use a runner with Homebrew installed.' >&2
  exit 1
fi

prefix="$("$brew_path" --prefix)"
export PATH="$prefix/bin:$prefix/sbin:$PATH"
printf '%s\n' "$prefix/sbin" "$prefix/bin" >> "$GITHUB_PATH"
if [[ "$ACTION_DEBUG" == true ]]; then
  printf 'Homebrew prefix: %s; requested Brewfiles: %d\n' "$prefix" "${#files[@]}"
  export HOMEBREW_VERBOSE=1
fi

HOMEBREW_NO_AUTO_UPDATE= brew update-if-needed
export HOMEBREW_NO_AUTO_UPDATE=1
echo 'HOMEBREW_NO_AUTO_UPDATE=1' >> "$GITHUB_ENV"

# Bash 3 treats an empty array as unset under nounset.
if (( ${#files[@]} )); then
  for file in "${files[@]}"; do
    brew bundle install --file="./$file" --no-upgrade
  done
fi
