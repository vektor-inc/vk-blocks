<?php
/**
 * Page Content Block
 *
 * @package VK Blocks
 */

// Do not load directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the `vk-blocks/page-content` block.
 *
 * @return void
 */
function vk_blocks_register_block_page_content() {
	global $vk_blocks_common_attributes;
	register_block_type(
		__DIR__,
		array(
			'editor_style'    => 'vk-blocks-build-editor-css',
			'editor_script'   => 'vk-blocks-build-js',
			'attributes'      => array_merge(
				array(
					'className'  => array(
						'type'    => 'string',
						'default' => '',
					),
					'TargetPost' => array(
						'type'    => 'number',
						'default' => -1,
					),
				),
				$vk_blocks_common_attributes
			),
			'render_callback' => 'vk_blocks_page_content_render_callback',
		)
	);
}
add_action( 'init', 'vk_blocks_register_block_page_content', 99 );

// Add filter for render post content
add_filter( 'vk_page_content', 'do_blocks', 9 );
add_filter( 'vk_page_content', 'wptexturize' );
add_filter( 'vk_page_content', 'convert_smilies', 20 );
add_filter( 'vk_page_content', 'shortcode_unautop' );
add_filter( 'vk_page_content', 'prepend_attachment' );
add_filter( 'vk_page_content', 'wp_filter_content_tags' );
add_filter( 'vk_page_content', 'do_shortcode', 11 );
add_filter( 'vk_page_content', 'capital_P_dangit', 11 );

/**
 * Gets how many `the_content` filter passes are currently running.
 * 現在実行中の `the_content` フィルターの入れ子の段数を取得する。
 *
 * @return int
 */
function vk_blocks_page_content_get_the_content_depth() {
	global $wp_current_filter;
	return count( array_keys( (array) $wp_current_filter, 'the_content', true ) );
}

/**
 * Checks whether the text passed to `the_content` is the content of the post.
 * `the_content` also receives other text, such as a page shown by a widget without switching the post.
 * `the_content` に渡された文字列が、その投稿の本文かを判定する。
 * ウィジェットが投稿を切り替えずに別のページを出す場合など、`the_content` には他の文字列も渡される。
 *
 * @param mixed   $content Text passed to `the_content`.
 * @param WP_Post $post Post to compare with.
 * @return bool
 */
function vk_blocks_page_content_is_post_content( $content, $post ) {
	if ( ! is_string( $content ) ) {
		return false;
	}

	// Core replaces "]]>" before some of its `the_content` calls, so replace it on both sides.
	// コアは一部の `the_content` 呼び出しの前に「]]>」を置き換えるため、両方をそろえる。
	$content = str_replace( ']]>', ']]&gt;', $content );
	$stored  = str_replace( ']]>', ']]&gt;', $post->post_content );

	// Split the pages in the same way as `generate_postdata()`.
	// `generate_postdata()` と同じ手順でページに分ける。
	$pages = array( $stored );
	if ( str_contains( $stored, '<!--nextpage-->' ) ) {
		$joined = str_replace( array( "\n<!--nextpage-->\n", "\n<!--nextpage-->", "<!--nextpage-->\n" ), '<!--nextpage-->', $stored );
		$joined = str_replace( array( '<!-- wp:nextpage -->', '<!-- /wp:nextpage -->' ), '', $joined );
		$pages  = explode( '<!--nextpage-->', $joined );
	}

	// The whole content (REST API), and each page split at "more" in the same way as `get_the_content()`.
	// 本文全体（REST API）と、各ページを `get_the_content()` と同じ手順で more の前後に分けたもの。
	$parts = array( $stored );
	foreach ( $pages as $page ) {
		if ( ! preg_match( '/<!--more(.*?)?-->/', $page, $matches ) ) {
			$parts[] = $page;
			continue;
		}
		if ( has_block( 'more', $page ) ) {
			$page = preg_replace( '/<!-- \/?wp:more(.*?) -->/', '', $page );
		}
		$split = explode( $matches[0], $page, 2 );
		// On lists, `get_the_content()` balances the tags of the teaser, which rewrites markup such as "<br>".
		// 一覧では `get_the_content()` が more の前のタグを整えるため、「<br>」などの書き方が変わる。
		$parts = array_merge( $parts, $split, array( force_balance_tags( $split[0] ) ) );
	}

	// Core can append text such as page links, so compare the beginning.
	// コアがページ送りなどを後ろに足すことがあるため、先頭を比較する。
	foreach ( $parts as $part ) {
		if ( '' !== trim( $part ) && str_starts_with( $content, $part ) ) {
			return true;
		}
	}

	return false;
}

/**
 * Records the global post ID and the text of the current `the_content` pass.
 * A query loop inside the content changes the global post, so they are kept at the start of each pass.
 * 現在の `the_content` について、グローバル投稿の ID と渡された文字列を記録する。
 * 本文内のクエリーループはグローバル投稿を切り替えるため、処理の開始時点の値を保持する。
 *
 * @param mixed $content Text passed to `the_content`.
 * @return mixed
 */
function vk_blocks_page_content_track_the_content( $content ) {
	global $vk_blocks_page_content_the_content_records;

	// Drop records left by finished passes at this depth or deeper.
	// この段以降に残っている、終了済みの処理の記録を捨てる。
	$records   = array_slice( (array) $vk_blocks_page_content_the_content_records, 0, vk_blocks_page_content_get_the_content_depth() - 1 );
	$records[] = array(
		'post_id' => (int) get_the_ID(),
		'content' => $content,
	);

	$vk_blocks_page_content_the_content_records = $records;
	return $content;
}
add_filter( 'the_content', 'vk_blocks_page_content_track_the_content', PHP_INT_MIN );

/**
 * Get Page Content Private Alert Message
 *
 * @return string
 */
function vk_blocks_get_page_content_private_alert() {
	$alert  = __( "The Page Content block from VK Blocks version 1.95.0 onwards, non-public or password protected page's content can no longer be displayed.", 'vk-blocks' );
	$alert .= __( 'If you want to display non-public content in multiple locations, please create it as a Synced pattern(Reusable block) and place it in the desired locations instead of using Page Content block.', 'vk-blocks' );
	return $alert;
}

/**
 * Render Callback of Page Content Block
 *
 * @param array         $attributes attributes.
 * @param string        $content Block content.
 * @param WP_Block|null $block Block instance.
 * @return string
 */
function vk_blocks_page_content_render_callback( $attributes, $content = '', $block = null ) {
	global $vk_blocks_page_content_the_content_records;
	static $rendering_post_ids = array();

	$page_content_id = ! empty( $attributes['TargetPost'] ) ? $attributes['TargetPost'] : -1;
	$post            = get_post( $page_content_id );

	$is_rest_request = wp_is_serving_rest_request();

	// 投稿が存在し、公開されているか、またはパスワード保護されていないかを確認
	if ( ! $post || 'publish' !== $post->post_status || ! empty( $post->post_password ) ) {
		if ( is_admin() || $is_rest_request ) {
			return '<div class="alert alert-danger" style="padding:1.5rem;"><p class="text-center" style="font-weight:bold;">' . __( 'Post not found, not public, or password protected', 'vk-blocks' ) . '</p><p class="mb-0">' . vk_blocks_get_page_content_private_alert() . '</p></div>';
		} else {
			// Front Page
			return '';
		}
	}

	// 訪問者が閲覧できない投稿タイプの本文を、別のページから公開しない。
	// Do not expose content from an unviewable post type through another page.
	if ( ! vk_blocks_is_post_type_viewable( $post->post_type ) ) {
		if ( is_admin() || $is_rest_request ) {
			return '<div class="alert alert-danger" style="padding:1.5rem;"><p class="text-center" style="font-weight:bold;">' . esc_html__( 'This post type is not publicly viewable.', 'vk-blocks' ) . '</p><p class="mb-0">' . esc_html__( 'If you want to display non-public content in multiple locations, please create it as a Synced pattern(Reusable block) and place it in the desired locations instead of using Page Content block.', 'vk-blocks' ) . '</p></div>';
		}
		return '';
	}

	// `the_content` passes being processed, from the outermost one to the current one.
	// 処理中の `the_content`（いちばん外側の処理から現在の処理まで）。
	$records = array_slice( (array) $vk_blocks_page_content_the_content_records, 0, vk_blocks_page_content_get_the_content_depth() );

	// Check whether the content of the target page is being processed.
	// 指定先ページの本文を処理中かを調べる。
	$is_processing_target = false;
	foreach ( $records as $record ) {
		if ( $record['post_id'] === (int) $post->ID && vk_blocks_page_content_is_post_content( $record['content'], $post ) ) {
			$is_processing_target = true;
			break;
		}
	}

	// The REST context is the edited post only when the block renderer renders this block directly.
	// REST の context が編集中の投稿を指すのは、ブロックレンダラーがこのブロックを直接描画するときだけ。
	$rest_context_post_id = 0;
	if ( $is_rest_request && empty( $rendering_post_ids ) && empty( $records ) && $block instanceof WP_Block && ! empty( $block->context['postId'] ) ) {
		$rest_context_post_id = (int) $block->context['postId'];
	}

	if ( $is_processing_target || in_array( (int) $page_content_id, $rendering_post_ids, true ) || (int) $page_content_id === $rest_context_post_id ) {
		if ( is_admin() || $is_rest_request ) {
			$message = sprintf(
				/* translators: %1$s: page title */
				esc_html__( '"%1$s" cannot be displayed here because it would be displayed inside itself. Select a different page in the Page Content block.', 'vk-blocks' ),
				esc_html( get_the_title( $page_content_id ) )
			);
			return '<div class="alert alert-warning text-center">' . $message . '</div>';
		}
		return '';
	}
	// Keep the edited post too, so that a reference back to it is stopped.
	// 編集中の投稿へ戻る参照も止められるように、合わせて記録する。
	$previous_post_ids = $rendering_post_ids;
	if ( $rest_context_post_id ) {
		$rendering_post_ids[] = $rest_context_post_id;
	}
	$rendering_post_ids[] = (int) $page_content_id;
	try {
		$page_content = $post->post_content;
		vk_blocks_content_enqueue_scripts( $page_content );

		$vk_blocks_options = VK_Blocks_Options::get_options();
		if ( has_block( 'vk-blocks/faq2', $page_content ) || has_block( 'vk-blocks/faq', $page_content ) ) {
			if ( 'open' === $vk_blocks_options['new_faq_accordion'] ) {
				$page_content = str_replace( '[accordion_trigger_switch]', 'vk_faq-accordion vk_faq-accordion-open', $page_content );
			} elseif ( 'close' === $vk_blocks_options['new_faq_accordion'] ) {
				$page_content = str_replace( '[accordion_trigger_switch]', 'vk_faq-accordion vk_faq-accordion-close', $page_content );
			} else {
				$page_content = str_replace( '[accordion_trigger_switch]', '', $page_content );
			}
		}
		$page_content = str_replace( '[br-xs]', '<br class="vk_responsive-br vk_responsive-br-xs"/>', $page_content );
		$page_content = str_replace( '[br-sm]', '<br class="vk_responsive-br vk_responsive-br-sm"/>', $page_content );
		$page_content = str_replace( '[br-md]', '<br class="vk_responsive-br vk_responsive-br-md"/>', $page_content );
		$page_content = str_replace( '[br-lg]', '<br class="vk_responsive-br vk_responsive-br-lg"/>', $page_content );
		$page_content = str_replace( '[br-xl]', '<br class="vk_responsive-br vk_responsive-br-xl"/>', $page_content );
		$page_content = str_replace( '[br-xxl]', '<br class="vk_responsive-br vk_responsive-br-xxl"/>', $page_content );

		$classes   = '';
		$page_html = '';

		if ( -1 !== $page_content_id ) {
			$classes .= 'vk_pageContent';
			if ( isset( $attributes['TargetPost'] ) ) {
				$classes .= ' vk_pageContent-id-' . $page_content_id;
			}
			if ( isset( $attributes['vkb_hidden'] ) && $attributes['vkb_hidden'] ) {
				$classes .= ' vk_hidden';
			}
			if ( isset( $attributes['vkb_hidden_xxl'] ) && $attributes['vkb_hidden_xxl'] ) {
				$classes .= ' vk_hidden-xxl';
			}
			if ( isset( $attributes['vkb_hidden_xl_v2'] ) && $attributes['vkb_hidden_xl_v2'] ) {
				$classes .= ' vk_hidden-xl';
			}
			if ( isset( $attributes['vkb_hidden_lg'] ) && $attributes['vkb_hidden_lg'] ) {
				$classes .= ' vk_hidden-lg';
			}
			if ( isset( $attributes['vkb_hidden_md'] ) && $attributes['vkb_hidden_md'] ) {
				$classes .= ' vk_hidden-md';
			}
			if ( isset( $attributes['vkb_hidden_sm'] ) && $attributes['vkb_hidden_sm'] ) {
				$classes .= ' vk_hidden-sm';
			}
			if ( isset( $attributes['vkb_hidden_xs'] ) && $attributes['vkb_hidden_xs'] ) {
				$classes .= ' vk_hidden-xs';
			}
			if ( isset( $attributes['marginTop'] ) && $attributes['marginTop'] ) {
				// Strip characters that are invalid in a class name (characters that could lead to HTML/attribute injection) before concatenating.
				// class 名として不正な文字（HTML/属性への混入につながる文字）を除去してから連結する.
				$classes .= ' ' . preg_replace( '/[^A-Za-z0-9_\-\/ ]/', '', $attributes['marginTop'] );
			}
			if ( isset( $attributes['marginBottom'] ) && $attributes['marginBottom'] ) {
				// Strip invalid characters the same way as marginTop, before concatenating.
				// marginTop と同様に不正な文字を除去してから連結する.
				$classes .= ' ' . preg_replace( '/[^A-Za-z0-9_\-\/ ]/', '', $attributes['marginBottom'] );
			}

			$wrapper_attributes = get_block_wrapper_attributes( array( 'class' => $classes ) );

			$page_html .= '<div ' . $wrapper_attributes . '>';
			// Warning : 'vk_page_content' is old hook name that this line is old filter name fall back.
			$page_content = apply_filters( 'vk_page_content', $page_content ); //phpcs:ignore
			$page_html   .= apply_filters( 'vk_blocks_page_content', $page_content );
			$page_html   .= '</div>';

			if ( ! $is_rest_request ) {
				$url = get_edit_post_link( $page_content_id );
				if ( $url ) {
					$page_html .= '<a href="' . esc_url( $url ) . '" class="vk_pageContent_editBtn btn btn-outline-primary btn-sm veu_adminEdit" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Edit this area', 'vk-blocks' ) . '</a>';
				}
			}
		}

		return $page_html;
	} finally {
		$rendering_post_ids = $previous_post_ids;
	}
}


/**
 * Load Scripts
 *
 * @param string $page_content Contents.
 */
function vk_blocks_content_enqueue_scripts( $page_content ) {
	if ( has_block( 'vk-blocks/faq2', $page_content ) || has_block( 'vk-blocks/faq', $page_content ) ) {
		wp_enqueue_script( 'vk-blocks-faq2', VK_BLOCKS_DIR_URL . 'build/faq2.min.js', array(), VK_BLOCKS_VERSION, true );
	}
	if ( has_block( 'vk-blocks/animation', $page_content ) ) {
		wp_enqueue_script( 'vk-blocks-animation', VK_BLOCKS_DIR_URL . 'build/vk-animation.min.js', array(), VK_BLOCKS_VERSION, true );
	}
	if ( has_block( 'vk-blocks/slider', $page_content ) ) {
		wp_enqueue_style( 'vk-blocks-swiper', VK_BLOCKS_DIR_URL . 'build/swiper.min.css', array(), VK_BLOCKS_VERSION );
		wp_enqueue_script( 'vk-blocks-swiper', VK_BLOCKS_DIR_URL . 'build/swiper.min.js', array(), VK_BLOCKS_VERSION, true );
		wp_enqueue_script( 'vk-blocks-slider', VK_BLOCKS_DIR_URL . 'build/vk-slider.min.js', array( 'vk-blocks-swiper' ), VK_BLOCKS_VERSION, true );
		// 「実際のスライド数で表示」の aria-label テンプレートを渡す。
		// vk_blocks_localize_slider_actual_count_label() の定義・理由は
		// inc/vk-blocks/vk-blocks-functions.php を参照（#3080）。
		// Passes the "Show actual slide count" aria-label template. See
		// vk_blocks_localize_slider_actual_count_label() in
		// inc/vk-blocks/vk-blocks-functions.php for the definition and rationale (#3080).
		vk_blocks_localize_slider_actual_count_label( 'vk-blocks-slider' );
	}
}
add_action( 'wp_enqueue_scripts', 'vk_blocks_content_enqueue_scripts' );

// 非公開の投稿を参照して表示していないかのチェック
// Check if it is displaying content from non-public pages.
require_once plugin_dir_path( __FILE__ ) . 'class-vk-blocks-check-using-vk-page-content-block.php';
VK_Blocks_Check_Using_VK_Page_Content_Block::activate();
