#!/usr/bin/env bash
# Creates a client folder from example-site/ with the client's values in config.php.
# Usage: new-site.sh <folder> <prefix> "<name>" <GraphqlPrefix> <cms-url> <frontend-url>
#
# Then add the client's colors.css, login.css and extras, and run bin/build.sh <folder> <out-dir>.
set -Eeuo pipefail

if [[ $# -ne 6 ]]; then
	echo "Usage: $(basename "$0") <folder> <prefix> \"<name>\" <GraphqlPrefix> <cms-url> <frontend-url>" >&2
	exit 2
fi

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FOLDER="$1"
PREFIX="$2"
NAME="$3"
GRAPHQL="$4"
CMS_URL="$5"
FRONTEND_URL="$6"

fail() {
	echo "Error: $*" >&2
	exit 1
}

valid_url() {
	case "$1" in
		http://?*|https://?*) ;;
		*) return 1 ;;
	esac
	[[ "$1" != *[[:space:]]* && "$1" != *'"'* && "$1" != *"'"* && "$1" != *\\* ]]
}

if [[ -e "$FOLDER" ]]; then
	fail "$FOLDER already exists."
fi
if [[ ! "$PREFIX" =~ ^[a-z][a-z0-9]*$ ]]; then
	fail "prefix must be lowercase letters and digits, starting with a letter."
fi
if [[ ! "$GRAPHQL" =~ ^[A-Z][A-Za-z0-9]*$ ]]; then
	fail "GraphQL prefix must be letters and digits, starting with a capital."
fi
if [[ "$NAME" == *$'\n'* || "$NAME" == *$'\r'* ]]; then
	fail "name must be one line."
fi
if [[ ! "$NAME" =~ [^[:space:]] ]]; then
	fail "name must not be empty."
fi
if ! valid_url "$CMS_URL"; then
	fail "cms-url must start with http:// or https:// and contain no spaces, quotes or backslashes."
fi
if ! valid_url "$FRONTEND_URL"; then
	fail "frontend-url must start with http:// or https:// and contain no spaces, quotes or backslashes."
fi

# The name is the only value that can hold PHP string syntax, so escape it for a single-quoted string.
NAME_PHP="${NAME//\\/\\\\}"
NAME_PHP="${NAME_PHP//\'/\\\'}"

mkdir -p "$(dirname "$FOLDER")"
cp -R "$HERE/example-site" "$FOLDER"
cat > "$FOLDER/config.php" <<PHP
<?php
/**
 * Client settings, read by vizuh-cms/config.php.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

return array(
	'prefix'         => '$PREFIX',
	'name'           => '$NAME_PHP',
	'graphql_prefix' => '$GRAPHQL',
	'cms_url'        => '$CMS_URL',
	'frontend_url'   => '$FRONTEND_URL',
	'scheme_colors'  => array( '#1D2327', '#F0B849', '#2C3338', '#3858E9' ),
);
PHP

echo "Created $FOLDER from example-site/."
echo "Next: $HERE/bin/build.sh \"$FOLDER\" <out-dir>"
