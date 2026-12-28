<?php
/**
 * Client colours and logo in the admin and on the login page.
 *
 * The admin colour scheme is registered under the client prefix and is the default for users who have not picked one.
 * Colours come from the client config; the stylesheets live in vizuh-cms-site/, served from the mu-plugins URL.
 * The admin bar logo is the site icon, set in Settings > General; it is skipped until that is set.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Colour scheme: registered for the admin colour picker, and used as the default when a user has not picked one.
add_action(
	'admin_init',
	static function () {
		wp_admin_css_color(
			vizuh_cms( 'prefix' ),
			vizuh_cms( 'name' ),
			WPMU_PLUGIN_URL . '/vizuh-cms-site/colors.css',
			vizuh_cms( 'scheme_colors' )
		);
	}
);

// WordPress 7 stores "modern" for new users, older versions store "fresh"; both mean the default scheme was not picked.
add_filter(
	'get_user_option_admin_color',
	static function ( $color ) {
		return ( empty( $color ) || in_array( $color, array( 'fresh', 'modern' ), true ) ) ? vizuh_cms( 'prefix' ) : $color;
	}
);

// Admin bar: WordPress logo out, client site icon in. Links to the dashboard, not the front end (the CMS home is not the public site).
add_action(
	'admin_bar_menu',
	static function ( WP_Admin_Bar $bar ) {
		$bar->remove_node( 'wp-logo' );
		$bar->remove_node( 'graphiql-ide' );

		$icon = get_site_icon_url( 32 );
		if ( $icon ) {
			$name = vizuh_cms( 'name' );
			$bar->add_node(
				array(
					'id'    => vizuh_cms( 'prefix' ) . '-brand',
					'title' => '<img src="' . esc_url( $icon ) . '" alt="' . esc_attr( $name ) . '" width="20" height="20" style="width:20px;height:20px;vertical-align:middle;border-radius:3px;" />',
					'href'  => admin_url(),
					'meta'  => array( 'title' => esc_attr( $name . ' CMS' ) ),
				)
			);
		}
	},
	999
);

// Login page: the links go to the dashboard, not wordpress.org.
add_filter(
	'login_headerurl',
	static fn () => admin_url()
);

add_filter(
	'login_headertext',
	static fn () => vizuh_cms( 'name' )
);

// Login page styles (logo and buttons) are in vizuh-cms-site/login.css, loaded after the core login styles.
$vizuh_cms_login_css = dirname( __DIR__, 2 ) . '/vizuh-cms-site/login.css';
if ( is_file( $vizuh_cms_login_css ) ) {
	add_action(
		'login_enqueue_scripts',
		static function () use ( $vizuh_cms_login_css ) {
			wp_enqueue_style(
				'vizuh-cms-login',
				WPMU_PLUGIN_URL . '/vizuh-cms-site/login.css',
				array( 'login' ),
				(string) filemtime( $vizuh_cms_login_css )
			);
		}
	);
}
