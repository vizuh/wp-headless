// Checks assets/embeds.js against a copy of the Embed block's shape. Run: node wordpress/tests/embeds-test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync( new URL( '../mu-plugins/vizuh-cms/assets/embeds.js', import.meta.url ), 'utf8' );
let filter;
const window = {
	wp: { hooks: { addFilter: ( hook, id, callback ) => ( filter = callback ) } },
	vizuhCmsEmbeds: { providers: [ 'youtube', 'vimeo' ], hosts: [ 'youtube.com', 'm.youtube.com', 'youtu.be', 'vimeo.com', 'player.vimeo.com' ] },
};
vm.runInNewContext( code, { window, URL } );

const shortcode = { type: 'shortcode', tag: 'embed' };
const embed = {
	title: 'Embed',
	variations: [ 'twitter', 'youtube', 'spotify', 'vimeo' ].map( ( name ) => ( { name } ) ),
	transforms: { from: [ { type: 'raw', isMatch: ( node ) => node.nodeName === 'P' }, shortcode ], to: [ 'kept' ] },
};
const limited = filter( embed, 'core/embed' );
const matches = ( textContent, nodeName = 'P' ) => limited.transforms.from[ 0 ].isMatch( { nodeName, textContent } );

assert.equal( limited.variations.map( ( { name } ) => name ).join(), 'youtube,vimeo' );
assert.equal( embed.variations.length, 4 );
for ( const url of [ 'https://www.youtube.com/watch?v=a', ' https://youtu.be/a ', 'https://vimeo.com/1' ] ) {
	assert.equal( matches( url ), true, url );
}
for ( const url of [ 'https://example.com/', 'https://youtube.com.example.com/', 'https://notvimeo.com/1', 'text', '' ] ) {
	assert.equal( matches( url ), false, url );
}
assert.equal( matches( 'https://youtu.be/a', 'H2' ), false );
assert.equal( limited.transforms.from[ 1 ], shortcode );
assert.equal( limited.transforms.to[ 0 ], 'kept' );
assert.equal( filter( embed, 'core/image' ), embed );
filter( { title: 'An old version without these keys' }, 'core/embed' );
console.log( 'embeds: ok' );
