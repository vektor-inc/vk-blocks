<?php
/**
 * Adds aria-label to FAQ questions and answers.
 * FAQ の質問・回答への aria-label 付与。
 *
 * The translated aria-label is not written into the saved content (a translation in a static
 * block's saved content becomes a block validation error when the language or the translation
 * changes), so it is added at render time. An aria-label left in old posts is overwritten.
 *
 * aria-label の訳文は保存内容に書かない（静的ブロックの保存内容に訳文があると、言語や翻訳が
 * 変わったときにブロック検証エラーになる）ため、描画時に付ける。古い投稿に残っている
 * aria-label は現在の訳文で上書きする。
 *
 * @package vk-blocks
 */

// Do not load directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Adds aria-label to the first element that has the given tag name and class.
 * 指定したタグ名とクラスを持つ最初の要素に aria-label を付ける。
 *
 * Each block's own element comes before any dl / dt / dd placed inside it, so only the first
 * match is used. The search moves forward only, so pass $targets in markup order.
 * set_attribute() escapes the value, so the caller must not escape it.
 *
 * 各ブロック自身の要素は、中に入れた dl / dt / dd より前に現れるため、最初の一致だけを対象にする。
 * 対象は文書の先頭から順に探すため、$targets はマークアップに現れる順で渡すこと。
 * 属性値は set_attribute() がエスケープするので、呼び出し側でエスケープしない。
 *
 * @param string $content Block markup. ブロックのマークアップ.
 * @param array  $targets List of array( tag name, class name, label ). array( タグ名, クラス名, ラベル ) の配列.
 * @return string Markup with aria-label. aria-label を付けたマークアップ.
 */
function vk_blocks_set_faq_aria_labels( $content, $targets ) {
	$processor = new WP_HTML_Tag_Processor( $content );

	foreach ( $targets as list( $tag_name, $class_name, $label ) ) {
		$query = array(
			'tag_name'   => $tag_name,
			'class_name' => $class_name,
		);
		if ( $processor->next_tag( $query ) ) {
			$processor->set_attribute( 'aria-label', $label );
		}
	}

	return $processor->get_updated_html();
}

/**
 * Adds aria-label to the dt of the FAQ question block (vk-blocks/faq2-q).
 * FAQ の質問ブロック（vk-blocks/faq2-q）の dt に aria-label を付ける。
 *
 * @param string $content Block markup. ブロックのマークアップ.
 * @return string Markup with aria-label. aria-label を付けたマークアップ.
 */
function vk_blocks_add_faq_question_label( $content ) {
	return vk_blocks_set_faq_aria_labels(
		$content,
		array( array( 'DT', 'vk_faq_title', __( 'Question', 'vk-blocks' ) ) )
	);
}
add_filter( 'render_block_vk-blocks/faq2-q', 'vk_blocks_add_faq_question_label' );

/**
 * Adds aria-label to the dd of the FAQ answer block (vk-blocks/faq2-a).
 * FAQ の回答ブロック（vk-blocks/faq2-a）の dd に aria-label を付ける。
 *
 * @param string $content Block markup. ブロックのマークアップ.
 * @return string Markup with aria-label. aria-label を付けたマークアップ.
 */
function vk_blocks_add_faq_answer_label( $content ) {
	return vk_blocks_set_faq_aria_labels(
		$content,
		array( array( 'DD', 'vk_faq_content', __( 'Answer', 'vk-blocks' ) ) )
	);
}
add_filter( 'render_block_vk-blocks/faq2-a', 'vk_blocks_add_faq_answer_label' );

/**
 * Adds aria-label to the dt and dd of the classic FAQ block (vk-blocks/faq).
 * 旧 FAQ ブロック（vk-blocks/faq）の dt と dd に aria-label を付ける。
 *
 * @param string $content Block markup. ブロックのマークアップ.
 * @return string Markup with aria-label. aria-label を付けたマークアップ.
 */
function vk_blocks_add_faq_classic_labels( $content ) {
	return vk_blocks_set_faq_aria_labels(
		$content,
		array(
			array( 'DT', 'vk_faq_title', __( 'Question', 'vk-blocks' ) ),
			array( 'DD', 'vk_faq_content', __( 'Answer', 'vk-blocks' ) ),
		)
	);
}
add_filter( 'render_block_vk-blocks/faq', 'vk_blocks_add_faq_classic_labels' );
