#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Sets the app version and build number on iOS and Android in one go (see docs/RELEASING.md).
#   bump-version.sh --build      build number + 1, for every build that goes to testers or a store
#   bump-version.sh 1.0.0        new app version (numbers only), and build number + 1
#
# Writes package.json, package-lock.json, android/app/build.gradle and the Xcode project,
# then runs __tests__/version.test.ts to check they agree. It does not commit or tag.
set -euo pipefail

cd "$(dirname "$0")/.."

gradle=android/app/build.gradle
xcode=ios/Stoddle.xcodeproj/project.pbxproj

usage() {
  echo "usage: $0 --build | <major.minor.patch>" >&2
  exit 1
}

[ $# -eq 1 ] || usage

current_build=$(sed -nE 's/^[[:space:]]*versionCode ([0-9]+)$/\1/p' "$gradle")
[ -n "$current_build" ] || { echo "versionCode not found in $gradle" >&2; exit 1; }
build=$((current_build + 1))

version=""
if [ "$1" != "--build" ]; then
  version=$1
  # Apple accepts numbers only in CFBundleShortVersionString: no "-beta" suffix.
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || usage
fi

sed -i '' -E "s/^([[:space:]]*versionCode )[0-9]+$/\1$build/" "$gradle"
sed -i '' -E "s/(CURRENT_PROJECT_VERSION = )[0-9]+;/\1$build;/" "$xcode"

if [ -n "$version" ]; then
  npm version "$version" --no-git-tag-version --allow-same-version >/dev/null
  sed -i '' -E "s/^([[:space:]]*versionName )\"[^\"]*\"$/\1\"$version\"/" "$gradle"
  sed -i '' -E "s/(MARKETING_VERSION = )[^;]+;/\1$version;/" "$xcode"
fi

npx jest __tests__/version.test.ts --silent

shown=$(node -p "require('./package.json').version")
echo "Version $shown, build $build. Next: update CHANGELOG.md, commit, then tag v$shown-beta.N or v$shown."
