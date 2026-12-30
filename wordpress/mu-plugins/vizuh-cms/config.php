<?php
/**
 * Client config: reading, validation and access.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Optional keys and their defaults. "prefix", "name", "graphql_prefix", "cms_url", "frontend_url" and "scheme_colors" are required.
const VIZUH_CMS_DEFAULTS = array(
	'hidden_categories'   => array( 'uncategorized' ),
	'show_pages'          => false,
	'app_password_users'  => array(),
	'dashboard'           => false,
	'dashboard_help'      => array(),
	'dashboard_top_posts' => false,
	'hidden_post_columns' => array(),
	'public_post_url'     => '',
	'allowed_blocks'      => array(),
	'allowed_embeds'      => array(),
	'disabled_modules'    => array(),
);

// Providers for "allowed_embeds", with the hosts of the addresses editors paste.
const VIZUH_CMS_EMBED_HOSTS = array(
	'youtube' => array( 'youtube.com', 'm.youtube.com', 'youtu.be' ),
	'vimeo'   => array( 'vimeo.com', 'player.vimeo.com' ),
);

// Per-client files the core replaces. The first list is prefixed with the client's prefix.
const VIZUH_CMS_LEGACY_PREFIXED = array( 'cms-guard', 'hide-uncategorized', 'plugin-autoupdate', 'admin-notices', 'smtp', 'admin-brand', 'editorial', 'revalidate' );
const VIZUH_CMS_LEGACY_SHARED   = array( 'headless-admin-trim' );

/** A setting of the running site. */
function vizuh_cms( string $key ): mixed {
	return $GLOBALS['vizuh_cms_site'][ $key ];
}

/** The client's config array, or an error message. */
function vizuh_cms_read_config( string $file ): array|string {
	if ( ! is_file( $file ) ) {
		return 'vizuh-cms-site/config.php is missing.';
	}
	try {
		$site = require $file;
	} catch ( \Throwable $e ) {
		return 'vizuh-cms-site/config.php cannot be read: ' . $e->getMessage();
	}
	return is_array( $site ) ? $site : 'vizuh-cms-site/config.php must return an array.';
}

/**
 * Problems in a client config. An empty list means it is safe to load.
 *
 * @param array    $site      Client config.
 * @param string[] $addresses This installation's WordPress address and site address.
 * @return string[]
 */
function vizuh_cms_config_errors( array $site, array $addresses ): array {
	$is_match = static fn ( string $key, string $pattern ): bool => is_string( $site[ $key ] ?? null ) && 1 === preg_match( $pattern, $site[ $key ] );
	$is_list  = static fn ( mixed $value, string $pattern ): bool => is_array( $value ) && array_is_list( $value )
		&& array() === array_filter( $value, static fn ( $item ) => ! is_string( $item ) || 1 !== preg_match( $pattern, $item ) );

	$settings = array_merge( VIZUH_CMS_DEFAULTS, $site );
	$checks   = array(
		'prefix must be lowercase letters and digits.'     => $is_match( 'prefix', '/^[a-z][a-z0-9]*$/D' ),
		'name must not be empty.'                          => $is_match( 'name', '/\S/' ),
		'graphql_prefix must be letters and digits, starting with a capital.' => $is_match( 'graphql_prefix', '/^[A-Z][A-Za-z0-9]*$/D' ),
		'cms_url must be an http(s) address.'              => $is_match( 'cms_url', '#^https?://[^/\s]+#' ),
		'frontend_url must be an http(s) address.'         => $is_match( 'frontend_url', '#^https?://[^/\s]+#' ),
		'scheme_colors must be four #RRGGBB colours.'      => $is_list( $site['scheme_colors'] ?? null, '/^#[0-9a-f]{6}$/iD' ) && 4 === count( $site['scheme_colors'] ),
		'hidden_categories must be a list of slugs.'       => $is_list( $settings['hidden_categories'], '/\S/' ),
		'app_password_users must be a list of logins.'     => $is_list( $settings['app_password_users'], '/\S/' ),
		'show_pages must be true or false.'                => is_bool( $settings['show_pages'] ),
		'dashboard must be true or false.'                 => is_bool( $settings['dashboard'] ),
		'dashboard_help must be a list of texts.'          => $is_list( $settings['dashboard_help'], '/\S/' ),
		'hidden_post_columns must be a list of column names.' => $is_list( $settings['hidden_post_columns'], '/^[\w-]+$/D' ),
		'allowed_blocks must be a list of block names, like core/paragraph.' => $is_list( $settings['allowed_blocks'], '#^[a-z][a-z0-9-]*/[a-z][a-z0-9-]*$#D' ),
		'allowed_embeds must be a list of: ' . implode( ', ', array_keys( VIZUH_CMS_EMBED_HOSTS ) ) . '.' => $is_list( $settings['allowed_embeds'], '/^(' . implode( '|', array_keys( VIZUH_CMS_EMBED_HOSTS ) ) . ')$/D' ),
		'dashboard_top_posts must be true or false.'       => is_bool( $settings['dashboard_top_posts'] ),
		'public_post_url must be an http(s) address with %postname%.' => '' === $settings['public_post_url'] || $is_match( 'public_post_url', '#^https?://[^/\s%]+/[^\s%]*%postname%[^\s%]*$#D' ),
		'disabled_modules must be a list of module names.' => $is_list( $settings['disabled_modules'], '/^(' . implode( '|', VIZUH_CMS_MODULES ) . ')$/D' ),
	);
	$errors   = array();
	foreach ( $checks as $message => $ok ) {
		if ( ! $ok ) {
			$errors[] = $message;
		}
	}

	$known   = array_merge( array( 'prefix', 'name', 'graphql_prefix', 'cms_url', 'frontend_url', 'scheme_colors' ), array_keys( VIZUH_CMS_DEFAULTS ) );
	$unknown = array_diff( array_keys( $site ), $known );
	if ( $unknown ) {
		$errors[] = 'unknown settings: ' . implode( ', ', $unknown ) . '.';
	}

	if ( $errors ) {
		return $errors;
	}

	// The core hides this WordPress from search engines, so it must never run on a site visitors read: not on another
	// client's installation, and not where WordPress itself serves the public address.
	$cms_host = vizuh_cms_host( $site['cms_url'] );
	foreach ( $addresses as $address ) {
		if ( vizuh_cms_host( $address ) !== $cms_host ) {
			return array( 'this WordPress runs at ' . $address . ', not at the configured cms_url.' );
		}
	}
	if ( vizuh_cms_host( $site['frontend_url'] ) === $cms_host ) {
		return array( 'cms_url and frontend_url are the same site. The core is for headless sites only and would remove a public site from Google.' );
	}
	if ( '' !== $settings['public_post_url'] && vizuh_cms_host( $settings['public_post_url'] ) === $cms_host ) {
		return array( 'public_post_url is on the CMS. It must be the address of an article on the public site.' );
	}
	return array();
}

/**
 * Old copies still in the mu-plugins folder: files the core replaces, and client files that now live in extras/. Loading
 * both would send every webhook twice, or stop the site with a "cannot redeclare" error.
 *
 * @param array  $site Client config.
 * @param string $dir  The mu-plugins directory.
 * @return string[]
 */
function vizuh_cms_legacy_errors( array $site, string $dir ): array {
	$prefix = is_string( $site['prefix'] ?? null ) ? $site['prefix'] : '';
	$names  = array_merge(
		array_map( static fn ( $name ) => $prefix . '-' . $name, VIZUH_CMS_LEGACY_PREFIXED ),
		VIZUH_CMS_LEGACY_SHARED,
		array_map( static fn ( $file ) => basename( $file, '.php' ), (array) glob( $dir . '/vizuh-cms-site/extras/*.php' ) )
	);
	$found  = array_filter( array_unique( $names ), static fn ( $name ) => is_file( $dir . '/' . $name . '.php' ) );
	return $found ? array( 'remove the old copies from mu-plugins: ' . implode( '.php, ', $found ) . '.php.' ) : array();
}

/** Host of an address, without "www.", plus the port when it is not a default one. */
function vizuh_cms_host( string $url ): string {
	$parts = wp_parse_url( $url );
	$host  = strtolower( (string) ( $parts['host'] ?? '' ) );
	return preg_replace( '/^www\./', '', $host ) . ( in_array( $parts['port'] ?? 443, array( 80, 443 ), true ) ? '' : ':' . $parts['port'] );
}

/**
 * Logs config problems and shows them to administrators.
 *
 * @param string[] $errors Problems found.
 */
function vizuh_cms_report( array $errors ): void {
	$message = 'Vizuh CMS core is off: ' . implode( ' ', $errors );
	error_log( $message ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- the only signal outside the admin.
	add_action(
		'admin_notices',
		static function () use ( $message ) {
			if ( current_user_can( 'manage_options' ) ) {
				echo '<div class="notice notice-error"><p>' . esc_html( $message ) . '</p></div>';
			}
		}
	);
}
