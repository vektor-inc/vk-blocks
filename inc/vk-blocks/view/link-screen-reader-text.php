<?php
/**
 * リンク先の名前をブロックの読み上げ用文字に反映する。
 * Use destination names for block screen reader text.
 *
 * @package vk-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/class-vk-blocks-link-target-name.php';

/**
 * 公開 URL のリンク先名を取得する。
 * Return the public destination name, or null when unavailable.
 *
 * @param string $url リンク先 URL.
 * @return string|null 名前、または判定不能を示す null。
 */
function vk_blocks_get_link_target_name( $url ) {
	return VK_Blocks_Link_Target_Name::get_name( $url );
}

/**
 * 読み上げ用の span を持たない古い保存形式が、aria-label に付けていた既定の文言を返す。
 * Return the default aria-label text that the old span-less save format wrote for a block.
 *
 * 保存時の文言は、編集した人の言語に訳されている。ここでは、元の英語と、いまの言語への訳を認める（ほかの言語で保存された文言は、更新せず残す）。
 * The saved text is translated into the language of whoever edited the post; accept the English source and the translation in the current language (text saved in another language is kept as it is).
 *
 * @param string $block_name ブロック名. Block name.
 * @return string[] 認める文言（空白をそろえたもの）。 Accepted texts, whitespace normalized.
 */
function vk_blocks_get_legacy_empty_link_labels( $block_name ) {
	$labels = array(
		'core/group'  => array( 'Group link', __( 'Group link', 'vk-blocks' ) ),
		'core/cover'  => array( 'Cover link', __( 'Cover link', 'vk-blocks' ) ),
		'core/column' => array( 'Column link', __( 'Column link', 'vk-blocks' ) ),
	);
	if ( ! isset( $labels[ $block_name ] ) ) {
		return array();
	}
	return array_map( array( 'VK_Blocks_Link_Target_Name', 'trim_text' ), $labels[ $block_name ] );
}

/**
 * 自分のリンクだけの読み上げ用文字を差し替える。
 * Replace screen reader text only in this block link.
 *
 * 保証する範囲と、しない範囲は、VK_Blocks_Link_Target_Name のクラスの説明に書いてある（他のプラグインが同じブロックの描画の途中でリンクや文言を書き換える場合は、保証しない）。
 * The scope of the guarantee is described on the VK_Blocks_Link_Target_Name class (it does not cover another plugin rewriting the link or its text in the middle of rendering the same block).
 *
 * @param string      $content 表示 HTML.
 * @param array       $block ブロックの解析結果.
 * @param string|null $link_class Pro 側から指定するリンククラス.
 * @return string 差し替え後の HTML。
 */
function vk_blocks_render_link_screen_reader_text( $content, $block, $link_class = null ) {
	$classes = array(
		'core/group'            => 'wp-block-group-vk-link',
		'core/cover'            => 'wp-block-cover-vk-link',
		'core/column'           => 'wp-block-column-vk-link',
		'vk-blocks/icon'        => 'vk_icon_link',
		'vk-blocks/slider-item' => 'vk_slider_item-link',
	);
	$name    = $block['blockName'] ?? '';
	$attr    = $block['attrs'] ?? array();
	if ( ( null === $link_class && ! isset( $classes[ $name ] ) ) || ! is_string( $content ) || ! empty( $attr['linkToPost'] ) || ! empty( $attr['linkToCustomField'] ) || '' !== VK_Blocks_Link_Target_Name::trim_text( (string) ( $attr['linkDescription'] ?? '' ) ) ) {
		return $content;
	}
	$link_class = $link_class ?? $classes[ $name ];
	$url        = trim( (string) ( 'vk-blocks/icon' === $name ? ( $attr['iconUrl'] ?? '' ) : ( $attr['linkUrl'] ?? '' ) ) );
	if ( ! $url ) {
		return $content;
	}
	$target_name = vk_blocks_get_link_target_name( $url );
	if ( null === $target_name ) {
		return $content;
	}
	// 名前は文字そのままの文字列。HTML に入れるときは、& も必ず &amp; にする（esc_html() や esc_attr() は、&copy; のような有効な文字参照を変換しないため、タイトルの文字 `&copy;` が © に化ける）。
	// The name is plain text. Always escape "&" when putting it into HTML (esc_html() and esc_attr() leave valid character references such as &copy; alone, so a title that literally contains "&copy;" would turn into a copyright sign).
	// 角括弧も文字参照にする。the_content はブロックの描画のあとにショートコードを実行するため、タイトルが [gallery] だと、読み上げの文字がショートコードとして実行されて消える。
	// Escape square brackets as character references too: the_content runs shortcodes after the blocks are rendered, so a title such as [gallery] would run as a shortcode and the screen reader text would vanish.
	$escaped_name = str_replace( array( '[', ']' ), array( '&#91;', '&#93;' ), htmlspecialchars( $target_name, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8' ) );

	// 自分のリンクは Group/Cover では末尾、ほかのブロックでは先頭に保存される。
	$processor = new WP_HTML_Tag_Processor( $content );
	$matches   = 0;
	while ( $processor->next_tag(
		array(
			'tag_name'   => 'A',
			'class_name' => $link_class,
		)
	) ) {
		if ( trim( (string) $processor->get_attribute( 'href' ) ) === $url ) {
			++$matches;
		}
	}
	if ( ! $matches ) {
		return $content;
	}
	// 目印の属性名は、元の HTML（本文を含む）に無い名前を選ぶ。元の HTML に同じ名前があっても、親リンクの更新を止めない。
	// Pick a marker attribute name that does not appear in the original HTML (body text included), so a copy of the name in the content never stops the parent link from being updated.
	$marker_attr = 'data-vk-sr-target';
	$suffix      = 0;
	while ( false !== stripos( $content, $marker_attr ) ) {
		++$suffix;
		$marker_attr = 'data-vk-sr-target-' . $suffix;
	}
	$selected   = in_array( $name, array( 'core/group', 'core/cover' ), true ) ? $matches : 1;
	$processor  = new WP_HTML_Tag_Processor( $content );
	$seen       = 0;
	$aria_label = null;
	while ( $processor->next_tag(
		array(
			'tag_name'   => 'A',
			'class_name' => $link_class,
		)
	) ) {
		if ( trim( (string) $processor->get_attribute( 'href' ) ) === $url ) {
			++$seen;
			if ( $selected === $seen ) {
				// 古い保存形式のリンクは aria-label を持つ（読み上げでは aria-label が中の文字より優先される）。更新するかを決めるため、目印を付ける前に値を控える。
				// Links saved in older formats carry an aria-label, which screen readers prefer over the inner text; keep its value before marking so we can decide whether to update it.
				$aria_label = $processor->get_attribute( 'aria-label' );
				$processor->set_attribute( $marker_attr, '1' );
				break;
			}
		}
	}
	$marked = $processor->get_updated_html();
	$marker = strpos( $marked, $marker_attr . '="1"' );
	if ( false === $marker ) {
		return $content;
	}
	$start         = false;
	$quote         = '';
	$marked_length = strlen( $marked );
	for ( $i = $marker + strlen( $marker_attr . '="1"' ); $i < $marked_length; ++$i ) {
		$character = $marked[ $i ];
		if ( '' !== $quote ) {
			if ( $quote === $character ) {
				$quote = '';
			}
		} elseif ( '"' === $character || "'" === $character ) {
			$quote = $character;
		} elseif ( '>' === $character ) {
			$start = $i;
			break;
		}
	}
	if ( false === $start ) {
		return $content;
	}
	++$start;
	$end = strpos( $marked, '</a>', $start );
	if ( false === $end ) {
		return $content;
	}
	$inside = substr( $marked, $start, $end - $start );
	if ( false !== stripos( $inside, '<a' ) ) {
		return $content;
	}
	$aria_text   = is_string( $aria_label ) ? VK_Blocks_Link_Target_Name::trim_text( $aria_label ) : '';
	$update_aria = false;
	$updated     = $marked;
	if ( preg_match( '/^\s*<span\s+class="screen-reader-text">([^<]*)<\/span>/i', $inside, $label, PREG_OFFSET_CAPTURE ) ) {
		// 読み上げ用の span がある形式。aria-label が span の文字と同じ（＝自動で付いた文言のまま）ときだけ、aria-label も更新する。手で書いた説明は変えない。
		// Format with a screen reader span: update the aria-label too only when it equals the span text (still the automatic label); never touch a hand-written one.
		$span_text   = VK_Blocks_Link_Target_Name::trim_text( html_entity_decode( $label[1][0], ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
		$update_aria = '' !== $aria_text && $aria_text === $span_text;
		$updated     = substr_replace( $marked, $escaped_name, $start + $label[1][1], strlen( $label[1][0] ) );
	} elseif ( '' !== $aria_text && '' === trim( $inside ) && in_array( $aria_text, vk_blocks_get_legacy_empty_link_labels( $name ), true ) ) {
		// span が無い古い Group・Cover・Column の形式。中身が空で aria-label だけが読み上げ名になっているリンクは、aria-label が、そのブロックの古い形式が付けた既定の文言のときだけ更新する。先行するフィルターなどが付けた別の文言は、そのまま残す。
		// Old Group, Cover and Column format without a span: an empty link whose only accessible name is its aria-label gets that aria-label updated only when it is the default text the block's old format wrote; a different text, such as one added by an earlier filter, is kept.
		$update_aria = true;
	} else {
		return $content;
	}
	if ( $update_aria ) {
		// set_attribute() の値の変換は WordPress のバージョンで違う（有効な文字参照を変換しないものがある）。そのため、いったん目印の文字を入れ、上で変換した名前に置き換える。
		// How set_attribute() escapes a value differs between WordPress versions (some leave valid character references alone), so set a placeholder first and swap in the name escaped above.
		$aria_token = 'vkSrAriaName';
		while ( false !== strpos( $updated, $aria_token ) ) {
			$aria_token .= 'X';
		}
		$aria_processor = new WP_HTML_Tag_Processor( $updated );
		while ( $aria_processor->next_tag( 'A' ) ) {
			if ( null !== $aria_processor->get_attribute( $marker_attr ) ) {
				$aria_processor->set_attribute( 'aria-label', $aria_token );
				$updated = str_replace( $aria_token, $escaped_name, $aria_processor->get_updated_html() );
				break;
			}
		}
	}
	return str_replace( ' ' . $marker_attr . '="1"', '', $updated );
}

// 名前のもとになるデータ（投稿・分類・サイト名・トップページの設定）が同じリクエストの中で変わったら、名前のキャッシュを捨てる（パスワードを設定した投稿のタイトルを、前の名前のまま返さないため）。
// Drop the name cache when the data names are built from (posts, terms, site title, front page settings) changes within the same request, so a post that has just been protected is never named from the old cache.
add_action( 'clean_post_cache', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'clean_term_cache', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
// 投稿タイプ・分類の登録と登録解除でも捨てる（query_var や閲覧できるかが変わると、同じ URL の行き先が変わるため）。
// Drop it when post types and taxonomies are registered or unregistered too (a change in query_var or viewability changes where the same URL leads).
add_action( 'registered_post_type', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'unregistered_post_type', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'registered_taxonomy', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'unregistered_taxonomy', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'updated_option', array( 'VK_Blocks_Link_Target_Name', 'reset_cache_for_option' ) );
add_action( 'added_option', array( 'VK_Blocks_Link_Target_Name', 'reset_cache_for_option' ) );
add_action( 'deleted_option', array( 'VK_Blocks_Link_Target_Name', 'reset_cache_for_option' ) );
// 言語を切り替えると、投稿タイプの一覧名・投稿フォーマット・サイト名などの翻訳が変わるため、切り替えの前後でも捨てる。
// Switching locale changes translated names (post type archive labels, post formats, the site title), so drop the cache around a switch too.
add_action( 'switch_locale', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );
add_action( 'restore_previous_locale', array( 'VK_Blocks_Link_Target_Name', 'reset_cache' ) );

foreach ( array( 'core/group', 'core/cover', 'core/column', 'vk-blocks/icon', 'vk-blocks/slider-item' ) as $vk_blocks_link_block_name ) {
	add_filter( 'render_block_' . $vk_blocks_link_block_name, 'vk_blocks_render_link_screen_reader_text', 10, 2 );
}
