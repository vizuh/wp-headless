<?php
/**
 * Plugin auto-updates for minor and patch releases only: a new version with the same major number is applied
 * automatically. Major versions stay manual.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

add_filter(
	'auto_update_plugin',
	static function ( $update, $item ) {
		if ( empty( $item->plugin ) || empty( $item->new_version ) ) {
			return $update;
		}

		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$installed = get_plugins()[ $item->plugin ]['Version'] ?? '';
		if ( '' === $installed ) {
			return $update;
		}

		$installed_major = (int) explode( '.', $installed )[0];
		$offered_major   = (int) explode( '.', $item->new_version )[0];

		return $installed_major === $offered_major ? true : $update;
	},
	10,
	2
);
