<?php
/**
 * Checks that a wrong client config or an unsafe install switches the core off with a reason, without a fatal error.
 *
 * Run: php config-test.php (needs PHP 8.1+, no WordPress).
 *
 * @package VizuhCms
 */

// phpcs:disable WordPress.Security.EscapeOutput, WordPress.WP.AlternativeFunctions, Squiz.Commenting

define( 'ABSPATH', __DIR__ );
const VIZUH_CMS_MODULES = array( 'guard', 'trim', 'uncategorized', 'autoupdate', 'notices', 'smtp', 'brand', 'editorial', 'revalidate', 'screens' );

function wp_parse_url( string $url ) {
	return parse_url( $url );
}

require __DIR__ . '/../mu-plugins/vizuh-cms/config.php';

$good = array(
	'prefix'         => 'acme',
	'name'           => 'Acme Tours',
	'graphql_prefix' => 'Acme',
	'cms_url'        => 'https://cms.acmetours.com',
	'frontend_url'   => 'https://acmetours.com',
	'scheme_colors'  => array( '#142D45', '#FCC042', '#1C3F60', '#2A5A8A' ),
);
$cms  = array( 'https://cms.acmetours.com', 'https://cms.acmetours.com' );
$fail = 0;

$expect = static function ( string $label, array $errors, ?string $text ) use ( &$fail ): void {
	$ok = null === $text ? array() === $errors : 1 === count( $errors ) && str_contains( $errors[0], $text );
	echo $ok ? 'ok   ' : 'FAIL ', $label, $ok ? '' : ' => ' . json_encode( $errors ), "\n";
	$fail += $ok ? 0 : 1;
};
$with = static fn ( array $changes ): array => vizuh_cms_config_errors( array_merge( $good, $changes ), $cms );

$expect( 'valid config', vizuh_cms_config_errors( $good, $cms ), null );
$expect( 'valid optional settings', $with( array( 'show_pages' => true, 'app_password_users' => array( 'x' ), 'disabled_modules' => array( 'editorial' ), 'hidden_categories' => array() ) ), null );
$at = static fn ( string $siteurl, string $home, array $changes = array() ): array => vizuh_cms_config_errors( array_merge( $good, $changes ), array( $siteurl, $home ) );
$expect( 'address with a path and default port', $at( 'https://cms.acmetours.com:443/wp', 'https://CMS.acmetours.com' ), null );
$expect( 'another WordPress site', $at( 'https://other.example', 'https://other.example' ), 'not at the configured cms_url' );
$expect( 'the public site itself', $at( 'https://acmetours.com', 'https://acmetours.com' ), 'not at the configured cms_url' );
$expect( 'WordPress serving the public address', $at( 'https://cms.acmetours.com', 'https://acmetours.com' ), 'not at the configured cms_url' );
$expect( 'public site declared as the CMS', $at( 'https://acmetours.com', 'https://acmetours.com', array( 'cms_url' => 'https://www.acmetours.com' ) ), 'headless sites only' );
$expect( 'local ports', $at( 'http://localhost:8080', 'http://localhost:8080', array( 'cms_url' => 'http://localhost:8080', 'frontend_url' => 'http://localhost:3000' ) ), null );
$expect( 'missing CMS address', vizuh_cms_config_errors( array_diff_key( $good, array( 'cms_url' => 1 ) ), $cms ), 'cms_url must be' );
$expect( 'prefix with a dash', $with( array( 'prefix' => 'acme-tours' ) ), 'prefix' );
$expect( 'prefix with a trailing newline', $with( array( 'prefix' => "acme\n" ) ), 'prefix' );
$expect( 'missing name', vizuh_cms_config_errors( array_diff_key( $good, array( 'name' => 1 ) ), $cms ), 'name' );
$expect( 'lowercase GraphQL prefix', $with( array( 'graphql_prefix' => 'acme' ) ), 'graphql_prefix' );
$expect( 'frontend without scheme', $with( array( 'frontend_url' => 'acmetours.com' ) ), 'frontend_url' );
$expect( 'three colours', $with( array( 'scheme_colors' => array( '#000000', '#000000', '#000000' ) ) ), 'scheme_colors' );
$expect( 'misspelled setting', $with( array( 'app_pasword_users' => array( 'x' ) ) ), 'unknown settings: app_pasword_users' );
$expect( 'unknown module', $with( array( 'disabled_modules' => array( 'editorials' ) ) ), 'disabled_modules' );
$expect( 'nested list in modules', $with( array( 'disabled_modules' => array( array( 'editorial' ) ) ) ), 'disabled_modules' );
$expect( 'login as a string', $with( array( 'app_password_users' => 'publisher' ) ), 'app_password_users' );
$expect( 'valid screens settings', $with( array( 'dashboard' => true, 'dashboard_help' => array( 'Add an excerpt.' ), 'hidden_post_columns' => array( 'wpseo-links' ), 'public_post_url' => 'https://acmetours.com/blog/%postname%' ) ), null );
$expect( 'dashboard as text', $with( array( 'dashboard' => 'yes' ) ), 'dashboard must' );
$expect( 'help as one text', $with( array( 'dashboard_help' => 'Add an excerpt.' ) ), 'dashboard_help' );
$expect( 'column with a space', $with( array( 'hidden_post_columns' => array( 'wpseo links' ) ) ), 'hidden_post_columns' );
$expect( 'public address without the slug', $with( array( 'public_post_url' => 'https://acmetours.com/blog/' ) ), 'public_post_url' );
$expect( 'public address without a host', $with( array( 'public_post_url' => '/blog/%postname%' ) ), 'public_post_url' );
$expect( 'public address on the CMS', $with( array( 'public_post_url' => 'https://cms.acmetours.com/%postname%' ) ), 'public_post_url is on the CMS' );
$expect( 'valid block list', $with( array( 'allowed_blocks' => array( 'core/paragraph', 'yoast-seo/breadcrumbs' ) ) ), null );
$expect( 'block without a namespace', $with( array( 'allowed_blocks' => array( 'paragraph' ) ) ), 'allowed_blocks' );
$expect( 'one block as text', $with( array( 'allowed_blocks' => 'core/paragraph' ) ), 'allowed_blocks' );
$expect( 'valid embeds and top posts', $with( array( 'allowed_embeds' => array( 'youtube', 'vimeo' ), 'dashboard_top_posts' => true ) ), null );
$expect( 'unknown embed provider', $with( array( 'allowed_embeds' => array( 'spotify' ) ) ), 'allowed_embeds must be a list of: youtube, vimeo.' );
$expect( 'top posts as text', $with( array( 'dashboard_top_posts' => 'yes' ) ), 'dashboard_top_posts' );
$expect( 'pages as text', $with( array( 'show_pages' => 'no' ) ), 'show_pages' );

$dir = sys_get_temp_dir() . '/vizuh-cms-config-' . getmypid();
mkdir( $dir );
$read = static function ( ?string $php ) use ( $dir ): array {
	$file = $dir . '/' . uniqid( 'c' ) . '.php';
	if ( null !== $php ) {
		file_put_contents( $file, $php );
	}
	$result = vizuh_cms_read_config( $file );
	return is_array( $result ) ? array() : array( $result );
};
$expect( 'readable config', $read( '<?php return array();' ), null );
$expect( 'missing file', $read( null ), 'missing' );
$expect( 'syntax error', $read( '<?php return array( ;' ), 'cannot be read' );
$expect( 'error thrown inside', $read( '<?php return undefined_function();' ), 'cannot be read' );
$expect( 'no array returned', $read( '<?php $a = 1;' ), 'must return an array' );

$expect( 'clean folder', vizuh_cms_legacy_errors( $good, $dir ), null );
touch( $dir . '/other-cms-guard.php' );
$expect( 'file of another client', vizuh_cms_legacy_errors( $good, $dir ), null );
touch( $dir . '/acme-revalidate.php' );
$expect( 'old client file', vizuh_cms_legacy_errors( $good, $dir ), 'acme-revalidate.php' );
touch( $dir . '/headless-admin-trim.php' );
$expect( 'old shared file', vizuh_cms_legacy_errors( $good, $dir ), 'headless-admin-trim.php' );

unlink( $dir . '/acme-revalidate.php' );
unlink( $dir . '/headless-admin-trim.php' );
mkdir( $dir . '/vizuh-cms-site/extras', 0777, true );
touch( $dir . '/vizuh-cms-site/extras/acme-index.php' );
$expect( 'client file only in extras', vizuh_cms_legacy_errors( $good, $dir ), null );
touch( $dir . '/acme-index.php' );
$expect( 'old copy of an extras file', vizuh_cms_legacy_errors( $good, $dir ), 'acme-index.php' );

unlink( $dir . '/vizuh-cms-site/extras/acme-index.php' );
rmdir( $dir . '/vizuh-cms-site/extras' );
rmdir( $dir . '/vizuh-cms-site' );
array_map( 'unlink', glob( $dir . '/*' ) );
rmdir( $dir );
echo $fail ? "\n$fail failed\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
