#!/usr/bin/env bash
set -euo pipefail
# Pin the same official Blender build for preflight and all render jobs.
# The distro Blender 4.0.2 build omits OpenImageDenoiser.
version=4.5.3
name="blender-$version-linux-x64"
root="${RUNNER_TEMP:-/tmp}/home-gallery-blender"
mkdir -p "$root"
archive="$root/$name.tar.xz"
verify() { echo "975c58fcb244273838534bba771e64ad87739216b0f9b39a888531a49a72d845  $archive" | sha256sum -c -; }
if [[ ! -f "$archive" ]] || ! verify; then
  rm -f "$archive"
  curl --fail --retry 5 --retry-all-errors --retry-delay 3 --location --silent --show-error \
    "https://download.blender.org/release/Blender4.5/$name.tar.xz" -o "$archive"
  verify
fi
if [[ ! -x "$root/$name/blender" ]]; then
  tar -xJf "$archive" -C "$root"
fi
bin="$root/$name/blender"
"$bin" --background --python-exit-code 1 --python-expr 'import numpy; print(numpy.__version__)'
echo "BLENDER_BIN=$bin" >> "$GITHUB_ENV"
