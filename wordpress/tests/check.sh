#!/usr/bin/env bash
# Builds example-site/ and checks what the core does on a throwaway WordPress (tests/run.sh, Podman).
# Usage: check.sh [out-dir]
#
# An out-dir is kept, with the recordings. Without one, the recordings are removed on exit.
# Host needs bash, jq, grep and diff. Prints one ok/FAIL line per assertion and exits 1 if any failed.
set -Eeuo pipefail

if (( $# > 1 )); then
	echo "Usage: $(basename "$0") [out-dir]" >&2
	exit 2
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

OUT="${1:-$WORK/out}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

# Core build, and a public build whose front end is the WordPress address: the core must switch itself off.
"$ROOT/bin/build.sh" "$ROOT/example-site" "$WORK/core" >/dev/null
cp -R "$ROOT/example-site" "$WORK/public-site"
sed -i -E "s#('frontend_url' +=> )'[^']+'#\1'http://localhost:8080'#" "$WORK/public-site/config.php"
"$ROOT/bin/build.sh" "$WORK/public-site" "$WORK/public" >/dev/null
mkdir "$WORK/none"

# The optional editor screens, which the example leaves off.
cp -R "$ROOT/example-site" "$WORK/screens-site"
sed -i "s#^);#\t'dashboard' => true,\n\t'dashboard_help' => array( 'Use <b>one</b> topic.' ),\n\t'hidden_post_columns' => array( 'tags', 'wpseo-links' ),\n\t'public_post_url' => 'https://acmetours.com/blog/%postname%',\n\t'allowed_blocks' => array( 'core/paragraph', 'core/heading' ),\n\t'dashboard_top_posts' => true,\n\t'allowed_embeds' => array( 'youtube', 'vimeo' ),\n);#" "$WORK/screens-site/config.php"
"$ROOT/bin/build.sh" "$WORK/screens-site" "$WORK/screens" >/dev/null

if ! "$ROOT/tests/run.sh" "$OUT" "core=$WORK/core:acme" "screens=$WORK/screens:acme" "public=$WORK/public:acme" "none=$WORK/none:acme"; then
	echo "FAIL run.sh did not finish"
	exit 1
fi

C="$OUT/core"
P="$OUT/public"
N="$OUT/none"
S="$OUT/screens"
pass=0
fails=0

check() {
	local name="$1"
	shift
	if "$@"; then
		echo "ok    $name"
		pass=$((pass + 1))
	else
		echo "FAIL  $name"
		fails=$((fails + 1))
	fi
}

# Lines of one "== <name>" section of a recording.
section() {
	awk -v h="== $2" '$0 == h { f = 1; next } /^== / { f = 0 } f' "$1"
}

# A JSON filter on a recording must be true.
jqf() {
	jq -e "$2" "$1" >/dev/null
}

# Webhook bodies sent to one URL, each with the secret. $3 is the expected list of bodies as JSON.
hook() {
	jq -e --arg u "$2" --argjson e "$3" '
		([.[] | select(.[0] == $u)] | all(.[]; .[1] == "test-secret"))
		and (([.[] | select(.[0] == $u) | .[2] | fromjson] | sort_by(tostring)) == ($e | sort_by(tostring)))
	' "$1" >/dev/null
}

# Section of a recording contains a line matching a regex.
section_has() {
	grep -qiE "$3" <<< "$(section "$1" "$2")"
}

# Section of a recording does not contain a text.
section_lacks() {
	! grep -qF "$3" <<< "$(section "$1" "$2")"
}

for url in http://revalidate.test/a http://revalidate.test/b; do
	check "core hook-one-post $url" hook "$C/hook-one-post.json" "$url" '[{"slug":"alpha"}]'
	check "core hook-rename $url" hook "$C/hook-rename.json" "$url" '[{"slug":"beta-new"},{"slug":"beta"}]'
	check "core hook-trash $url" hook "$C/hook-trash.json" "$url" '[{"slug":"gamma"}]'
	check "core hook-numeric-slug $url" hook "$C/hook-numeric-slug.json" "$url" '[{"slug":"2026"}]'
	check "core hook-bulk $url" hook "$C/hook-bulk.json" "$url" '[{}]'
	check "core hook-term $url" hook "$C/hook-term.json" "$url" '[{}]'
	check "core hook-faq $url" hook "$C/hook-faq.json" "$url" '[{"type":"faq"}]'
	check "core hook-draft $url" hook "$C/hook-draft.json" "$url" '[]'
done

check "core editor-save: meta of the post" jqf "$C/editor-save.json" '.[0]._acme_editor_updated == "now" and (.[0] | has("_acme_editor_updated_by") and has("_acme_sources"))'
check "core editor-save: user meta" jqf "$C/editor-save.json" '.[1] | has("acme_job_title") and (has("acme_photo_url") | not)'
check "core editor-save: GraphQL sources" jqf "$C/editor-save.json" '.[2].post.sources | length == 2'
check "core editor-save: GraphQL author" jqf "$C/editor-save.json" '.[2].post.author.node.jobTitle == "Editor in chief"'
check "core editor-save: no errors" jqf "$C/editor-save.json" '.[3] == null'
check "core editor-save-bad-nonce: nothing saved" jqf "$C/editor-save-bad-nonce.json" '. == []'
check "core schema: AcmeSource type" jqf "$C/schema.json" 'has("AcmeSource")'

check "core reads: blog_public is 0" jqf "$C/reads.json" '.blog_public == "0"'
check "core reads: comments closed" jqf "$C/reads.json" '.comments_open == false'
check "core reads: no application passwords" jqf "$C/reads.json" '.app_passwords == [false, false]'
check "core reads: REST hides hidden-post" jqf "$C/reads.json" '(.rest_posts | index("hidden-post") | not) and (.rest_posts | index("alpha") != null)'
check "core reads: GraphQL hides hidden-post" jqf "$C/reads.json" '(.graphql_posts | index("hidden-post") | not) and (.graphql_posts | index("alpha") != null)'
check "core reads: no comment types" jqf "$C/reads.json" '.comment_types == []'
check "core reads: core sitemap off" jqf "$C/reads.json" '.core_sitemap == false'
check "core reads: auto-update for minor only" jqf "$C/reads.json" '.autoupdate == [true, false]'

check "core http: xmlrpc is forbidden" section_has "$C/http.txt" /xmlrpc.php '^HTTP/[0-9.]+ 403'
check "core http: users is not found" section_has "$C/http.txt" /wp-json/wp/v2/users '^HTTP/[0-9.]+ 404'
check "core http: comments is not found" section_has "$C/http.txt" /wp-json/wp/v2/comments '^HTTP/[0-9.]+ 404'
check "core http: author archive redirects home" section_has "$C/http.txt" '/?author=1' '^HTTP/[0-9.]+ 301'
check "core http: author archive location is home" section_has "$C/http.txt" '/?author=1' '^location: http://localhost:8080/?$'
check "core http: home is noindex, nofollow" section_has "$C/http.txt" / '^x-robots-tag: noindex, nofollow$'
check "core http: signed-in users/me is 200" section_has "$C/http.txt" 'signed-in users/me' '^200$'

check "core admin: no Pages menu" section_lacks "$C/admin.txt" menu 'post_type=page'
check "core admin: no Comments menu" section_lacks "$C/admin.txt" menu 'edit-comments.php'
check "core admin: no Appearance menu" section_lacks "$C/admin.txt" menu 'themes.php'
check "core admin: colour scheme is the client's" section_has "$C/admin.txt" 'colour scheme stylesheet' 'vizuh-cms-site/colors.css'
check "core login: client stylesheet" grep -qF 'vizuh-cms-site/login.css' "$C/login-head.html"

check "core screens: off by default" jq -e -n --slurpfile a "$C/screens.json" --slurpfile b "$N/screens.json" '$a[0] | del(.box, .box_author, .boxes, .boxes_subscriber, .top) == ($b[0] | del(.box, .box_author, .boxes, .boxes_subscriber, .top))'
check "core screens: dashboard untouched" jqf "$C/screens.json" '.boxes | (index("dashboard_primary") != null) and (index("acme-start") | not)'
check "screens: View sends editors to the public article" section_has "$S/view.txt" 'signed-in /alpha/' '^302 https://acmetours.com/blog/alpha$'
check "screens: only that address changes" diff -q <(grep -vF 'acmetours.com/blog/alpha' "$S/view.txt") <(awk '/^== signed-in \/alpha\/$/ { print; getline; next } 1' "$C/view.txt")
check "screens: preview stays on WordPress" section_has "$S/view.txt" 'signed-in /alpha/?preview=true' '^200'
check "screens: visitors are not redirected" section_has "$S/view.txt" 'visitor /alpha/' '^200'
check "screens: locked posts stay on WordPress" section_has "$S/view.txt" 'signed-in /locked/' '^200'
check "core screens: View is unchanged" section_has "$C/view.txt" 'signed-in /alpha/' '^200'
check "screens: columns hidden by default" jqf "$S/screens.json" '.columns == ["tags", "wpseo-links"]'
check "screens: a saved column choice wins" jqf "$S/screens.json" '.columns_saved == ["tags"]'
check "screens: only our box and Site Health" jqf "$S/screens.json" '.boxes == ["acme-start", "dashboard_site_health"] and .welcome == false'
check "screens: no box for subscribers" jqf "$S/screens.json" '.boxes_subscriber == []'
check "screens: box is escaped" jqf "$S/screens.json" '.box | contains("Use &lt;b&gt;one&lt;/b&gt; topic.") and (contains("<b>") | not)'
check "screens: box lists drafts" jqf "$S/screens.json" '(.box | contains("&lt;b&gt;Other&lt;/b&gt; draft")) and (.box_author | contains("Title own-draft")) and (.box_author | contains("Other") or contains("alpha") | not)'
check "screens: box links to public articles" jqf "$S/screens.json" '[.box | scan("href=\"https://acmetours.com/blog/([a-z0-9-]+)\"")[0]] | length > 0 and (index("locked") or index("hidden-post") | not)'
check "core screens: every block is allowed" jqf "$C/screens.json" '.blocks_post == true'
check "screens: posts get the block list" jqf "$S/screens.json" '.blocks_post == ["core/paragraph", "core/heading"]'
check "screens: pages and other editors keep every block" jqf "$S/screens.json" '.blocks_page == true and .blocks_none == true'
check "screens: a stricter list from a plugin is kept" jqf "$S/screens.json" '.blocks_other_plugin == ["core/heading"] and .blocks_none_allowed == false'
check "core screens: no top articles or embed limit" jqf "$C/screens.json" '(.top | map(contains("Top articles")) | any | not) and .embed_script == false and .embeds == [null, null, null, null] and .embed_html == ["<iframe></iframe>", "<iframe></iframe>"]'
check "screens: top articles by clicks, per post, published only" jqf "$S/screens.json" '.top[0] | contains("29 Nov to 26 Dec 2026") and (capture("(?<list>Top articles.*?</ul>)"; "s").list | [scan(">Title ([a-z0-9-]+)</a> <span class=\"description\">([^<]+)<")] == [["alpha","1,200 clicks, shown 5,000 times"],["bulk-2","7 clicks, shown 90 times"],["bulk-1","7 clicks, shown 80 times"],["bulk-3","2 clicks, shown 3 times"],["bulk-4","1 click, shown 9 times"]])'
check "screens: top articles say when there are no numbers" jqf "$S/screens.json" '(.top | length == 4) and (.top[1:4] | all(contains("No Google Search numbers yet") and contains("Recently published")))'
check "screens: no top articles for authors" jqf "$S/screens.json" '.box_author | contains("Top articles") | not'
check "screens: only YouTube and Vimeo can be embedded" jqf "$S/screens.json" '.embeds == [null, null, "oembed_invalid_url", "oembed_invalid_url"] and .embed_script == true and .embed_html == ["<iframe></iframe>", "<a href=\"https://open.spotify.com/track/1\">https://open.spotify.com/track/1</a>"]'
check "screens: a video file becomes a link" jqf "$S/screens.json" '.video_file == "<p><a href=\"https://example.com/talk.mp4\">https://example.com/talk.mp4</a></p>"'
check "core screens: a video file plays as before" jqf "$C/screens.json" '.video_file | contains("<video")'
check "screens: drafts leave out articles taken offline" jqf "$S/screens.json" '.drafts_have_dates == [true, true, true] and (.box | contains("Title planned") and contains("Title backdated")) and (.box | contains("Title offline") | not)'
check "screens: other pages as without it" cmp -s "$S/http.txt" "$C/http.txt"
check "screens: REST and GraphQL as without it" cmp -s "$S/reads.json" "$C/reads.json"
# One scenario breaks PlugnRank on purpose, which must be logged and nothing else.
check "screens: a broken PlugnRank is logged" grep -qF 'Vizuh CMS: no search numbers from PlugnRank: PlugnRank changed.' "$S/php-log.txt"
check "screens: no other PHP errors" cmp -s <(grep -vF 'no search numbers from PlugnRank' "$S/php-log.txt") "$C/php-log.txt"

check "public: http.txt as without core" cmp -s "$P/http.txt" "$N/http.txt"
check "public: reads.json as without core" cmp -s "$P/reads.json" "$N/reads.json"
check "public: login-head.html as without core" cmp -s "$P/login-head.html" "$N/login-head.html"
check "public: log says headless sites only" grep -qF 'headless sites only' "$P/php-log.txt"

echo "$pass passed, $fails failed"
(( fails == 0 ))
