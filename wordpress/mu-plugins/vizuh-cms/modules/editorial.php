<?php
/**
 * Editorial flag: "Updated by an editor" tick, editor credit, Sources box and public author details.
 *
 * Every stored key (post meta, user meta, form fields, nonces, column, meta box ids) carries the client prefix,
 * so existing data keeps its keys. Nothing here is hard-coded to one client.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

/** Post meta key, e.g. "_acme_editor_updated". Underscore-led so it stays out of the custom fields box. */
function vizuh_cms_post_meta_key( string $name ): string {
	return '_' . vizuh_cms( 'prefix' ) . '_' . $name;
}

/** Prefixed name for form fields, nonces, user meta and the list column, e.g. "acme_editor_updated". */
function vizuh_cms_key( string $name ): string {
	return vizuh_cms( 'prefix' ) . '_' . $name;
}

/** The GraphQL type of one source row, e.g. "AcmeSource". */
function vizuh_cms_source_type(): string {
	return vizuh_cms( 'graphql_prefix' ) . 'Source';
}

add_action(
	'add_meta_boxes_post',
	function () {
		add_meta_box( vizuh_cms( 'prefix' ) . '-editor-updated', 'Updated by an editor', 'vizuh_cms_editor_box', 'post', 'side', 'high' );
	}
);

function vizuh_cms_editor_box( $post ) {
	$at = get_post_meta( $post->ID, vizuh_cms_post_meta_key( 'editor_updated' ), true );
	wp_nonce_field( vizuh_cms_key( 'editor_updated' ), vizuh_cms_key( 'editor_nonce' ) );
	?>
	<label>
		<input type="checkbox" name="<?php echo esc_attr( vizuh_cms_key( 'editor_updated' ) ); ?>" value="1" <?php checked( '' !== $at ); ?>>
		Reviewed and updated by an editor
	</label>
	<p class="description">
		Tick to show this post on the blog home, dated now. Every save with the tick on refreshes the date;
		untick to take it off the home page (it stays in Latest stories, its topic page and search).
	</p>
	<?php if ( $at ) : ?>
		<p class="description">Last editor update: <?php echo esc_html( get_date_from_gmt( gmdate( 'Y-m-d H:i:s', strtotime( $at ) ), 'j F Y, H:i' ) ); ?></p>
	<?php endif; ?>
	<?php
}

add_action(
	'save_post_post',
	function ( $post_id ) {
		// Only a save from the edit screen carries the nonce; wp-cli, REST and imports never do.
		$nonce = vizuh_cms_key( 'editor_nonce' );
		if ( ! isset( $_POST[ $nonce ] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ $nonce ] ) ), vizuh_cms_key( 'editor_updated' ) ) ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( empty( $_POST[ vizuh_cms_key( 'editor_updated' ) ] ) ) {
			delete_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated' ) );
			delete_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated_by' ) );
		} else {
			update_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated' ), gmdate( 'c' ) );
			update_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated_by' ), get_current_user_id() );
		}
	}
);

add_filter(
	'manage_post_posts_columns',
	function ( $columns ) {
		$columns[ vizuh_cms_key( 'editor' ) ] = 'Editor update';
		return $columns;
	}
);

add_action(
	'manage_post_posts_custom_column',
	function ( $column, $post_id ) {
		if ( vizuh_cms_key( 'editor' ) !== $column ) {
			return;
		}
		$at = get_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated' ), true );
		echo $at ? esc_html( get_date_from_gmt( gmdate( 'Y-m-d H:i:s', strtotime( $at ) ), 'j M Y' ) ) : '—';
	},
	10,
	2
);

add_action(
	'graphql_register_types',
	function () {
		register_graphql_field(
			'Post',
			'editorUpdatedAt',
			array(
				'type'        => 'String',
				'description' => 'When an editor last saved the post with "Updated by an editor" ticked (ISO 8601, UTC); null when the tick is off.',
				'resolve'     => function ( $post ) {
					$at = get_post_meta( $post->databaseId, vizuh_cms_post_meta_key( 'editor_updated' ), true );
					return $at ? gmdate( 'Y-m-d\TH:i:s', strtotime( $at ) ) . 'Z' : null;
				},
			)
		);
	}
);

// ---- Who updated the post ----

function vizuh_cms_editor_user( $post_id ) {
	$id = (int) get_post_meta( $post_id, vizuh_cms_post_meta_key( 'editor_updated_by' ), true );
	return $id ? get_userdata( $id ) : false;
}

add_action(
	'graphql_register_types',
	function () {
		register_graphql_field(
			'Post',
			'editorUpdatedByName',
			array(
				'type'        => 'String',
				'description' => 'Display name of the editor who last ticked "Updated by an editor"; null when unknown (ticks made before this field existed).',
				'resolve'     => function ( $post ) {
					$user = vizuh_cms_editor_user( $post->databaseId );
					return $user ? $user->display_name : null;
				},
			)
		);
		register_graphql_field(
			'Post',
			'editorUpdatedBySlug',
			array(
				'type'        => 'String',
				'description' => 'Author slug (user_nicename) of that editor.',
				'resolve'     => function ( $post ) {
					$user = vizuh_cms_editor_user( $post->databaseId );
					return $user ? $user->user_nicename : null;
				},
			)
		);
	}
);

// ---- Sources ----
// Stored as JSON in the sources meta key: a list of { title, publisher, url, accessed }. Edited as one line per
// source: Title | Publisher | https://url | YYYY-MM-DD (the date is optional).

add_action(
	'add_meta_boxes_post',
	function () {
		add_meta_box( vizuh_cms( 'prefix' ) . '-sources', 'Sources', 'vizuh_cms_sources_box', 'post', 'normal', 'default' );
	}
);

function vizuh_cms_sources_box( $post ) {
	$list  = json_decode( (string) get_post_meta( $post->ID, vizuh_cms_post_meta_key( 'sources' ), true ), true );
	$lines = array();
	foreach ( is_array( $list ) ? $list : array() as $row ) {
		$lines[] = implode( ' | ', array( $row['title'] ?? '', $row['publisher'] ?? '', $row['url'] ?? '', $row['accessed'] ?? '' ) );
	}
	wp_nonce_field( vizuh_cms_key( 'sources' ), vizuh_cms_key( 'sources_nonce' ) );
	?>
	<textarea name="<?php echo esc_attr( vizuh_cms_key( 'sources' ) ); ?>" rows="6" style="width:100%" placeholder="Page title | Publisher | https://example.gov.uk/page | 2026-10-29"><?php echo esc_textarea( implode( "\n", $lines ) ); ?></textarea>
	<p class="description">
		One source per line: title, publisher, address, and the date you checked it (optional), separated by |.
		Use official or primary sources (government, regulators, operators, company records). Shown as "Sources" at the end of the article; nothing shows when empty.
	</p>
	<?php
}

function vizuh_cms_parse_sources( $text ) {
	$out = array();
	foreach ( preg_split( '/\R/', (string) $text ) as $line ) {
		$cells = array_map( 'trim', explode( '|', $line ) );
		if ( count( $cells ) < 3 ) {
			continue;
		}
		$url = esc_url_raw( $cells[2], array( 'https', 'http' ) );
		if ( '' === $cells[0] || '' === $url ) {
			continue;
		}
		$accessed = isset( $cells[3] ) && preg_match( '/^\d{4}-\d{2}-\d{2}$/', $cells[3] ) ? $cells[3] : '';
		$out[]    = array(
			'title'     => sanitize_text_field( $cells[0] ),
			'publisher' => sanitize_text_field( $cells[1] ),
			'url'       => $url,
			'accessed'  => $accessed,
		);
	}
	return $out;
}

add_action(
	'save_post_post',
	function ( $post_id ) {
		$nonce = vizuh_cms_key( 'sources_nonce' );
		if ( ! isset( $_POST[ $nonce ] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ $nonce ] ) ), vizuh_cms_key( 'sources' ) ) ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- vizuh_cms_parse_sources() cleans each cell.
		$list = vizuh_cms_parse_sources( wp_unslash( $_POST[ vizuh_cms_key( 'sources' ) ] ?? '' ) );
		if ( $list ) {
			update_post_meta( $post_id, vizuh_cms_post_meta_key( 'sources' ), wp_slash( wp_json_encode( $list ) ) );
		} else {
			delete_post_meta( $post_id, vizuh_cms_post_meta_key( 'sources' ) );
		}
	}
);

add_action(
	'graphql_register_types',
	function () {
		register_graphql_object_type(
			vizuh_cms_source_type(),
			array(
				'description' => 'A source cited by a post.',
				'fields'      => array(
					'title'     => array( 'type' => 'String' ),
					'publisher' => array( 'type' => 'String' ),
					'url'       => array( 'type' => 'String' ),
					'accessed'  => array(
						'type'        => 'String',
						'description' => 'YYYY-MM-DD the source was checked; empty when not recorded.',
					),
				),
			)
		);
		register_graphql_field(
			'Post',
			'sources',
			array(
				'type'        => array( 'list_of' => vizuh_cms_source_type() ),
				'description' => 'Sources cited by the post (the "Sources" box); empty when none.',
				'resolve'     => function ( $post ) {
					$list = json_decode( (string) get_post_meta( $post->databaseId, vizuh_cms_post_meta_key( 'sources' ), true ), true );
					return is_array( $list ) ? $list : array();
				},
			)
		);
	}
);

// ---- Public author details (profile screen) ----

/** Profile fields: user meta key => label. Keys carry the client prefix. */
function vizuh_cms_user_field_labels(): array {
	return array(
		vizuh_cms_key( 'job_title' )   => 'Job title',
		vizuh_cms_key( 'knows_about' ) => 'Expertise (comma separated)',
		vizuh_cms_key( 'same_as' )     => 'Profile links (one address per line: LinkedIn, personal site)',
		vizuh_cms_key( 'photo_url' )   => 'Photo address (a real photo from the media library; leave empty for none)',
	);
}

function vizuh_cms_user_fields( $user ) {
	?>
	<h2>Public author details (blog)</h2>
	<p class="description">Shown in the author box and author page. Fill in only what is true; nothing is shown for empty fields.</p>
	<table class="form-table" role="presentation">
	<?php foreach ( vizuh_cms_user_field_labels() as $key => $label ) : ?>
		<tr>
			<th><label for="<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $label ); ?></label></th>
			<td>
			<?php if ( vizuh_cms_key( 'same_as' ) === $key ) : ?>
				<textarea name="<?php echo esc_attr( $key ); ?>" id="<?php echo esc_attr( $key ); ?>" rows="3" class="regular-text"><?php echo esc_textarea( get_user_meta( $user->ID, $key, true ) ); ?></textarea>
			<?php else : ?>
				<input type="text" name="<?php echo esc_attr( $key ); ?>" id="<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( get_user_meta( $user->ID, $key, true ) ); ?>" class="regular-text">
			<?php endif; ?>
			</td>
		</tr>
	<?php endforeach; ?>
	</table>
	<?php
	wp_nonce_field( vizuh_cms_key( 'user_fields' ), vizuh_cms_key( 'user_nonce' ) );
}
add_action( 'show_user_profile', 'vizuh_cms_user_fields' );
add_action( 'edit_user_profile', 'vizuh_cms_user_fields' );

function vizuh_cms_save_user_fields( $user_id ) {
	$nonce = vizuh_cms_key( 'user_nonce' );
	if ( ! isset( $_POST[ $nonce ] ) || ! wp_verify_nonce( sanitize_key( wp_unslash( $_POST[ $nonce ] ) ), vizuh_cms_key( 'user_fields' ) ) || ! current_user_can( 'edit_user', $user_id ) ) {
		return;
	}
	foreach ( array_keys( vizuh_cms_user_field_labels() ) as $key ) {
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- cleaned below, by field type.
		$raw = wp_unslash( $_POST[ $key ] ?? '' );
		if ( vizuh_cms_key( 'same_as' ) === $key ) {
			$urls  = array_filter( array_map( fn( $u ) => esc_url_raw( trim( $u ), array( 'https', 'http' ) ), preg_split( '/\R/', (string) $raw ) ) );
			$value = implode( "\n", $urls );
		} elseif ( vizuh_cms_key( 'photo_url' ) === $key ) {
			$value = esc_url_raw( trim( $raw ), array( 'https' ) );
		} else {
			$value = sanitize_text_field( $raw );
		}
		'' === $value ? delete_user_meta( $user_id, $key ) : update_user_meta( $user_id, $key, $value );
	}
}
add_action( 'personal_options_update', 'vizuh_cms_save_user_fields' );
add_action( 'edit_user_profile_update', 'vizuh_cms_save_user_fields' );

add_action(
	'graphql_register_types',
	function () {
		$text = function ( $meta ) {
			return function ( $user ) use ( $meta ) {
				$v = get_user_meta( $user->databaseId, $meta, true );
				return '' === $v ? null : $v;
			};
		};
		$list = function ( $meta, $sep ) {
			return function ( $user ) use ( $meta, $sep ) {
				$v = (string) get_user_meta( $user->databaseId, $meta, true );
				return array_values( array_filter( array_map( 'trim', preg_split( $sep, $v ) ) ) );
			};
		};
		register_graphql_field(
			'User',
			'jobTitle',
			array(
				'type'    => 'String',
				'resolve' => $text( vizuh_cms_key( 'job_title' ) ),
			)
		);
		register_graphql_field(
			'User',
			'photoUrl',
			array(
				'type'    => 'String',
				'resolve' => $text( vizuh_cms_key( 'photo_url' ) ),
			)
		);
		register_graphql_field(
			'User',
			'sameAs',
			array(
				'type'    => array( 'list_of' => 'String' ),
				'resolve' => $list( vizuh_cms_key( 'same_as' ), '/\R/' ),
			)
		);
		register_graphql_field(
			'User',
			'knowsAbout',
			array(
				'type'    => array( 'list_of' => 'String' ),
				'resolve' => $list( vizuh_cms_key( 'knows_about' ), '/,/' ),
			)
		);
	}
);
