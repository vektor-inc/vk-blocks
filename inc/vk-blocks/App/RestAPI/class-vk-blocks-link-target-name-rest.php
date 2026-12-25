<?php
/**
 * エディターに公開ページと同じリンク先名を返す。
 *
 * @package vk-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * リンク先名の参照専用 REST API。
 */
class VK_Blocks_Link_Target_Name_Rest {
	/**
	 * エディター向けのルートを登録する。
	 *
	 * @return void
	 */
	public static function register_routes() {
		register_rest_route(
			'vk-blocks/v1',
			'/link-target-name',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'get_name' ),
				'permission_callback' => array( __CLASS__, 'can_edit' ),
				'args'                => array(
					'url' => array(
						'default'           => '',
						'sanitize_callback' => array( __CLASS__, 'sanitize_url' ),
					),
				),
			)
		);
	}

	/**
	 * ブロックエディターで編集できる投稿タイプがあるか調べる。
	 *
	 * @return bool 編集可能なら true。
	 */
	public static function can_edit() {
		foreach ( get_post_types( array( 'show_in_rest' => true ), 'objects' ) as $post_type ) {
			if ( post_type_supports( $post_type->name, 'editor' ) && current_user_can( $post_type->cap->edit_posts ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * 不正な入力を除外し、別の行き先に変換せず URL を受け取る。
	 * Reject invalid input and accept the URL without turning it into another destination.
	 *
	 * URL は名前の解決に使うだけで、出力も外部への取得もしない。公開ページと同じ結果にするため、文字は書き換えない（esc_url_raw() は角括弧などを符号化して、別の URL にしてしまう）。
	 * The URL is only used to resolve a name; it is never output or fetched. Its characters are kept as they are so the result matches the public page (esc_url_raw() encodes characters such as square brackets and turns it into another URL).
	 *
	 * @param mixed $url 入力された URL. The URL as entered.
	 * @return string 検証した URL。不正な値は空文字。 The checked URL, or an empty string for an invalid value.
	 */
	public static function sanitize_url( $url ) {
		if ( ! is_string( $url ) ) {
			return '';
		}
		$url = trim( $url );
		// parse_str() が入力数・配列の深さの上限を超えて警告を出す入力は解決しない。
		// Do not resolve input that would make parse_str() warn about the input count or array depth limits.
		$query = wp_parse_url( $url, PHP_URL_QUERY );
		if ( is_string( $query ) && self::exceeds_parse_str_limits( $query ) ) {
			return '';
		}
		// スキームは http と https だけを受け付ける。スキームの無い URL（/ で始まるサイト内の URL など）は、そのまま名前の解決に回す。
		// Accept only the http and https schemes. A URL without a scheme (such as a site path starting with /) goes on to name resolution as it is.
		$scheme = wp_parse_url( $url, PHP_URL_SCHEME );
		if ( is_string( $scheme ) && ! in_array( strtolower( $scheme ), array( 'http', 'https' ), true ) ) {
			return '';
		}
		return $url;
	}

	/**
	 * クエリが、parse_str() の入力数・配列の深さの上限を超えて警告を出すものか調べる。
	 * Check whether the query would make parse_str() warn that it exceeds the input count or array depth limit.
	 *
	 * 数え方は parse_str() と同じ。項目は arg_separator.input のどの文字でも区切り、空の項目は数えない。配列の深さはデコードしたキーだけで数え、値の [ は数えない。項目は先頭から 1 つずつ読み、上限を超えた時点で読むのをやめる。
	 * It counts as parse_str() does: items are split on any character of arg_separator.input, and empty items are not counted. The array depth is read from the decoded key only; a [ in a value is not counted. Items are read one at a time from the start, and reading stops as soon as a limit is exceeded.
	 *
	 * @param string $query URL のクエリ. The URL query.
	 * @return bool 上限を超えるなら true。 True when a limit is exceeded.
	 */
	private static function exceeds_parse_str_limits( $query ) {
		$separators  = (string) ini_get( 'arg_separator.input' );
		$max_vars    = (int) ini_get( 'max_input_vars' );
		$max_nesting = (int) ini_get( 'max_input_nesting_level' );
		$length      = strlen( $query );
		$count       = 0;
		// 項目を先頭から 1 つずつ読む。区切りの文字が続いてできる空の項目は飛ばし、数えない。
		// Read the items one at a time from the start. Empty items between consecutive separators are skipped and not counted.
		$next = strspn( $query, $separators );
		while ( $next < $length ) {
			// 項目は次の区切りの文字の手前まで。その後ろの区切りの文字を飛ばした位置が、次の項目の先頭。
			// An item runs up to the next separator. The next item starts after the separators that follow it.
			$start       = $next;
			$item_length = strcspn( $query, $separators, $start );
			$next        = $start + $item_length + strspn( $query, $separators, $start + $item_length );
			// 項目の数が max_input_vars を超えると警告が出る（ちょうどなら出ない）。
			// parse_str() warns when there are more items than max_input_vars (exactly that many is fine).
			++$count;
			if ( $count > $max_vars ) {
				return true;
			}
			// キーは = より前を 1 回デコードしたもの。parse_str() と同じく、NUL から後ろと先頭の空白は名前に含めない。
			// The key is the part before = decoded once. As in parse_str(), anything from a NUL on and leading spaces are not part of the name.
			$key  = urldecode( substr( $query, $start, strcspn( $query, '=', $start, $item_length ) ) );
			$key  = ltrim( explode( "\0", $key, 2 )[0], ' ' );
			$open = strpos( $key, '[' );
			// [ の無いキーと、[ で始まる名前の空のキーは、parse_str() が配列として読まない。
			// parse_str() does not read a key without [ or a key with an empty name (starting with [) as an array.
			if ( false === $open || 0 === $open ) {
				continue;
			}
			// 段は最初の [ から数え、] の直後に [ が続くあいだ続く。] で閉じていない最後の [ も 1 段に数える。
			// Levels start at the first [ and go on while a ] is directly followed by [. A last [ without its ] still counts as a level.
			for ( $depth = 1; false !== $open; ++$depth ) {
				if ( $depth > $max_nesting ) {
					return true;
				}
				$close = strpos( $key, ']', $open + 1 );
				$open  = ( false !== $close && '[' === substr( $key, $close + 1, 1 ) ) ? $close + 1 : false;
			}
		}
		return false;
	}

	/**
	 * 公開ページの名前解決をそのまま使い、名前または null を返す。
	 *
	 * @param WP_REST_Request $request REST リクエスト.
	 * @return WP_REST_Response 名前を持つレスポンス。
	 */
	public static function get_name( $request ) {
		$url = self::sanitize_url( $request->get_param( 'url' ) );
		return rest_ensure_response( array( 'name' => VK_Blocks_Link_Target_Name::get_name( $url ) ) );
	}
}

add_action( 'rest_api_init', array( 'VK_Blocks_Link_Target_Name_Rest', 'register_routes' ) );
