<?php
/**
 * Simpler admin screens for editors. Each part is off until the client config turns it on:
 *
 * - "dashboard" replaces the dashboard boxes with one box: write a post, drafts, recent posts, and "dashboard_help";
 * - "hidden_post_columns" hides columns in the posts list until a user chooses their own in Screen Options;
 * - "public_post_url" points "View" links at the article on the public site instead of the copy on this WordPress.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

// Dashboard boxes that stay: warnings only administrators can act on.
const VIZUH_CMS_KEPT_DASHBOARD_BOXES = array( 'dashboard_site_health', 'dashboard_php_nag', 'dashboard_browser_nag' );

/** Address of a post on the public site. Empty when the setting is off, or when visitors cannot read the post there. */
function vizuh_cms_public_post_url( WP_Post $post ): string {
	if ( '' === vizuh_cms( 'public_post_url' ) || 'post' !== $post->post_type || 'publish' !== $post->post_status ) {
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

/** Prints the five latest posts of a status. People who cannot edit others' posts see only their own. */
function vizuh_cms_dashboard_posts( string $title, string $status, string $order_by ): void {
	$query = array(
		'post_status' => $status,
		'orderby'     => $order_by,
		'numberposts' => 5,
	);
	if ( ! current_user_can( 'edit_others_posts' ) ) {
		$query['author'] = get_current_user_id();
	}
	$posts = get_posts( $query );

	echo '<h3><strong>' . esc_html( $title ) . '</strong></h3>';
	if ( ! $posts ) {
		echo '<p>None.</p>';
		return;
	}
	echo '<ul>';
	foreach ( $posts as $post ) {
		$name = '' === $post->post_title ? '(no title)' : $post->post_title;
		$edit = get_edit_post_link( $post );
		$view = vizuh_cms_public_post_url( $post );
		echo '<li>' . ( $edit ? '<a href="' . esc_url( $edit ) . '">' . esc_html( $name ) . '</a>' : esc_html( $name ) );
		echo ' <span class="description">' . esc_html( (string) get_the_date( 'j M Y', $post ) ) . '</span>';
		echo $view ? ' <a href="' . esc_url( $view ) . '" aria-label="' . esc_attr( 'View ' . $name ) . '">View</a>' : '';
		echo '</li>';
	}
	echo '</ul>';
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
// get_permalink() is left alone: WPGraphQL, REST readers and SEO plugins use it, and the public site may depend on it.

add_filter(
	'post_row_actions',
	static function ( $actions, $post ) {
		$url = isset( $actions['view'] ) ? vizuh_cms_public_post_url( $post ) : '';
		if ( '' !== $url ) {
			$actions['view'] = '<a href="' . esc_url( $url ) . '" rel="bookmark" aria-label="' . esc_attr( 'View “' . $post->post_title . '”' ) . '">View</a>';
		}
		return $actions;
	},
	10,
	2
);

// Toolbar on the edit screen.
add_action(
	'admin_bar_menu',
	static function ( WP_Admin_Bar $bar ) {
		$post = is_admin() ? get_post() : null;
		$url  = $post && $bar->get_node( 'view' ) ? vizuh_cms_public_post_url( $post ) : '';
		if ( '' !== $url ) {
			$bar->add_node(
				array(
					'id'   => 'view',
					'href' => $url,
				)
			);
		}
	},
	999
);

// Block editor: it reads its links from the REST API. Only requests from the admin are changed, which carry a nonce or
// are preloaded by the edit screen; tools that sign in with an application password still get the WordPress address.
add_filter(
	'rest_prepare_post',
	static function ( $response, $post, $request ) {
		if ( 'edit' !== $request['context'] || ! ( is_admin() || $request->get_header( 'X-WP-Nonce' ) ) ) {
			return $response;
		}
		$url  = vizuh_cms_public_post_url( $post );
		$data = $response->get_data();
		if ( '' !== $url && isset( $data['link'] ) ) {
			$data['link'] = $url;
			if ( isset( $data['permalink_template'] ) ) {
				$data['permalink_template'] = vizuh_cms( 'public_post_url' );
			}
			$response->set_data( $data );
		}
		return $response;
	},
	10,
	3
);
