#!/usr/bin/env bash
# Builds one client's mu-plugins folder: the shared Vizuh CMS core plus that client's site/ folder.
# Usage: build.sh <site-dir> <output-dir>
#
# Installing on a live site: stage the output next to wp-content/mu-plugins and swap the folders by renaming them.
# Copying over the live folder can stop the site: vizuh-cms.php must never be there without vizuh-cms/, nor next to the
# old per-client files.
set -Eeuo pipefail

if [[ $# -ne 2 ]]; then
	echo "Usage: $(basename "$0") <site-dir> <output-dir>" >&2
	exit 2
fi

KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE="$1"
OUT="$2"

for required in config.php colors.css; do
	if [[ ! -f "$SITE/$required" ]]; then
		echo "Error: $SITE/$required is missing." >&2
		exit 1
	fi
done

if [[ -e "$OUT" ]] && { [[ ! -d "$OUT" ]] || [[ -n "$(ls -A "$OUT")" ]]; }; then
	echo "Error: $OUT exists and is not an empty directory." >&2
	exit 1
fi

mkdir -p "$OUT"
cp -R "$KIT/wordpress/mu-plugins/." "$OUT/"
mkdir "$OUT/vizuh-cms-site"
cp -R "$SITE/." "$OUT/vizuh-cms-site/"
# The web server reads these files as another user.
chmod -R u=rwX,go=rX "$OUT"

cd "$OUT" && pwd
