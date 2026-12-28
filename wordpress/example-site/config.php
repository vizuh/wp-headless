<?php
/**
 * Example client config: a fictional tour company. bin/new-site.sh copies this folder and writes its own values.
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

return array(
	'prefix'         => 'acme',
	'name'           => 'Acme Tours',
	'graphql_prefix' => 'Acme',
	'cms_url'        => 'https://cms.acmetours.com',
	'frontend_url'   => 'https://acmetours.com',
	'scheme_colors'  => array( '#1D2327', '#F0B849', '#2C3338', '#3858E9' ),
);
