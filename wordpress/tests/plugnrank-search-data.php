<?php
/**
 * Stand-in for PlugnRank's search numbers, with the public functions the core uses.
 *
 * @package VizuhCms
 */

// phpcs:disable

namespace PlugnRank;

final class SearchData {
	public static bool $complete = true;
	public static bool $broken   = false;
	public static bool $per_post = true;
	/** @var array<int, array{int, int}> Clicks and impressions by post. */
	public static array $posts = array();

	public static function isComplete( string $period ): bool {
		if ( self::$broken ) {
			throw new \Error( 'PlugnRank changed.' );
		}
		return self::$complete && 'current' === $period;
	}

	public static function hasPostNumbers( string $period ): bool {
		return self::$per_post && 'current' === $period;
	}

	public static function windows(): ?array {
		return array( 'current' => array( '2026-11-29', '2026-12-26' ) );
	}

	/** Two addresses per post, after many addresses that are not posts. */
	public static function pages( string $order, int $limit, int $offset ): array {
		$rows = array_fill( 0, 200, array( 'url' => 'https://acmetours.com/', 'post_id' => 0 ) );
		foreach ( array_keys( self::$posts ) as $id ) {
			array_push( $rows, array( 'url' => "new-$id", 'post_id' => $id ), array( 'url' => "old-$id", 'post_id' => $id ) );
		}
		return array_slice( $rows, $offset, $limit );
	}

	public static function forPosts( array $ids ): array {
		$out = array();
		foreach ( array_intersect_key( self::$posts, array_flip( $ids ) ) as $id => list( $clicks, $impressions ) ) {
			$out[ $id ] = array( 'current' => array( 'clicks' => $clicks, 'impressions' => $impressions, 'position' => 1.0 ), 'last90' => array( 'clicks' => 999, 'impressions' => 999, 'position' => 1.0 ) );
		}
		return $out;
	}
}
