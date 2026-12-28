<?php
/**
 * Frontend revalidation: tells the Next.js site to drop cached CMS data when posts, FAQs or their terms change.
 *
 * Config, read from a constant or the environment: {PREFIX}_REVALIDATE_URL (one or more URLs, comma-separated)
 * and {PREFIX}_REVALIDATE_SECRET, where PREFIX is the client prefix in upper case.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

/** Config name for this client, e.g. "ACME_REVALIDATE_URL". */
function vizuh_cms_reval_key( string $suffix ): string {
	return strtoupper( vizuh_cms( 'prefix' ) ) . '_REVALIDATE_' . $suffix;
}

function vizuh_cms_reval_config( string $key ): string {
	if ( defined( $key ) ) {
		return (string) constant( $key );
	}
	$env = getenv( $key );
	return false === $env ? '' : (string) $env;
}

/** Queues a post slug ('' = every post); requests are sent once, at shutdown, after all meta is saved. */
function vizuh_cms_reval_queue( $slug ) {
	vizuh_cms_reval_schedule();
	// Trashed posts get a "__trashed" suffix; revalidate the public slug.
	$slug                                = preg_replace( '/__trashed(-\d+)?$/', '', (string) $slug );
	$GLOBALS['vizuh_cms_reval'][ $slug ] = true;
}

/** Queues one FAQs revalidation (the site reads every FAQ in one query). */
function vizuh_cms_reval_queue_faqs() {
	vizuh_cms_reval_schedule();
	$GLOBALS['vizuh_cms_reval_faqs'] = true;
}

/** Queues the revalidation for a post (its slug) or a FAQ (the FAQ list). */
function vizuh_cms_reval_queue_post( $post ) {
	if ( 'post' === $post->post_type ) {
		vizuh_cms_reval_queue( $post->post_name );
	} elseif ( 'faq' === $post->post_type ) {
		vizuh_cms_reval_queue_faqs();
	}
}

function vizuh_cms_reval_schedule() {
	if ( ! isset( $GLOBALS['vizuh_cms_reval'] ) ) {
		$GLOBALS['vizuh_cms_reval']      = array();
		$GLOBALS['vizuh_cms_reval_faqs'] = false;
		add_action( 'shutdown', 'vizuh_cms_reval_flush' );
	}
}

function vizuh_cms_reval_flush() {
	$urls   = array_filter( array_map( 'trim', explode( ',', vizuh_cms_reval_config( vizuh_cms_reval_key( 'URL' ) ) ) ) );
	$secret = vizuh_cms_reval_config( vizuh_cms_reval_key( 'SECRET' ) );
	if ( ! $urls || '' === $secret ) {
		return;
	}
	$bodies = array();
	// PHP turns numeric-string keys (a slug such as "2026") into integers; cast back so the body carries the slug as a string.
	$slugs = array_map( 'strval', array_keys( $GLOBALS['vizuh_cms_reval'] ) );
	if ( $slugs ) {
		// One "revalidate all" call when a term changed or many posts changed at once (bulk edit).
		$bodies = ( in_array( '', $slugs, true ) || count( $slugs ) > 10 )
			? array( new stdClass() )
			: array_map( fn( $s ) => array( 'slug' => $s ), $slugs );
	}
	if ( $GLOBALS['vizuh_cms_reval_faqs'] ) {
		$bodies[] = array( 'type' => 'faq' );
	}
	foreach ( $urls as $url ) {
		foreach ( $bodies as $body ) {
			$res = wp_remote_post(
				$url,
				array(
					'timeout' => 5,
					'headers' => array(
						'Content-Type'        => 'application/json',
						'x-revalidate-secret' => $secret,
					),
					'body'    => wp_json_encode( $body ),
				)
			);
			if ( is_wp_error( $res ) || 200 !== wp_remote_retrieve_response_code( $res ) ) {
				// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- the only trace of a failed webhook.
				error_log( vizuh_cms( 'prefix' ) . '-revalidate failed (' . $url . '): ' . ( is_wp_error( $res ) ? $res->get_error_message() : wp_remote_retrieve_response_code( $res ) . ' ' . wp_remote_retrieve_body( $res ) ) );
			}
		}
	}
}

// Publish, update while published, unpublish, trash, restore.
add_action(
	'transition_post_status',
	function ( $new_status, $old_status, $post ) {
		if ( wp_is_post_revision( $post ) || ( 'publish' !== $new_status && 'publish' !== $old_status ) ) {
			return;
		}
		vizuh_cms_reval_queue_post( $post );
	},
	10,
	3
);

// Slug changes: the old URL must be dropped too.
add_action(
	'post_updated',
	function ( $post_id, $after, $before ) {
		if ( 'post' === $after->post_type && 'publish' === $before->post_status && $before->post_name !== $after->post_name ) {
			vizuh_cms_reval_queue( $before->post_name );
		}
	},
	10,
	3
);

// Meta saved in a separate request (Yoast, featured image, Quick Edit order) on a published post or FAQ.
add_action(
	'save_post',
	function ( $post_id, $post ) {
		if ( 'publish' !== $post->post_status || wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		vizuh_cms_reval_queue_post( $post );
	},
	10,
	2
);

// Permanent delete.
add_action(
	'deleted_post',
	function ( $post_id, $post ) {
		if ( ! $post ) {
			return;
		}
		vizuh_cms_reval_queue_post( $post );
	},
	10,
	2
);

// Term create, rename, delete: post categories/tags change every post list; FAQzin categories change the FAQ groups.
foreach ( array( 'created_term', 'edited_term', 'delete_term' ) as $vizuh_cms_hook ) {
	add_action(
		$vizuh_cms_hook,
		function ( $term_id, $tt_id, $taxonomy ) {
			if ( in_array( $taxonomy, array( 'category', 'post_tag' ), true ) ) {
				vizuh_cms_reval_queue( '' );
			} elseif ( 'faq_category' === $taxonomy ) {
				vizuh_cms_reval_queue_faqs();
			}
		},
		10,
		3
	);
}

// A FAQzin category's Order is term meta, saved after edited_term (edited_faq_category).
foreach ( array( 'added_term_meta', 'updated_term_meta', 'deleted_term_meta' ) as $vizuh_cms_hook ) {
	add_action(
		$vizuh_cms_hook,
		function ( $meta_id, $term_id ) {
			$term = get_term( $term_id );
			if ( $term && ! is_wp_error( $term ) && 'faq_category' === $term->taxonomy ) {
				vizuh_cms_reval_queue_faqs();
			}
		},
		10,
		2
	);
}
