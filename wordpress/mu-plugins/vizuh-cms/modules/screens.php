<?php
/**
 * Simpler admin screens for editors. Each part is off until the client config turns it on:
 *
 * - "dashboard" replaces the dashboard boxes with one box: write a post, drafts, recent posts, and "dashboard_help";
 * - "dashboard_top_posts" adds the articles with the most Google clicks to that box, from the PlugnRank plugin;
 * - "hidden_post_columns" hides columns in the posts list until a user chooses their own in Screen Options;
 * - "public_post_url" sends editors who open a published post on this WordPress to the article on the public site;
 * - "allowed_blocks" limits the blocks an editor can add to a post, to those the public site shows well;
 * - "allowed_embeds" limits the Embed block to video providers the public site shows.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Dashboard boxes that stay: warnings only administrators can act on.
const VIZUH_CMS_KEPT_DASHBOARD_BOXES = array( 'dashboard_site_health', 'dashboard_php_nag', 'dashboard_browser_nag' );

/** Address of a post on the public site. Empty when the setting is off, or when visitors cannot read the post there. */
function vizuh_cms_public_post_url( WP_Post $post ): string {
	if ( '' === vizuh_cms( 'public_post_url' ) || 'post' !== $post->post_type || 'publish' !== $post->post_status || '' !== $post->post_password ) {
		return '';
	}
	// The module that hides categories can be disabled; then nothing is hidden.
	$hidden = function_exists( 'vizuh_cms_hidden_category_ids' ) ? vizuh_cms_hidden_category_ids() : array();
	if ( $hidden && has_category( $hidden, $post ) ) {
		return '';
	}
	return str_replace( '%postname%', $post->post_name, vizuh_cms( 'public_post_url' ) );
}

// ---- Dashboard ----

if ( vizuh_cms( 'dashboard' ) ) {
	add_action(
		'wp_dashboard_setup',
		static function () {
			global $wp_meta_boxes;

			remove_action( 'welcome_panel', 'wp_welcome_panel' );
			foreach ( $wp_meta_boxes['dashboard'] ?? array() as $context => $priorities ) {
				foreach ( $priorities as $boxes ) {
					foreach ( array_diff( array_keys( $boxes ), VIZUH_CMS_KEPT_DASHBOARD_BOXES ) as $id ) {
						remove_meta_box( $id, 'dashboard', $context );
					}
				}
			}
			if ( current_user_can( 'edit_posts' ) ) {
				wp_add_dashboard_widget( vizuh_cms( 'prefix' ) . '-start', vizuh_cms( 'name' ), 'vizuh_cms_dashboard_box', null, null, 'normal', 'high' );
			}
		},
		999
	);

	// One column, without the empty "Drag boxes here" areas.
	add_action(
		'admin_head-index.php',
		static function () {
			echo '<style>#dashboard-widgets .postbox-container{width:100%}#dashboard-widgets .empty-container{display:none}</style>';
		}
	);
}

/** Prints the dashboard box. */
function vizuh_cms_dashboard_box(): void {
	?>
	<p>
		<a class="button button-primary" href="<?php echo esc_url( admin_url( 'post-new.php' ) ); ?>">Write a post</a>
		<a class="button" href="<?php echo esc_url( admin_url( 'edit.php?post_type=post&post_status=draft' ) ); ?>">All drafts</a>
		<a class="button" href="<?php echo esc_url( admin_url( 'edit.php' ) ); ?>">All posts</a>
	</p>
	<?php
	if ( vizuh_cms( 'dashboard_top_posts' ) && current_user_can( 'edit_others_posts' ) ) {
		vizuh_cms_dashboard_top_posts();
	}
	vizuh_cms_dashboard_posts( 'Drafts', 'draft', 'modified' );
	vizuh_cms_dashboard_posts( 'Recently published', 'publish', 'date' );

	if ( vizuh_cms( 'dashboard_help' ) ) {
		echo '<h3><strong>How to publish</strong></h3><ol>';
		foreach ( vizuh_cms( 'dashboard_help' ) as $line ) {
			echo '<li>' . esc_html( $line ) . '</li>';
		}
		echo '</ol>';
	}
}

/**
 * Prints the five latest posts of a status. People who cannot edit others' posts see only their own.
 *
 * Articles taken offline are drafts too, and would fill the list. They keep their slug and the date they were published,
 * which is before their last edit. A new draft has no slug or no date, or a date its writer planned.
 */
function vizuh_cms_dashboard_posts( string $title, string $status, string $order_by ): void {
	$query = array(
		'post_status' => $status,
		'orderby'     => $order_by,
		'numberposts' => 5,
	);
	if ( ! current_user_can( 'edit_others_posts' ) ) {
		$query['author'] = get_current_user_id();
	}
	$never_published = static function ( string $where ): string {
		global $wpdb;
		return $where . " AND ( {$wpdb->posts}.post_name = '' OR {$wpdb->posts}.post_date_gmt = '0000-00-00 00:00:00' OR {$wpdb->posts}.post_date_gmt >= {$wpdb->posts}.post_modified_gmt )";
	};
	if ( 'draft' === $status ) {
		$query['suppress_filters'] = false;
		add_filter( 'posts_where', $never_published );
	}
	$posts = get_posts( $query );
	remove_filter( 'posts_where', $never_published );

	echo '<h3><strong>' . esc_html( $title ) . '</strong></h3>';
	if ( ! $posts ) {
		echo '<p>None.</p>';
		return;
	}
	echo '<ul>';
	foreach ( $posts as $post ) {
		vizuh_cms_dashboard_row( $post, (string) get_the_date( 'j M Y', $post ) );
	}
	echo '</ul>';
}

/** Prints one post in a dashboard list: the title (opens the editor), a detail, and the public article. */
function vizuh_cms_dashboard_row( WP_Post $post, string $detail ): void {
	$name = '' === $post->post_title ? '(no title)' : $post->post_title;
	$edit = get_edit_post_link( $post );
	$view = vizuh_cms_public_post_url( $post );
	echo '<li>' . ( $edit ? '<a href="' . esc_url( $edit ) . '">' . esc_html( $name ) . '</a>' : esc_html( $name ) );
	echo ' <span class="description">' . esc_html( $detail ) . '</span>';
	echo $view ? ' <a href="' . esc_url( $view ) . '" aria-label="' . esc_attr( 'View ' . $name ) . '">View</a>' : '';
	echo '</li>';
}

/** Prints the five published posts with the most Google clicks in PlugnRank's current period (28 days). */
function vizuh_cms_dashboard_top_posts(): void {
	$search = vizuh_cms_search_numbers();
	echo '<h3><strong>Top articles on Google</strong></h3>';
	if ( ! $search ) {
		echo '<p>No Google Search numbers yet. They come from PlugnRank.</p>';
		return;
	}

	arsort( $search['numbers'] );
	$posts = $search['numbers'] ? get_posts(
		array(
			'post__in'    => array_keys( $search['numbers'] ),
			'orderby'     => 'post__in',
			'numberposts' => 5,
		)
	) : array();

	list( $from, $to ) = $search['period'];
	echo '<p class="description">Clicks from Google Search, ' . esc_html( gmdate( 'j M', $from ) . ' to ' . gmdate( 'j M Y', $to ) ) . '.</p>';
	if ( ! $posts ) {
		echo '<p>None.</p>';
		return;
	}
	echo '<ul>';
	foreach ( $posts as $post ) {
		list( $clicks, $impressions ) = $search['numbers'][ $post->ID ];
		vizuh_cms_dashboard_row( $post, sprintf( '%s %s, shown %s times', number_format_i18n( $clicks ), 1 === $clicks ? 'click' : 'clicks', number_format_i18n( $impressions ) ) );
	}
	echo '</ul>';
}

/**
 * Clicks and impressions of the posts with the most clicked addresses, from PlugnRank. Null without complete numbers.
 *
 * A post can have several addresses, for example after a move; PlugnRank adds them up per post.
 *
 * @return array{period: array<int, int|false>, numbers: array<int, array{int, int}>}|null
 */
function vizuh_cms_search_numbers(): ?array {
	if ( ! class_exists( \PlugnRank\SearchData::class ) ) {
		return null;
	}
	// PlugnRank updates on its own, so a change in these functions must not take the dashboard down.
	try {
		$windows = \PlugnRank\SearchData::windows();
		// PlugnRank can have the totals of the site without the numbers of its posts.
		if ( ! $windows || ! \PlugnRank\SearchData::isComplete( 'current' ) || ! \PlugnRank\SearchData::hasPostNumbers( 'current' ) ) {
			return null;
		}
		// Addresses, not posts: home and landing pages come first on many sites, so the limit is generous.
		$ids     = array_filter( array_column( \PlugnRank\SearchData::pages( 'clicks', 1000, 0 ), 'post_id' ) );
		$numbers = array();
		foreach ( \PlugnRank\SearchData::forPosts( $ids ) as $id => $periods ) {
			if ( ! empty( $periods['current']['clicks'] ) ) {
				$numbers[ $id ] = array( $periods['current']['clicks'], $periods['current']['impressions'] );
			}
		}
		return array(
			'period'  => array_map( 'strtotime', $windows['current'] ),
			'numbers' => $numbers,
		);
	} catch ( \Throwable $e ) {
		error_log( 'Vizuh CMS: no search numbers from PlugnRank: ' . $e->getMessage() ); // phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- the dashboard only says there are no numbers.
		return null;
	}
}

// ---- Posts list ----

// WordPress asks for the default only when the user has not saved their own choice.
add_filter(
	'default_hidden_columns',
	static function ( $hidden, $screen ) {
		return 'edit-post' === $screen->id ? array_values( array_unique( array_merge( (array) $hidden, vizuh_cms( 'hidden_post_columns' ) ) ) ) : $hidden;
	},
	20,
	2
);

// ---- "View" links ----
// Every "View" link in the admin opens the post on this WordPress. Editors are sent on to the public article from there,
// so permalinks stay as they are for WPGraphQL, REST readers, SEO plugins and the editor's preview. Visitors and tools
// are never redirected.

add_action(
	'template_redirect',
	static function () {
		if ( ! is_singular( 'post' ) || is_preview() || is_feed() || is_embed() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}
		$post = get_queried_object();
		$url  = $post instanceof WP_Post ? vizuh_cms_public_post_url( $post ) : '';
		if ( '' !== $url ) {
			nocache_headers();
			wp_redirect( $url ); // phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect -- another host, from the client config.
			exit;
		}
	}
);

// ---- Block editor ----
// Only adding is limited. A post that already uses another block opens, saves and shows as before.

add_filter(
	'allowed_block_types_all',
	static function ( $allowed, $context ) {
		$list = vizuh_cms( 'allowed_blocks' );
		if ( array() === $list || false === $allowed || 'post' !== ( $context->post->post_type ?? '' ) ) {
			return $allowed;
		}
		// Keep a stricter list from another plugin.
		return is_array( $allowed ) ? array_values( array_intersect( $list, $allowed ) ) : $list;
	},
	20,
	2
);

if ( vizuh_cms( 'allowed_embeds' ) ) {
	// The editor: only these providers in the inserter, and only their addresses become embeds when pasted.
	add_action(
		'enqueue_block_editor_assets',
		static function () {
			wp_enqueue_script( 'vizuh-cms-embeds', WPMU_PLUGIN_URL . '/vizuh-cms/assets/embeds.js', array( 'wp-hooks' ), VIZUH_CMS_VERSION, false );
			$data = array(
				'providers' => vizuh_cms( 'allowed_embeds' ),
				'hosts'     => vizuh_cms_embed_hosts(),
			);
			wp_add_inline_script( 'vizuh-cms-embeds', 'window.vizuhCmsEmbeds = ' . wp_json_encode( $data ) . ';', 'before' );
		}
	);

	// The server: the route is matched as WordPress does it. The generic Embed block asks this route for any address. Same answer as for an unknown provider, so the
	// editor offers to turn the address into a link.
	add_filter(
		'rest_request_before_callbacks',
		static function ( $response, $handler, $request ) {
			if ( 1 !== preg_match( '@^/oembed/1.0/proxy$@i', $request->get_route() ) || vizuh_cms_can_embed( (string) $request['url'] ) ) {
				return $response;
			}
			return new WP_Error( 'oembed_invalid_url', get_status_header_desc( 404 ), array( 'status' => 404 ) );
		},
		10,
		3
	);

	// The published post: WordPress also embeds an address that is alone in a paragraph, and plays audio and video files.
	// The public site would drop those, so readers get a link instead.
	$vizuh_cms_link = static fn ( $html, $url ) => vizuh_cms_can_embed( (string) $url ) ? $html : '<a href="' . esc_url( $url ) . '">' . esc_html( $url ) . '</a>';
	add_filter( 'embed_oembed_html', $vizuh_cms_link, 20, 2 );
	add_filter( 'embed_handler_html', $vizuh_cms_link, 20, 2 );
}

/** Whether an address belongs to an allowed embed provider. */
function vizuh_cms_can_embed( string $url ): bool {
	return in_array( vizuh_cms_host( $url ), vizuh_cms_embed_hosts(), true );
}

/**
 * Hosts of the allowed embed providers.
 *
 * @return string[]
 */
function vizuh_cms_embed_hosts(): array {
	return array_merge( ...array_values( array_intersect_key( VIZUH_CMS_EMBED_HOSTS, array_flip( vizuh_cms( 'allowed_embeds' ) ) ) ) );
}
