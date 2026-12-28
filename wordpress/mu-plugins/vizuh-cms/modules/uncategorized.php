<?php
/**
 * Hides posts in the client's hidden categories from the main queries, WPGraphQL listings and the public REST posts route.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

/** Slugs of the hidden categories: the client config, adjustable with the "<prefix>_hidden_category_slugs" filter. */
function vizuh_cms_hidden_category_slugs(): array {
	// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- documented name on existing sites.
	return (array) apply_filters( vizuh_cms( 'prefix' ) . '_hidden_category_slugs', vizuh_cms( 'hidden_categories' ) );
}

/**
 * Term ids of the hidden categories. Empty when none are configured, when none exist, or on error.
 *
 * An empty slug list is returned early: get_terms() with no slugs would return every category.
 *
 * @return int[]
 */
function vizuh_cms_hidden_category_ids(): array {
	$slugs = vizuh_cms_hidden_category_slugs();
	if ( array() === $slugs ) {
		return array();
	}

	$ids = get_terms(
		array(
			'taxonomy'   => 'category',
			'slug'       => $slugs,
			'fields'     => 'ids',
			'hide_empty' => false,
		)
	);
	return is_array( $ids ) ? $ids : array();
}

// 1. Main queries (frontend, archives, home, RSS). Not applied in the admin.
add_action(
	'pre_get_posts',
	static function ( $query ) {
		if ( ! is_admin() && $query->is_main_query() ) {
			$hidden = vizuh_cms_hidden_category_ids();
			if ( $hidden ) {
				$query->set( 'category__not_in', array_merge( (array) $query->get( 'category__not_in' ), $hidden ) );
			}
		}
	}
);

// 2. WPGraphQL post listings (the Next.js site).
add_filter(
	'graphql_post_object_connection_query_args',
	static function ( $query_args ) {
		$hidden = vizuh_cms_hidden_category_ids();
		if ( $hidden ) {
			if ( ! isset( $query_args['tax_query'] ) ) {
				$query_args['tax_query'] = array();
			}
			$query_args['tax_query'][] = array(
				'taxonomy' => 'category',
				'field'    => 'term_id',
				'terms'    => $hidden,
				'operator' => 'NOT IN',
			);
		}
		return $query_args;
	}
);

// 3. Public REST posts route: anonymous and subscriber requests only.
add_filter(
	'rest_post_query',
	static function ( $args ) {
		if ( ! current_user_can( 'edit_posts' ) ) {
			$hidden = vizuh_cms_hidden_category_ids();
			if ( $hidden ) {
				$args['category__not_in'] = array_merge( $args['category__not_in'] ?? array(), $hidden );
			}
		}
		return $args;
	}
);
