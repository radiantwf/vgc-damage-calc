#!/bin/bash
set -euo pipefail
export http_proxy="127.0.0.1:3213"
export https_proxy="127.0.0.1:3213"

root_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
vendor_dir="$root_dir/src/vendors/smogon"
mkdir -p "$vendor_dir"
stage_dir=$(mktemp -d "$vendor_dir/.update.XXXXXX")
replace_started=0

cleanup() {
  local result=$?
  if (( result != 0 && replace_started )); then
    local vendor
    for vendor in pokemon-showdown damage-calc-dist; do
      if [[ -d "$stage_dir/previous/$vendor" ]]; then
        rm -rf "$vendor_dir/$vendor"
        mv "$stage_dir/previous/$vendor" "$vendor_dir/$vendor" || return "$result"
      elif [[ ! -d "$stage_dir/$vendor" ]]; then
        rm -rf "$vendor_dir/$vendor"
      fi
    done
  fi
  rm -rf "$stage_dir"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

git clone --depth 1 https://github.com/smogon/pokemon-showdown.git "$stage_dir/pokemon-showdown"
git clone --depth 1 https://github.com/smogon/damage-calc.git "$stage_dir/damage-calc"
docker run --rm \
  -v "$stage_dir/damage-calc:/app" \
  -v "$root_dir/build-calc.sh:/build-calc.sh:ro" \
  node:22 /bin/bash /build-calc.sh
mv "$stage_dir/damage-calc/calc/dist" "$stage_dir/damage-calc-dist"

if [[ ! -f "$stage_dir/pokemon-showdown/data/natures.ts" ||
      ! -f "$stage_dir/damage-calc-dist/index.js" ||
      ! -f "$stage_dir/damage-calc-dist/index.d.ts" ]]; then
  echo "Vendor update incomplete; existing vendors were not replaced." >&2
  exit 1
fi

mkdir "$stage_dir/previous"
replace_started=1
for vendor in pokemon-showdown damage-calc-dist; do
  if [[ -e "$vendor_dir/$vendor" ]]; then
    mv "$vendor_dir/$vendor" "$stage_dir/previous/$vendor"
  fi
  mv "$stage_dir/$vendor" "$vendor_dir/$vendor"
done

export http_proxy=
export https_proxy=