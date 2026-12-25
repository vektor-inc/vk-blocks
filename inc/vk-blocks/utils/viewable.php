<?php
/**
 * Viewable checks for post types, taxonomies and post meta keys
 *
 * Decide whether the content a block points to may be shown on the public page.
 * ブロックが指す中身を、公開ページに出してよいかを判定する.
 *
 * @package vk-blocks
 */

// Do not load directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Whether posts of the post type may be shown on the public page
 * 投稿タイプの投稿を、公開ページに出してよいか判定する
 *
 * Allowed when either `public` or `publicly_queryable` of the post type is true.
 * A value that is not a non-empty string is rejected without being passed to the filter.
 * 投稿タイプの `public` か `publicly_queryable` のどちらかが true なら許可する.
 * 空でない文字列以外の値は、フィルターに渡さずに拒否する.
 *
 * @param mixed $post_type Post type name. 投稿タイプ名.
 * @return bool True when posts of the post type may be shown. 出してよいなら true.
 */
function vk_blocks_is_post_type_viewable( $post_type ) {
	// Reject arrays, numbers and empty strings without warnings. 配列・数値・空文字は警告を出さずに拒否する.
	if ( ! is_string( $post_type ) || '' === $post_type ) {
		return false;
	}

	$post_type_object = get_post_type_object( $post_type );
	$is_viewable      = $post_type_object && ( $post_type_object->public || $post_type_object->publicly_queryable );

	/**
	 * Filters whether posts of the post type may be shown on the public page by VK Blocks.
	 * Return a bool. Only `true` allows them; any other value is treated as not allowed.
	 * VK Blocks が、投稿タイプの投稿を公開ページに出してよいかを変更する.
	 * 戻り値は bool にする. `true` のときだけ許可し、それ以外の値は許可しない扱いにする.
	 *
	 * @param bool   $is_viewable Whether the post type may be shown. 出してよいか.
	 * @param string $post_type   Post type name. 投稿タイプ名.
	 */
	return true === apply_filters( 'vk_blocks_is_post_type_viewable', $is_viewable, $post_type );
}

/**
 * Whether terms of the taxonomy may be shown on the public page
 * タクソノミーのタームを、公開ページに出してよいか判定する
 *
 * Allowed when either `public` or `publicly_queryable` of the taxonomy is true.
 * A value that is not a non-empty string is rejected without being passed to the filter.
 * タクソノミーの `public` か `publicly_queryable` のどちらかが true なら許可する.
 * 空でない文字列以外の値は、フィルターに渡さずに拒否する.
 *
 * @param mixed $taxonomy Taxonomy name. タクソノミー名.
 * @return bool True when terms of the taxonomy may be shown. 出してよいなら true.
 */
function vk_blocks_is_taxonomy_viewable( $taxonomy ) {
	// Reject arrays, numbers and empty strings without warnings. 配列・数値・空文字は警告を出さずに拒否する.
	if ( ! is_string( $taxonomy ) || '' === $taxonomy ) {
		return false;
	}

	$taxonomy_object = get_taxonomy( $taxonomy );
	$is_viewable     = $taxonomy_object && ( $taxonomy_object->public || $taxonomy_object->publicly_queryable );

	/**
	 * Filters whether terms of the taxonomy may be shown on the public page by VK Blocks.
	 * Return a bool. Only `true` allows them; any other value is treated as not allowed.
	 * VK Blocks が、タクソノミーのタームを公開ページに出してよいかを変更する.
	 * 戻り値は bool にする. `true` のときだけ許可し、それ以外の値は許可しない扱いにする.
	 *
	 * @param bool   $is_viewable Whether the taxonomy may be shown. 出してよいか.
	 * @param string $taxonomy    Taxonomy name. タクソノミー名.
	 */
	return true === apply_filters( 'vk_blocks_is_taxonomy_viewable', $is_viewable, $taxonomy );
}

/**
 * Names of the registered taxonomies whose terms may not be shown on the public page
 * 登録済みのタクソノミーのうち、タームを公開ページに出せないものの名前を返す
 *
 * Decided by vk_blocks_is_taxonomy_viewable(), so the site's filter is included.
 * Used to tell the editor which saved taxonomies are not shown, and to leave them out of term output.
 * vk_blocks_is_taxonomy_viewable() で判定するため、サイトのフィルターも反映される.
 * 保存済みのタクソノミーが公開ページに出ないことをエディタで示すときと、ターム表示の対象から外すときに使う.
 *
 * @return string[] Taxonomy names. タクソノミー名.
 */
function vk_blocks_get_unviewable_taxonomy_names() {
	$taxonomy_names = array();
	foreach ( get_taxonomies( array(), 'names' ) as $taxonomy_name ) {
		if ( ! vk_blocks_is_taxonomy_viewable( $taxonomy_name ) ) {
			$taxonomy_names[] = $taxonomy_name;
		}
	}
	return $taxonomy_names;
}

/**
 * Remove the class get_post_class() added for the post format from the post classes
 * 投稿の class の一覧から、get_post_class() が投稿フォーマットとして付けた class を外す
 *
 * Callback for the `post_class` filter. Post types without post format support get no such class, so nothing is removed for them.
 * Only one class is removed: the first match after the additional classes, which come first in the list.
 * The same name can also come from an additional class or from a taxonomy named "format", and those are kept.
 * A value that is not an array is returned as it is.
 * `post_class` フィルターのコールバック. 投稿フォーマットに対応しない投稿タイプにはこの class が付かないため、何も外さない.
 * 外すのは 1 つだけで、一覧の先頭に並ぶ追加の class より後ろで、最初に一致したもの.
 * 同じ名前は、追加の class や「format」という名前の分類からも付くことがあり、それらは残す.
 * 配列でない値はそのまま返す.
 *
 * @param mixed $classes   Post classes. 投稿の class の一覧.
 * @param mixed $css_class Additional classes passed to get_post_class(). get_post_class() に渡された追加の class.
 * @param int   $post_id   Post ID. 投稿 ID.
 * @return mixed Post classes without the class of the post format. 投稿フォーマットの class を外した一覧.
 */
function vk_blocks_remove_post_format_class( $classes, $css_class = array(), $post_id = 0 ) {
	// get_post( 0 ) returns the current post, so a missing ID is not passed to it.
	// get_post( 0 ) は表示中の投稿を返すため、ID が無いときは渡さない.
	$post = $post_id ? get_post( $post_id ) : null;
	if ( ! is_array( $classes ) || ! $post || ! post_type_supports( $post->post_type, 'post-formats' ) ) {
		return $classes;
	}

	// Build the class name in the same way as get_post_class(). get_post_class() と同じ形で class の名前を作る.
	$post_format  = get_post_format( $post );
	$format_class = 'format-' . ( $post_format ? sanitize_html_class( $post_format ) : 'standard' );

	// Look after the additional classes, and remove the first match only. 追加の class の後ろから探し、最初の 1 つだけを外す.
	$offset   = is_array( $css_class ) ? count( $css_class ) : 0;
	$position = array_search( $format_class, array_slice( array_values( $classes ), $offset ), true );
	if ( false !== $position ) {
		array_splice( $classes, $offset + $position, 1 );
	}
	return $classes;
}

/**
 * Call a function while the taxonomies whose terms may not be shown on the public page are left out of term output and post classes
 * タームを公開ページに出せないタクソノミーを、ターム表示と投稿の class の対象から外した状態で関数を呼ぶ
 *
 * VK Term Color and VK Components choose and list the taxonomies of a post after the `vk_get_display_taxonomies_exclusion` filter.
 * VK Term Color then passes the taxonomy chosen for the single term label to the `vk_term_color_taxonomy` filter, so its result is checked too, and an empty string is returned unless its terms may be shown.
 * get_post_class() adds a class with the term slug for each taxonomy that passed the `post_class_taxonomies` filter, so these taxonomies are removed from that list.
 * The class of the post format does not pass that filter, so it is removed with the `post_class` filter when the `post_format` taxonomy may not be shown.
 * These filters are changed only during the call, because they are also used by single post pages, themes and other plugins.
 * The added callbacks are removed after the call, even when the function throws.
 * VK Term Color と VK Components は、`vk_get_display_taxonomies_exclusion` フィルターを通したあとで、投稿のタクソノミーを選んだり並べたりする.
 * VK Term Color は、そのあとで 1 つだけ出すタームの分類を `vk_term_color_taxonomy` フィルターに通すため、その結果も確かめ、タームを出してよい分類でなければ空文字を返す.
 * get_post_class() は、`post_class_taxonomies` フィルターを通した分類ごとに、タームのスラッグが入った class を付けるため、その一覧からも外す.
 * 投稿フォーマットの class はこのフィルターを通らないため、`post_format` 分類を出せないときは `post_class` フィルターで外す.
 * これらのフィルターはどれも投稿詳細・テーマ・ほかのプラグインで使うため、手を加えるのは呼んでいる間だけにする.
 * 足したコールバックは、関数が例外を投げたときも含めて、呼び終えたら外す.
 *
 * @param callable $callback Function to call. 呼ぶ関数.
 * @return mixed Return value of the function. 関数の戻り値.
 */
function vk_blocks_call_excluding_unviewable_taxonomies( $callback ) {
	$taxonomy_names = vk_blocks_get_unviewable_taxonomy_names();
	if ( ! $taxonomy_names ) {
		return call_user_func( $callback );
	}

	// A value that is not an array excluded nothing, so it is treated as an empty list.
	// 配列でない値は何も除外していなかったため、空の一覧として扱う.
	$add_exclusion = static function ( $exclusion ) use ( $taxonomy_names ) {
		return array_merge( is_array( $exclusion ) ? $exclusion : array(), $taxonomy_names );
	};

	// VK Term Color outputs no label for an empty string.
	// 空文字を返すと、VK Term Color はラベルを出さない.
	$check_label_taxonomy = static function ( $taxonomy ) {
		return vk_blocks_is_taxonomy_viewable( $taxonomy ) ? $taxonomy : '';
	};

	// get_post_class() casts the list to an array, so a value that is not an array is cast in the same way.
	// get_post_class() は一覧を配列に変換して使うため、配列でない値も同じように変換する.
	$remove_class_taxonomies = static function ( $class_taxonomies ) use ( $taxonomy_names ) {
		return array_filter(
			(array) $class_taxonomies,
			static function ( $taxonomy ) use ( $taxonomy_names ) {
				return ! in_array( $taxonomy, $taxonomy_names, true );
			}
		);
	};

	// Run last, so that callbacks which replace the whole list or the chosen taxonomy do not undo these.
	// New callbacks are made for each call, so a nested call does not remove the outer ones.
	// 一覧や選んだ分類を差し替えるコールバックに打ち消されないよう、最後に実行する.
	// 呼ぶたびに別のコールバックを作るため、入れ子で呼んでも外側のものは外れない.
	add_filter( 'vk_get_display_taxonomies_exclusion', $add_exclusion, PHP_INT_MAX );
	add_filter( 'vk_term_color_taxonomy', $check_label_taxonomy, PHP_INT_MAX );
	add_filter( 'post_class_taxonomies', $remove_class_taxonomies, PHP_INT_MAX );

	// Run first, while the list is still in the order get_post_class() made, so that classes added by other callbacks are kept.
	// It removes one class each time it runs, so it is not added again in a nested call, and only the call that added it removes it.
	// ほかのコールバックが足した class を残すため、get_post_class() が作った並びのうちに、最初に実行する.
	// 実行するたびに class を 1 つ外すため、入れ子で呼んだときは重ねて足さず、足した呼び出しだけが外す.
	$removes_post_format_class = in_array( 'post_format', $taxonomy_names, true ) && false === has_filter( 'post_class', 'vk_blocks_remove_post_format_class' );
	if ( $removes_post_format_class ) {
		add_filter( 'post_class', 'vk_blocks_remove_post_format_class', PHP_INT_MIN, 3 );
	}
	try {
		return call_user_func( $callback );
	} finally {
		remove_filter( 'vk_get_display_taxonomies_exclusion', $add_exclusion, PHP_INT_MAX );
		remove_filter( 'vk_term_color_taxonomy', $check_label_taxonomy, PHP_INT_MAX );
		remove_filter( 'post_class_taxonomies', $remove_class_taxonomies, PHP_INT_MAX );
		if ( $removes_post_format_class ) {
			remove_filter( 'post_class', 'vk_blocks_remove_post_format_class', PHP_INT_MIN );
		}
	}
}

/**
 * Whether the value of the post meta key may be shown on the public page
 * カスタムフィールド（投稿メタ）の値を、公開ページに出してよいか判定する
 *
 * Only protected meta keys (names starting with "_", which WordPress treats as internal) are rejected.
 * Registration with `show_in_rest` is not required.
 * A value that is not a non-empty string is rejected without being passed to the filter.
 * WordPress が内部用として扱う保護されたメタ（名前が「_」で始まるもの）だけを拒否する.
 * `show_in_rest` での登録は求めない.
 * 空でない文字列以外の値は、フィルターに渡さずに拒否する.
 *
 * @param mixed $meta_key Post meta key. カスタムフィールド名.
 * @return bool True when the value may be shown. 出してよいなら true.
 */
function vk_blocks_is_post_meta_key_viewable( $meta_key ) {
	// Reject arrays, numbers and empty strings without warnings. 配列・数値・空文字は警告を出さずに拒否する.
	if ( ! is_string( $meta_key ) || '' === $meta_key ) {
		return false;
	}

	$is_viewable = ! is_protected_meta( $meta_key, 'post' );

	/**
	 * Filters whether the value of the post meta key may be shown on the public page by VK Blocks.
	 * Return a bool. Only `true` allows it; any other value is treated as not allowed.
	 * VK Blocks が、カスタムフィールドの値を公開ページに出してよいかを変更する.
	 * 戻り値は bool にする. `true` のときだけ許可し、それ以外の値は許可しない扱いにする.
	 *
	 * @param bool   $is_viewable Whether the meta key may be shown. 出してよいか.
	 * @param string $meta_key    Post meta key. カスタムフィールド名.
	 */
	return true === apply_filters( 'vk_blocks_is_post_meta_key_viewable', $is_viewable, $meta_key );
}

/**
 * Notice about content that is not shown on the public page
 * 公開ページに出さない中身についての注意書き
 *
 * On the public page, only users who can edit others' posts ( editors and administrators by default ) see it.
 * In the editor preview, which is rendered through the REST API, users who can edit posts see it,
 * so that authors and contributors can tell why the block is empty. Everyone else gets an empty string.
 * 公開ページでは、ほかの人の投稿も編集できる人（標準では編集者と管理者）にだけ出す.
 * REST API で表示するエディタのプレビューでは、ブロックが空になる理由が投稿者・寄稿者にも分かるよう、投稿を編集できる人に出す.
 * それ以外の人には空文字を返す.
 *
 * @param string $message Plain text message (escaped here). 本文（ここでエスケープする）.
 * @return string Notice HTML, or an empty string. 注意書きの HTML か空文字.
 */
function vk_blocks_get_unviewable_notice( $message ) {
	// 公開ページの表示中にサーバーの内部で REST API を呼んだときは、公開ページとして扱う（wp_is_rest_endpoint() だとプレビューとみなしてしまう）.
	// A REST API call made internally while a public page is rendered counts as the public page ( wp_is_rest_endpoint() would treat it as the preview ).
	$capability = wp_is_serving_rest_request() ? 'edit_posts' : 'edit_others_posts';
	if ( ! current_user_can( $capability ) ) {
		return '';
	}

	// 2 つの文が 1 つの段落に見えないよう、行間より広く離す。箱の内側の余白は、その 2 文の間隔より広くする.
	// どちらも、読み込まれる CSS に左右されないよう style 属性で指定する.
	// Keep the two sentences further apart than the line spacing so they do not read as one paragraph,
	// and keep the padding of the box wider than that gap. Both are set with the style attribute so they do not depend on which CSS is loaded.
	$html  = '<div class="vk_unviewable-notice alert alert-warning" style="padding:1em 1.25em">';
	$html .= '<div class="vk_unviewable-notice_text">' . esc_html( $message ) . '</div>';
	$html .= '<div class="vk_unviewable-notice_text" style="margin-top:0.375em">' . esc_html__( 'This notice is not shown to site visitors.', 'vk-blocks' ) . '</div>';
	$html .= '</div>';

	return $html;
}
