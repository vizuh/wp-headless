<?php
/**
 * Removes the PlugnRank "Check your site" admin notice, which does not apply to a headless CMS.
 *
 * Only that notice callback is removed; the PlugnRank settings page still works. Yoast and WPGraphQL notices are
 * cleared in the database (options), not here, so they stay cleared after plugin updates.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// PlugnRank registers [AdminPage, 'renderNotice'] on admin_notices when its plugin loads, which happens before admin_init.
add_action(
	'admin_init',
	static function () {
		global $wp_filter;

		if ( empty( $wp_filter['admin_notices'] ) ) {
			return;
		}

		foreach ( $wp_filter['admin_notices']->callbacks as $priority => $callbacks ) {
			foreach ( $callbacks as $callback ) {
				$fn = $callback['function'];
				if (
					is_array( $fn )
					&& is_object( $fn[0] )
					&& $fn[0] instanceof \PlugnRank\AdminPage
					&& 'renderNotice' === $fn[1]
				) {
					remove_action( 'admin_notices', $fn, $priority );
				}
			}
		}
	},
	0
);
