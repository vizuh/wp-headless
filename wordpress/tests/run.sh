#!/usr/bin/env bash
# Records what mu-plugins folders do on a throwaway local WordPress (Podman, no server access).
#
#   run.sh <out-dir> <label>=<mu-plugins-dir>:<prefix> ...
#
# Writes <out-dir>/<label>/*.json and *.txt. Two folders behave the same when `diff -r` of their results is empty:
#   run.sh /tmp/out old=/path/to/old:acme new=/path/to/new:acme && diff -r /tmp/out/old /tmp/out/new
#
# WORDPRESS_VERSION, WPGRAPHQL_VERSION and PLUGNRANK_DIR (a plugnrank-wordpress-plugin checkout) are optional.
set -Eeuo pipefail

if (( $# < 2 )); then
  sed -n '2,9p' "$0"
  exit 2
fi

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
out=$1
shift
mkdir -p "$out"
out=$(cd "$out" && pwd)
pod=vizuh-cms-test-$$

mounts=()
sets=()
for spec in "$@"; do
  label=${spec%%=*}
  rest=${spec#*=}
  dir=${rest%:*}
  mounts+=(-v "$(cd "$dir" && pwd):/sets/$label:ro")
  sets+=("$label:${rest##*:}")
  rm -rf "${out:?}/$label"
done
if [[ -n ${PLUGNRANK_DIR:-} ]]; then
  mounts+=(-v "$PLUGNRANK_DIR:/plugnrank:ro")
fi

trap 'podman pod rm -f "$pod" >/dev/null 2>&1 || true' EXIT
podman pod create --name "$pod" >/dev/null
podman run -d --pod "$pod" -e MARIADB_ROOT_PASSWORD=root -e MARIADB_DATABASE=wp docker.io/library/mariadb:11 >/dev/null
podman run --rm --pod "$pod" --user 0 --security-opt label=disable \
  -v "$here:/tests:ro" -v "$out:/out" "${mounts[@]}" \
  -e WP_CLI_ALLOW_ROOT=1 -e WP_CLI_PHP_ARGS='-d memory_limit=1G' \
  -e WORDPRESS_VERSION="${WORDPRESS_VERSION:-latest}" -e WPGRAPHQL_VERSION="${WPGRAPHQL_VERSION:-}" \
  --entrypoint bash docker.io/library/wordpress:cli-php8.3 /tests/inside.sh "${sets[@]}"
