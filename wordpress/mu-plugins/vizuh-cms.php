<?php
/**
 * Plugin Name: Vizuh CMS core
 * Description: Shared must-use plugin for headless WordPress sites whose public pages are rendered by Next.js. Client settings live in vizuh-cms-site/.
 * Version: 2.4.1
 * Requires PHP: 8.1
 * License: GPL-2.0-or-later
 *
 * Headless only: it forces "noindex" on the WordPress host. It refuses to start on a public site or on another
 * client's installation, when the client config is missing or invalid, and when old copies of its files are still installed.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

const VIZUH_CMS_VERSION = '2.4.1';

// Load order. Every module is on unless the client config lists it in "disabled_modules".
const VIZUH_CMS_MODULES = array(
	'guard',
	'trim',
	'uncategorized',
	'autoupdate',
	'notices',
	'smtp',
	'brand',
	'editorial',
	'revalidate',
	'screens',
);

require_once __DIR__ . '/vizuh-cms/config.php';

/** Loads the client config, then the modules, then the client's own PHP. Loads nothing when the config has errors. */
function vizuh_cms_boot(): void {
	$site_dir = __DIR__ . '/vizuh-cms-site';
	$site     = vizuh_cms_read_config( $site_dir . '/config.php' );
	$errors   = is_array( $site )
		? array_merge( vizuh_cms_config_errors( $site, array( (string) get_option( 'siteurl' ), (string) get_option( 'home' ) ) ), vizuh_cms_legacy_errors( $site, __DIR__ ) )
		: array( $site );

	if ( $errors ) {
		vizuh_cms_report( $errors );
		return;
	}

	$GLOBALS['vizuh_cms_site'] = array_merge( VIZUH_CMS_DEFAULTS, $site );

	foreach ( array_diff( VIZUH_CMS_MODULES, vizuh_cms( 'disabled_modules' ) ) as $module ) {
		require_once __DIR__ . '/vizuh-cms/modules/' . $module . '.php';
	}
	foreach ( (array) glob( $site_dir . '/extras/*.php' ) as $file ) {
		require_once $file;
	}
}

vizuh_cms_boot();
