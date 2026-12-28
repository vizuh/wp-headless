<?php
/**
 * Sends WordPress mail (password resets, notifications) through an SMTP account. Inert until the host constant is defined.
 *
 * Constants, in wp-config.php before the "That's all" line. <PREFIX> is the client prefix in uppercase:
 *   define( '<PREFIX>_SMTP_HOST', '...' );
 *   define( '<PREFIX>_SMTP_PORT', 465 );              // 465 = implicit TLS, anything else = STARTTLS (587)
 *   define( '<PREFIX>_SMTP_USER', '...' );
 *   define( '<PREFIX>_SMTP_PASS', '...' );
 *   define( '<PREFIX>_SMTP_FROM', 'no-reply@example.com' );
 *   define( '<PREFIX>_SMTP_FROM_NAME', 'Site name' ); // optional, defaults to the client name
 *
 * @package VizuhCms
 */

defined( 'ABSPATH' ) || exit;

$vizuh_cms_smtp_prefix = strtoupper( vizuh_cms( 'prefix' ) );

if ( defined( $vizuh_cms_smtp_prefix . '_SMTP_HOST' ) ) {
	add_action(
		'phpmailer_init',
		static function ( \PHPMailer\PHPMailer\PHPMailer $phpmailer ) use ( $vizuh_cms_smtp_prefix ) {
			$port = (int) constant( $vizuh_cms_smtp_prefix . '_SMTP_PORT' );

			$phpmailer->isSMTP();
			$phpmailer->Host       = constant( $vizuh_cms_smtp_prefix . '_SMTP_HOST' );
			$phpmailer->Port       = $port;
			$phpmailer->SMTPAuth   = true;
			$phpmailer->Username   = constant( $vizuh_cms_smtp_prefix . '_SMTP_USER' );
			$phpmailer->Password   = constant( $vizuh_cms_smtp_prefix . '_SMTP_PASS' );
			$phpmailer->SMTPSecure = 465 === $port ? 'ssl' : 'tls';
		}
	);

	add_filter(
		'wp_mail_from',
		static fn () => constant( $vizuh_cms_smtp_prefix . '_SMTP_FROM' )
	);

	add_filter(
		'wp_mail_from_name',
		static fn () => defined( $vizuh_cms_smtp_prefix . '_SMTP_FROM_NAME' )
			? constant( $vizuh_cms_smtp_prefix . '_SMTP_FROM_NAME' )
			: vizuh_cms( 'name' )
	);
}
