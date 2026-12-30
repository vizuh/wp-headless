/**
 * Limits the Embed block to the providers in the client's "allowed_embeds".
 *
 * Without this, pasting any address on its own line, or converting an old post that has one, makes an embed. Other
 * addresses now stay text. The server refuses to embed them too (modules/screens.php).
 */
( function ( hooks, config ) {
	function isAllowed( text ) {
		try {
			return config.hosts.includes( new URL( text.trim() ).hostname.replace( /^www\./, '' ) );
		} catch ( error ) {
			return false;
		}
	}

	hooks.addFilter( 'blocks.registerBlockType', 'vizuh-cms/embeds', function ( settings, name ) {
		if ( name !== 'core/embed' ) {
			return settings;
		}
		const limited = { ...settings };
		if ( settings.variations ) {
			limited.variations = settings.variations.filter( ( variation ) => config.providers.includes( variation.name ) );
		}
		if ( settings.transforms?.from ) {
			limited.transforms = {
				...settings.transforms,
				from: settings.transforms.from.map( ( transform ) =>
					transform.type === 'raw'
						? { ...transform, isMatch: ( node, ...rest ) => isAllowed( node.textContent ) && transform.isMatch( node, ...rest ) }
						: transform
				),
			};
		}
		return limited;
	} );
} )( window.wp.hooks, window.vizuhCmsEmbeds );
