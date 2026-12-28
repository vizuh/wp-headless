<?php
/**
 * Headless admin trim: hides comments, themes, post-by-email and privacy screens, and turns comments and XML-RPC off.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Comments: closed everywhere, existing ones hidden, no comment support on any post type.
add_filter( 'comments_open', '__return_false', 20 );
add_filter( 'pings_open', '__return_false', 20 );
add_filter( 'comments_array', '__return_empty_array', 10 );

// XML-RPC (pingbacks, the old remote-publishing API): nothing uses it; it is a common brute-force target.
if ( defined( 'XMLRPC_REQUEST' ) && XMLRPC_REQUEST ) {
	status_header( 403 );
	exit;
}
add_filter( 'xmlrpc_enabled', '__return_false' );
add_filter( 'xmlrpc_methods', '__return_empty_array' );
add_filter(
	'wp_headers',
	static function ( array $headers ) {
		unset( $headers['X-Pingback'] );
		return $headers;
	}
);

// Settings > Writing: no "Post via email" section (any mail to that inbox would be published).
add_filter( 'enable_post_by_email_configuration', '__return_false' );

add_action(
	'init',
	static function () {
		foreach ( get_post_types() as $post_type ) {
			if ( post_type_supports( $post_type, 'comments' ) ) {
				remove_post_type_support( $post_type, 'comments' );
				remove_post_type_support( $post_type, 'trackbacks' );
			}
		}
	},
	100
);

// Admin menu: no Comments, no Appearance (themes, customiser, menus, widgets).
add_action(
	'admin_menu',
	static function () {
		remove_menu_page( 'edit-comments.php' );
		remove_menu_page( 'themes.php' );
		remove_submenu_page( 'options-general.php', 'options-discussion.php' );
		// The public site has its own privacy policy; WordPress's Privacy page setting is unused.
		remove_submenu_page( 'options-general.php', 'options-privacy.php' );
	},
	999
);

// The comments screen itself sends people back to the dashboard.
add_action(
	'admin_init',
	static function () {
		global $pagenow;
		if ( 'edit-comments.php' === $pagenow || 'options-discussion.php' === $pagenow ) {
			wp_safe_redirect( admin_url() );
			exit;
		}
	}
);

// Dashboard and toolbar: no recent-comments box, no comments bubble, no Customise link.
add_action(
	'wp_dashboard_setup',
	static function () {
		remove_meta_box( 'dashboard_recent_comments', 'dashboard', 'normal' );
	}
);

add_action(
	'admin_bar_menu',
	static function ( WP_Admin_Bar $bar ) {
		$bar->remove_node( 'comments' );
		$bar->remove_node( 'customize' );
		$bar->remove_node( 'themes' );
		$bar->remove_node( 'menus' );
		$bar->remove_node( 'widgets' );
	},
	999
);

// Post editor: no "Template" panel. It previews and edits the theme's "Single Posts" template, which the headless
// site never uses.
add_filter(
	'block_editor_settings_all',
	static function ( array $settings ) {
		$settings['supportsTemplateMode'] = false;
		return $settings;
	}
);
