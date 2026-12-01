<?php
/**
 * VK Blocks - Faq Schema Manager
 *
 * @package vk-blocks
 */

/**
 * FAQ Schema Manager Class
 */
class VK_Blocks_Faq_Schema_Manager {

	/**
	 * 構造化データ
	 *
	 * @var array
	 */
	private static $data = array();

	/**
	 * FAQ ブロックのコンテンツを追加
	 *
	 * @param string $block_content ブロックのコンテンツ.
	 * @return void
	 */
	public static function add_content( $block_content ) {
			// 構造化データの追加
		if ( apply_filters( 'vk_blocks_output_faq_schema', true ) ) {
			$doc = new DOMDocument();
			libxml_use_internal_errors( true );

			// PHP 5.3 以前の互換性のためのチェック
			$options = 0;
			if ( defined( 'LIBXML_HTML_NOIMPLIED' ) ) {
				$options |= constant( 'LIBXML_HTML_NOIMPLIED' );
			}
			if ( defined( 'LIBXML_HTML_NODEFDTD' ) ) {
				$options |= constant( 'LIBXML_HTML_NODEFDTD' );
			}

			$doc->loadHTML( '<?xml encoding="utf-8" ?>' . $block_content, $options );

			$questions = $doc->getElementsByTagName( 'dt' );
			$answers   = $doc->getElementsByTagName( 'dd' );

			foreach ( $questions as $index => $question ) {
				// Turn the question and the answer into text for the structured data.
				// 質問と回答を、構造化データ用の文字列にする。
				$answer        = $answers->item( $index );
				$question_text = self::html_to_schema_text( $doc->saveHTML( $question ) );
				$answer_text   = null !== $answer ? self::html_to_schema_text( $doc->saveHTML( $answer ) ) : '';

				self::$data[] = array(
					'@type'          => 'Question',
					'name'           => $question_text,
					'acceptedAnswer' => array(
						'@type' => 'Answer',
						'text'  => $answer_text,
					),
				);
			}
		}
	}

	/**
	 * Turn an HTML fragment of a question or an answer into text for the structured data.
	 * 質問・回答の HTML の断片を、構造化データ用の文字列にする。
	 *
	 * Removes the tags, turns character references back into characters, and joins the lines into one.
	 * タグを除き、文字参照を元の文字に戻して、1 行にまとめる。
	 * The result is not escaped for HTML, so output it only through output_schema().
	 * 戻り値は HTML 用に安全化していないため、output_schema() を通してだけ出力すること。
	 *
	 * @param string $html HTML fragment taken out with DOMDocument::saveHTML(). DOMDocument::saveHTML() で取り出した HTML の断片.
	 * @return string Text for the structured data. 構造化データ用の文字列.
	 */
	private static function html_to_schema_text( $html ) {
		// Turn character references (such as &amp; made on saving) back into characters, so they do not reach search engines as references.
		// Remove the tags before decoding (the other way round, a < > written as references would also be removed as a tag).
		// 文字参照（保存時にできる &amp; など）のまま検索エンジンに伝わらないよう、元の文字に戻す。
		// タグを除いてから戻すこと（逆にすると、文字参照で書かれた < > までタグとして消える）。
		$text = html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );

		// Join the lines into one.
		// 改行を除いて 1 行にまとめる。
		return trim( preg_replace( "/\r|\n|\r\n|\n\n/", '', $text ) );
	}

	/**
	 * 初期化
	 *
	 * @return void
	 */
	public static function init() {
		add_action( 'wp_footer', array( __CLASS__, 'output_schema' ) );
	}

	/**
	 * 構造化データの出力
	 *
	 * @return void
	 */
	public static function output_schema() {
		$schema_graph = array();

		if ( ! empty( self::$data ) && apply_filters( 'vk_blocks_output_faq_schema', true ) ) {
			$faq_schema     = array(
				'@type'      => 'FAQPage',
				'mainEntity' => self::$data,
			);
			$schema_graph[] = $faq_schema;
		}

		$schema_graph = apply_filters( 'vk_blocks_additional_schema_graph', $schema_graph );

		if ( ! empty( $schema_graph ) ) {
			if ( count( $schema_graph ) > 1 ) {
				$schema_output = array(
					'@context' => 'https://schema.org',
					'@graph'   => $schema_graph,
				);
			} else {
				$schema_output = array(
					'@context' => 'https://schema.org',
				) + $schema_graph[0];  // 配列の最初の要素を直接結合
			}

			// PHP 5.3 以前の互換性のためのチェック
			$json_options = 0;
			if ( defined( 'JSON_UNESCAPED_UNICODE' ) ) {
				$json_options |= constant( 'JSON_UNESCAPED_UNICODE' );
			}
			if ( defined( 'JSON_UNESCAPED_SLASHES' ) ) {
				$json_options |= constant( 'JSON_UNESCAPED_SLASHES' );
			}
			// Do not remove JSON_HEX_TAG. It turns < and > into \u003C and \u003E, so a </script> or <!-- in a value cannot close or break the script element.
			// JSON_HEX_TAG を外さないこと。< と > を \u003C・\u003E にして、値の中の </script> や <!-- で script 要素が閉じたり壊れたりするのを防いでいる。
			$json_options |= JSON_HEX_TAG;

			echo '<script type="application/ld+json">' . wp_json_encode( $schema_output, $json_options ) . '</script>';
		}
	}
}
