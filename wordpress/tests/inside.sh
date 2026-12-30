#!/usr/bin/env bash
# Runs inside the WordPress CLI container. Started by run.sh; arguments are <label>:<prefix>.
set -Eeuo pipefail

root=/tmp/wp
url=http://localhost:8080
mkdir -p "$root"
cd "$root"
printf '[client]\nskip-ssl\n' > ~/.my.cnf

wp core download --version="$WORDPRESS_VERSION" --quiet
# The constants each client sets in wp-config.php, built from the prefix under test.
cat > /tmp/client-constants.php <<'PHP'
<?php
$p = strtoupper( (string) getenv( 'CMS_PREFIX' ) );
if ( '' !== $p ) {
	define( $p . '_REVALIDATE_URL', 'http://revalidate.test/a, http://revalidate.test/b' );
	define( $p . '_REVALIDATE_SECRET', 'test-secret' );
	define( $p . '_SMTP_HOST', 'smtp.test' );
	define( $p . '_SMTP_PORT', 465 );
	define( $p . '_SMTP_USER', 'user' );
	define( $p . '_SMTP_PASS', 'pass' );
	define( $p . '_SMTP_FROM', 'no-reply@example.com' );
}
PHP
# Web server front controller: real files and /wp-admin/ as they are, everything else through WordPress.
cat > /tmp/router.php <<'PHP'
<?php
$path = parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH );
if ( '/' !== $path && ( is_file( $_SERVER['DOCUMENT_ROOT'] . $path ) || is_file( $_SERVER['DOCUMENT_ROOT'] . rtrim( $path, '/' ) . '/index.php' ) ) ) {
	return false;
}
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['PHP_SELF']    = '/index.php';
require $_SERVER['DOCUMENT_ROOT'] . '/index.php';
PHP
until (exec 3<>/dev/tcp/127.0.0.1/3306) 2>/dev/null; do sleep 0.5; done
wp config create --dbname=wp --dbuser=root --dbpass=root --dbhost=127.0.0.1 --skip-check --quiet --extra-php <<'PHP'
require '/tmp/client-constants.php';
define( 'WP_ENVIRONMENT_TYPE', 'local' );
define( 'WP_DEBUG', true );
define( 'WP_DEBUG_DISPLAY', false );
define( 'WP_DEBUG_LOG', '/tmp/debug.log' );
define( 'DISABLE_WP_CRON', true );
PHP
until wp db query 'SELECT 1' >/dev/null 2>&1; do sleep 0.5; done
wp core install --url="$url" --title=Test --admin_user=admin --admin_password=admin --admin_email=a@example.com --skip-email --quiet
wp user create publisher editor@example.com --role=editor --quiet
wp rewrite structure '/%postname%/' --quiet
wp plugin install wp-graphql ${WPGRAPHQL_VERSION:+--version="$WPGRAPHQL_VERSION"} --activate --quiet
if [[ -d /plugnrank ]]; then
  cp -R /plugnrank wp-content/plugins/plugnrank
  wp plugin activate plugnrank --quiet
fi
wp eval-file /tests/snapshot.php seed none
wp db export /tmp/seed.sql --quiet
echo "WordPress $(wp core version), WPGraphQL $(wp plugin get wp-graphql --field=version), $(php -r 'echo PHP_VERSION;')"

scenarios=(hook-one-post hook-numeric-slug hook-rename hook-trash hook-bulk hook-term hook-faq hook-draft editor-save editor-save-bad-nonce schema reads screens)

for entry in "$@"; do
  label=${entry%%:*}
  export CMS_PREFIX=${entry#*:}
  dir=/out/$label
  mkdir -p "$dir"
  rm -rf wp-content/mu-plugins
  cp -R "/sets/$label" wp-content/mu-plugins
  # The core only starts at its own address, and this copy runs on localhost.
  if [[ -f wp-content/mu-plugins/vizuh-cms-site/config.php ]]; then
    sed -i -E "s#('cms_url' +=> )'[^']+'#\\1'$url'#" wp-content/mu-plugins/vizuh-cms-site/config.php
  fi
  : > /tmp/debug.log

  for scenario in "${scenarios[@]}"; do
    wp db import /tmp/seed.sql --quiet
    wp eval-file /tests/snapshot.php "$scenario" "$CMS_PREFIX" > "$dir/$scenario.json" 2> /tmp/stderr || { echo "$label $scenario FAILED"; cat /tmp/stderr; }
  done

  wp db import /tmp/seed.sql --quiet
  php -S 0.0.0.0:8080 -t "$root" /tmp/router.php >/tmp/server.log 2>&1 &
  server=$!
  until curl -s -o /dev/null "$url/wp-login.php"; do sleep 0.3; done
  jar=$(mktemp)
  curl -s -o /dev/null -c "$jar" -b 'wordpress_test_cookie=WP%20Cookie%20check' -d 'log=admin&pwd=admin&testcookie=1' "$url/wp-login.php"
  {
    for path in /xmlrpc.php /wp-json/wp/v2/users /wp-json/wp/v2/comments '/?author=1' / /feed/ /wp-sitemap.xml /robots.txt; do
      echo "== $path"
      curl -s -D - -o /dev/null "$url$path" | tr -d '\r' | grep -iE '^(HTTP|location|x-robots-tag|x-pingback)' || true
    done
    echo "== signed-in users/me"
    nonce=$(curl -s -b "$jar" "$url/wp-admin/admin-ajax.php?action=rest-nonce")
    curl -s -o /dev/null -w '%{http_code}\n' -b "$jar" -H "X-WP-Nonce: $nonce" "$url/wp-json/wp/v2/users/me"
  } > "$dir/http.txt"
  curl -s -b "$jar" "$url/wp-admin/" > /tmp/admin.html
  {
    echo '== menu'
    sed -n '/id="adminmenu"/,/id="collapse-menu"/p' /tmp/admin.html | grep -oE "href='[^']+'" | sort -u
    echo '== toolbar'
    grep -oE "id='wp-admin-bar-[^']+'|id=\"wp-admin-bar-[^\"]+\"" /tmp/admin.html | tr -d "\"'" | sort -u
    echo '== plugnrank notice'
    sed -n '/id="wpbody-content"/,$p' /tmp/admin.html | grep -c 'Cole a chave do PlugnRank' || true
    echo '== colour scheme stylesheet'
    grep -oE "id='colors-css' href='[^']+'|id=\"colors-css\" href=\"[^\"]+\"" /tmp/admin.html | sed -E 's/[?&]ver=[^"'"'"']*//' || true
  } > "$dir/admin.txt"
  {
    echo '== view links'
    id=$(wp post list --name=alpha --post_type=post --field=ID)
    curl -s -b "$jar" "$url/wp-admin/post.php?post=$id&action=edit" > /tmp/edit.html
    grep -A2 -E "id=['\"]wp-admin-bar-view['\"]" /tmp/edit.html | grep -oE "href=['\"][^'\"]+['\"]" | tr '"' "'" || true
    # The editor starts from the post preloaded in the page.
    grep -oE '"link":"[^"]*alpha[^"]*"' /tmp/edit.html | sort -u || true
  } >> "$dir/admin.txt"
  curl -s -b "$jar" "$url/wp-admin/options-discussion.php" -o /dev/null -w '%{http_code} %{redirect_url}\n' >> "$dir/admin.txt"
  curl -s "$url/wp-login.php" | sed -n '/<head>/,/<\/head>/p' > "$dir/login-head.html"
  kill "$server"
  wait "$server" 2>/dev/null || true
  grep -vE 'sendmail|wp_mail' /tmp/debug.log | sed -E 's/^\[[^]]+\] //' | sort -u > "$dir/php-log.txt" || true
  echo "$label done"
done
