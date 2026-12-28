<?php
/**
 * Guard rails: keeps the CMS out of search engines, hides unused screens and stops anonymous enumeration.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Settings > Reading "Discourage search engines" stays on: the public site is the Next.js one, so an indexed CMS
// would only duplicate it. The option is forced, so ticking the box off in the admin has no effect.
add_filter( 'pre_option_blog_public', static fn () => '0' );

// Pages: the site reads posts, FAQs and media. The Pages screen is only shown when the client asks for it.
if ( ! vizuh_cms( 'show_pages' ) ) {
	add_action(
		'admin_menu',
		static function () {
			remove_menu_page( 'edit.php?post_type=page' );
		},
		999
	);

	add_action(
		'admin_bar_menu',
		static function ( WP_Admin_Bar $bar ) {
			$bar->remove_node( 'new-page' );
		},
		999
	);
}

// REST: anonymous visitors cannot list users (login names) or comments. Author pages use WPGraphQL, not these routes.
add_filter(
	'rest_endpoints',
	static function ( array $endpoints ) {
		if ( is_user_logged_in() ) {
			return $endpoints;
		}
		foreach ( array_keys( $endpoints ) as $route ) {
			if ( str_starts_with( $route, '/wp/v2/users' ) || str_starts_with( $route, '/wp/v2/comments' ) ) {
				unset( $endpoints[ $route ] );
			}
		}
		return $endpoints;
	}
);

// Application passwords (API tokens for REST logins): only the listed logins may have one. Everyone else, administrators
// included, still logs in with the password form.
if ( array() === vizuh_cms( 'app_password_users' ) ) {
	add_filter( 'wp_is_application_passwords_available', '__return_false' );
} else {
	add_filter(
		'wp_is_application_passwords_available_for_user',
		static fn ( $available, $user ) => $available && in_array( $user->user_login, vizuh_cms( 'app_password_users' ), true ),
		10,
		2
	);
}

// Author enumeration: /?author=1 redirects to /author/<login name>/, which discloses the admin login. Send numeric
// author queries to the home page instead. Author archive URLs themselves stay unchanged.
add_action(
	'template_redirect',
	static function () {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- a public read-only query, nothing is changed.
		if ( isset( $_GET['author'] ) && is_numeric( $_GET['author'] ) ) {
			wp_safe_redirect( home_url( '/' ), 301 );
			exit;
		}
	},
	1
);

// Search engines: the CMS is never a result (the public site is Next.js). blog_public=0 asks for noindex in the HTML;
// the front page and feeds get the same answer as a response header. WPGraphQL and the REST API already send noindex.
add_action(
	'send_headers',
	static function () {
		header( 'X-Robots-Tag: noindex, nofollow', true );
	}
);

// Yoast's XML sitemap would list the CMS pages to crawlers. It is switched off here, as is WordPress core's sitemap,
// so those URLs answer 404. robots.txt then has no Sitemap line.
add_filter(
	'option_wpseo',
	static function ( $options ) {
		if ( is_array( $options ) ) {
			$options['enable_xml_sitemap'] = false;
		}
		return $options;
	}
);
add_filter( 'wp_sitemaps_enabled', '__return_false' );
