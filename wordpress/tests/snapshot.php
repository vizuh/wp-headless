<?php
/**
 * Prints what a mu-plugins folder does, as JSON, so two folders can be compared.
 *
 * Run by run.sh: wp eval-file snapshot.php <scenario> <prefix>. One scenario per process, because webhooks are sent at
 * the end of a request.
 *
 * @package VizuhCms
 */

// phpcs:disable WordPress.Security.NonceVerification, WordPress.NamingConventions.PrefixAllGlobals

list( $scenario, $p ) = $args;

$sent = array();
add_filter(
	'pre_http_request',
	static function ( $pre, $request, $url ) use ( &$sent ) {
		if ( str_contains( $url, 'revalidate.test' ) ) {
			$sent[] = array( $url, $request['headers']['x-revalidate-secret'] ?? '', $request['body'] );
		}
		return array(
			'headers'  => array(),
			'body'     => '',
			'response' => array(
				'code'    => 200,
				'message' => 'OK',
			),
			'cookies'  => array(),
		);
	},
	10,
	3
);

// WordPress renames all-digit slugs under /%postname%/. Sites with other permalinks can have them, so keep "2026".
add_filter( 'pre_wp_unique_post_slug', static fn ( $override, $slug ) => '2026' === $slug ? $slug : $override, 10, 2 );

$new_post = static fn ( string $slug, array $extra = array() ): int => wp_insert_post(
	$extra + array(
		'post_title'   => 'Title ' . $slug,
		'post_name'    => $slug,
		'post_content' => 'Body',
		'post_status'  => 'publish',
		'post_author'  => 1,
	)
);

// Seeds content before the webhook queue exists for this process: "seed" runs in its own process.
$by_slug = static function ( string $slug, string $type = 'post' ): WP_Post {
	return get_page_by_path( $slug, OBJECT, $type );
};

$flush = static function () use ( &$sent ) {
	do_action( 'shutdown' );
	return $sent;
};

switch ( $scenario ) {
	case 'seed':
		foreach ( array( 'alpha', 'beta', 'gamma', '2026' ) as $slug ) {
			$new_post( $slug, array( 'post_category' => array( wp_create_category( 'News' ) ) ) );
		}
		for ( $i = 1; $i <= 11; $i++ ) {
			$new_post( 'bulk-' . $i, array( 'post_category' => array( wp_create_category( 'News' ) ) ) );
		}
		$new_post( 'hidden-post', array( 'post_category' => array( (int) get_option( 'default_category' ) ) ) );
		$new_post( 'a-page', array( 'post_type' => 'page' ) );
		return;

	case 'hook-one-post':
		wp_update_post(
			array(
				'ID'         => $by_slug( 'alpha' )->ID,
				'post_title' => 'Changed',
			)
		);
		$out = $flush();
		break;

	case 'hook-numeric-slug':
		wp_update_post(
			array(
				'ID'         => $by_slug( '2026' )->ID,
				'post_title' => 'Changed',
			)
		);
		$out = $flush();
		break;

	case 'hook-rename':
		wp_update_post(
			array(
				'ID'        => $by_slug( 'beta' )->ID,
				'post_name' => 'beta-new',
			)
		);
		$out = $flush();
		break;

	case 'hook-trash':
		wp_trash_post( $by_slug( 'gamma' )->ID );
		$out = $flush();
		break;

	case 'hook-bulk':
		for ( $i = 1; $i <= 11; $i++ ) {
			wp_update_post( array( 'ID' => $by_slug( 'bulk-' . $i )->ID ) );
		}
		$out = $flush();
		break;

	case 'hook-term':
		wp_insert_term( 'Another topic', 'category' );
		$out = $flush();
		break;

	case 'hook-faq':
		register_post_type( 'faq', array( 'public' => true ) );
		register_taxonomy( 'faq_category', 'faq' );
		$new_post( 'a-question', array( 'post_type' => 'faq' ) );
		$term = wp_insert_term( 'Group', 'faq_category' );
		update_term_meta( $term['term_id'], 'order', 2 );
		$out = $flush();
		break;

	case 'hook-draft':
		$new_post( 'a-draft', array( 'post_status' => 'draft' ) );
		$out = $flush();
		break;

	case 'editor-save':
		wp_set_current_user( 1 );
		$post = $by_slug( 'alpha' );
		$now  = time();
		// Field and nonce names are those the edit screen prints.
		$_POST = array(
			$p . '_editor_nonce'   => wp_create_nonce( $p . '_editor_updated' ),
			$p . '_editor_updated' => '1',
			$p . '_editor_stamp'   => '1',
			$p . '_sources_nonce'  => wp_create_nonce( $p . '_sources' ),
			$p . '_sources'        => wp_slash( "It's \"official\" | Gov | https://example.gov/page | 2026-10-29\nbad line\nNo date | Reg | http://example.org\nScript | X | javascript:alert(1)" ),
			$p . '_user_nonce'     => wp_create_nonce( $p . '_user_fields' ),
			$p . '_job_title'      => 'Editor <b>in chief</b>',
			$p . '_knows_about'    => 'Housing, , Law',
			$p . '_same_as'        => "https://example.com/me\nnot a url\nhttps://example.org/me",
			$p . '_photo_url'      => 'http://insecure.example/photo.jpg',
		);
		wp_update_post( array( 'ID' => $post->ID ) );
		do_action( 'personal_options_update', 1 );
		$_POST = array();

		$meta = array();
		foreach ( get_post_meta( $post->ID ) as $key => $value ) {
			if ( str_contains( $key, $p ) ) {
				$meta[ $key ] = str_ends_with( $key, 'editor_updated' ) ? ( abs( strtotime( $value[0] ) - $now ) < 60 ? 'now' : $value[0] ) : $value;
			}
		}
		$user = array_filter( get_user_meta( 1 ), static fn ( $key ) => str_starts_with( $key, $p . '_' ), ARRAY_FILTER_USE_KEY );
		ksort( $meta );
		ksort( $user );
		$gql = graphql( array( 'query' => '{ post(id: "alpha", idType: SLUG) { editorUpdatedByName editorUpdatedBySlug sources { title publisher url accessed } author { node { jobTitle photoUrl sameAs knowsAbout } } } }' ) );
		$out = array( $meta, $user, $gql['data'] ?? null, $gql['errors'] ?? null );
		break;

	case 'editor-save-bad-nonce':
		wp_set_current_user( 1 );
		$_POST = array(
			$p . '_editor_nonce'   => 'wrong',
			$p . '_editor_updated' => '1',
			$p . '_editor_stamp'   => '1',
			$p . '_sources_nonce'  => 'wrong',
			$p . '_sources'        => 'A | B | https://example.com',
		);
		wp_update_post( array( 'ID' => $by_slug( 'bulk-1' )->ID ) );
		$out = array_values( array_filter( array_keys( get_post_meta( $by_slug( 'bulk-1' )->ID ) ), static fn ( $key ) => str_contains( $key, '_editor_' ) || str_contains( $key, '_sources' ) ) );
		break;

	case 'schema':
		wp_set_current_user( 1 ); // WPGraphQL refuses introspection to anonymous visitors.
		$gql   = graphql( array( 'query' => '{ __schema { types { name description fields { name description type { name kind ofType { name kind ofType { name } } } } } } }' ) );
		$types = array();
		foreach ( $gql['data']['__schema']['types'] as $type ) {
			$fields = $type['fields'] ?? array();
			usort( $fields, static fn ( $a, $b ) => strcmp( $a['name'], $b['name'] ) );
			$types[ $type['name'] ] = array( $type['description'], $fields );
		}
		ksort( $types );
		$out = $types;
		break;

	case 'reads':
		$slugs = static fn ( array $items ): array => array_map( static fn ( $item ) => $item['slug'], $items );
		$rest  = static function ( string $path, array $params = array() ): WP_REST_Response {
			$request = new WP_REST_Request( 'GET', $path );
			$request->set_query_params( $params );
			return rest_do_request( $request );
		};
		$gql   = graphql( array( 'query' => '{ posts(first: 100) { nodes { slug } } }' ) );
		$list  = $slugs( $rest( '/wp/v2/posts', array( 'per_page' => 100 ) )->get_data() );
		$gqll  = $slugs( $gql['data']['posts']['nodes'] );
		$anon  = get_post_types_by_support( 'comments' );
		sort( $list );
		sort( $gqll );
		$out = array(
			'rest_posts'    => $list,
			'graphql_posts' => $gqll,
			'rest_post'     => $rest( '/wp/v2/posts', array( 'slug' => 'alpha' ) )->get_data(),
			'rest_page'     => $rest( '/wp/v2/pages', array( 'slug' => 'a-page' ) )->get_data(),
			'comment_types' => $anon,
			'blog_public'   => get_option( 'blog_public' ),
			'comments_open' => comments_open( $by_slug( 'alpha' )->ID ),
			'app_passwords' => array(
				wp_is_application_passwords_available_for_user( 1 ),
				wp_is_application_passwords_available_for_user( get_user_by( 'login', 'publisher' ) ),
			),
			'yoast_sitemap' => apply_filters( 'option_wpseo', array( 'enable_xml_sitemap' => true ) ),
			'core_sitemap'  => apply_filters( 'wp_sitemaps_enabled', true ),
			'template_mode' => apply_filters( 'block_editor_settings_all', array( 'supportsTemplateMode' => true ), null ),
			'post_by_email' => apply_filters( 'enable_post_by_email_configuration', true ),
			'admin_color'   => array( apply_filters( 'get_user_option_admin_color', 'fresh' ), apply_filters( 'get_user_option_admin_color', 'midnight' ) ),
			'mail_from'     => array( apply_filters( 'wp_mail_from', 'x@example.com' ), apply_filters( 'wp_mail_from_name', 'WordPress' ) ),
			'login_text'    => apply_filters( 'login_headertext', '' ),
			'login_url'     => apply_filters( 'login_headerurl', '' ),
		);
		require_once ABSPATH . 'wp-admin/includes/plugin.php';
		$installed            = get_plugins()['wp-graphql/wp-graphql.php']['Version'];
		$major                = (int) $installed;
		$out['autoupdate']    = array_map(
			static fn ( $version ) => apply_filters(
				'auto_update_plugin',
				null,
				(object) array(
					'plugin'      => 'wp-graphql/wp-graphql.php',
					'new_version' => $version,
				)
			),
			array( $major . '.999.0', ( $major + 1 ) . '.0.0' )
		);
		require_once ABSPATH . WPINC . '/PHPMailer/PHPMailer.php';
		$mailer = new \PHPMailer\PHPMailer\PHPMailer();
		do_action_ref_array( 'phpmailer_init', array( &$mailer ) );
		$out['smtp'] = array( $mailer->Host, $mailer->Port, $mailer->Username, $mailer->Password, $mailer->SMTPSecure, $mailer->Mailer ); // phpcs:ignore WordPress.NamingConventions.ValidVariableName
		break;

	case 'screens':
		require_once ABSPATH . 'wp-admin/includes/admin.php';
		require_once ABSPATH . 'wp-admin/includes/dashboard.php';
		wp_set_current_user( 1 );
		$link = static function ( string $slug, array $headers, string $context = 'edit' ) use ( $by_slug ): array {
			$request = new WP_REST_Request( 'GET', '/wp/v2/posts/' . $by_slug( $slug )->ID );
			$request->set_param( 'context', $context );
			$request->set_headers( $headers );
			$data = rest_do_request( $request )->get_data();
			return array( $data['link'], $data['permalink_template'] ?? null );
		};
		$row  = static fn ( WP_Post $post ): string => apply_filters( 'post_row_actions', array( 'view' => 'default' ), $post )['view'];
		$cols = static function (): array {
			set_current_screen( 'edit-post' );
			return get_hidden_columns( get_current_screen() );
		};
		$gql  = graphql( array( 'query' => '{ post(id: "alpha", idType: SLUG) { link uri } }' ) );

		$new_post(
			'other-draft',
			array(
				'post_status' => 'draft',
				'post_title'  => '<b>Other</b> draft',
			)
		);
		$boxes = static function (): array {
			global $wp_meta_boxes;
			$wp_meta_boxes = array(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride -- one list per user.
			set_current_screen( 'dashboard' );
			wp_dashboard_setup();
			$ids = array();
			foreach ( $wp_meta_boxes['dashboard'] ?? array() as $priorities ) {
				foreach ( $priorities as $list ) {
					$ids = array_merge( $ids, array_keys( array_filter( $list ) ) );
				}
			}
			sort( $ids );
			return $ids;
		};
		$box   = static function (): string {
			ob_start();
			if ( function_exists( 'vizuh_cms_dashboard_box' ) ) {
				vizuh_cms_dashboard_box();
			}
			return ob_get_clean();
		};

		$out = array(
			'editor_link'      => $link( 'alpha', array( 'X-WP-Nonce' => 'x' ) ),
			'view_context'     => $link( 'alpha', array( 'X-WP-Nonce' => 'x' ), 'view' ),
			'tool_link'        => $link( 'alpha', array() ),
			'hidden_link'      => $link( 'hidden-post', array( 'X-WP-Nonce' => 'x' ) ),
			'graphql'          => $gql['data']['post'] ?? null,
			'permalink'        => get_permalink( $by_slug( 'alpha' ) ),
			'row'              => $row( $by_slug( 'alpha' ) ),
			'row_hidden'       => $row( $by_slug( 'hidden-post' ) ),
			'row_page'         => $row( $by_slug( 'a-page', 'page' ) ),
			'columns'          => $cols(),
			'boxes'            => $boxes(),
			'welcome'          => has_action( 'welcome_panel' ),
			'box'              => $box(),
		);
		update_user_meta( 1, 'manageedit-postcolumnshidden', array( 'tags' ) );
		$out['columns_saved'] = $cols();

		// An author sees only their own posts; a subscriber gets no box.
		$author = wp_insert_user(
			array(
				'user_login' => 'writer',
				'user_pass'  => 'x',
				'role'       => 'author',
			)
		);
		wp_set_current_user( $author );
		$out['box_author'] = $box();
		get_user_by( 'id', $author )->set_role( 'subscriber' );
		wp_set_current_user( 0 );
		wp_set_current_user( $author );
		$out['boxes_subscriber'] = $boxes();
		break;

	default:
		WP_CLI::error( 'Unknown scenario ' . $scenario );
}

// phpcs:ignore WordPress.Security.EscapeOutput -- JSON on a terminal.
echo wp_json_encode( $out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ), "\n";
