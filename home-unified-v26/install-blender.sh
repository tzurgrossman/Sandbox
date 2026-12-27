#!/usr/bin/env bash
set -euo pipefail
# Pin the same official Blender build for preflight and all render jobs.
# The distro Blender 4.0.2 build omits OpenImageDenoiser.
version=4.5.3
name="blender-$version-linux-x64"
root="${RUNNER_TEMP:-/tmp}/home-gallery-blender"
mkdir -p "$root"
if [[ ! -x "$root/$name/blender" ]]; then
  curl --fail --retry 3 --location --silent --show-error \
    "https://download.blender.org/release/Blender4.5/$name.tar.xz" -o "$root/$name.tar.xz"
  echo "975c58fcb244273838534bba771e64ad87739216b0f9b39a888531a49a72d845  $root/$name.tar.xz" | sha256sum -c -
  tar -xJf "$root/$name.tar.xz" -C "$root"
  rm "$root/$name.tar.xz"
fi
bin="$root/$name/blender"
"$bin" --background --python-exit-code 1 --python-expr 'import numpy; print(numpy.__version__)'
echo "BLENDER_BIN=$bin" >> "$GITHUB_ENV"
