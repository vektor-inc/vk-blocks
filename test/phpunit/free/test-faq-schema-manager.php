<?php
/**
 * Class FaqSchemaManegerTest
 *
 * @package Vk_Blocks_Pro
 */

/**
 * Faq Schema Manager test case.
 */
class FaqSchemaManegerTest extends VK_UnitTestCase {

	/**
	 * Schema data held before the test, restored in tear_down().
	 * テスト前に溜まっていた構造化データ（tear_down() で元に戻す）。
	 *
	 * @var array
	 */
	private $original_data = array();

	/**
	 * Keep the schema data collected before the test.
	 * テスト前に溜まっていた構造化データを退避する。
	 *
	 * @return void
	 */
	public function set_up() {
		parent::set_up();
		$this->original_data = $this->get_data_property()->getValue();
	}

	/**
	 * Restore the schema data collected before the test.
	 * テスト前に溜まっていた構造化データに戻す。
	 *
	 * @return void
	 */
	public function tear_down() {
		$this->get_data_property()->setValue( null, $this->original_data );
		parent::tear_down();
	}

	/**
	 * Get the private static property that holds the schema data.
	 * 構造化データを持つ private static のプロパティを取得する。
	 *
	 * @return ReflectionProperty The property. プロパティ.
	 */
	private function get_data_property() {
		$property = new ReflectionProperty( 'VK_Blocks_Faq_Schema_Manager', 'data' );
		// Needed to read and write a private property before PHP 8.1 (a no-op since 8.1 and deprecated in 8.5).
		// PHP 8.1 未満で private のプロパティを読み書きするために必要（8.1 以降は何もせず、8.5 で非推奨）。
		if ( PHP_VERSION_ID < 80100 ) {
			$property->setAccessible( true );
		}
		return $property;
	}

	/**
	 * Build the saved HTML of a FAQ block (vk-blocks/faq).
	 * FAQ ブロック（vk-blocks/faq）の保存 HTML を組み立てる。
	 *
	 * @param string $question Question as written in the saved HTML. 保存 HTML 上の質問.
	 * @param string $answer   Answer as written in the saved HTML. 保存 HTML 上の回答.
	 * @return string Block markup. ブロックのマークアップ.
	 */
	private function faq_block( $question, $answer ) {
		return '<!-- wp:vk-blocks/faq -->
<dl class="wp-block-vk-blocks-faq vk_faq [accordion_trigger_switch]"><dt class="vk_faq_title" aria-label="質問">' . $question . '</dt><dd class="vk_faq_content" aria-label="回答"><!-- wp:paragraph -->
<p>' . $answer . '</p>
<!-- /wp:paragraph --></dd></dl>
<!-- /wp:vk-blocks/faq -->';
	}

	/**
	 * Build the saved HTML of a New FAQ block (vk-blocks/faq2).
	 * 新 FAQ ブロック（vk-blocks/faq2）の保存 HTML を組み立てる。
	 *
	 * @param string $question Question as written in the saved HTML. 保存 HTML 上の質問.
	 * @param string $answer   Answer as written in the saved HTML. 保存 HTML 上の回答.
	 * @return string Block markup. ブロックのマークアップ.
	 */
	private function faq2_block( $question, $answer ) {
		return '<!-- wp:vk-blocks/faq2 -->
<div class="wp-block-vk-blocks-faq2 vk_faq  [accordion_trigger_switch]"><div class="vk_faq-header"></div><dl class="vk_faq-body"><!-- wp:vk-blocks/faq2-q -->
<dt class="wp-block-vk-blocks-faq2-q vk_faq_title" aria-label="質問"><!-- wp:paragraph -->
<p>' . $question . '</p>
<!-- /wp:paragraph --></dt>
<!-- /wp:vk-blocks/faq2-q -->

<!-- wp:vk-blocks/faq2-a -->
<dd class="wp-block-vk-blocks-faq2-a vk_faq_content" aria-label="回答"><!-- wp:paragraph -->
<p>' . $answer . '</p>
<!-- /wp:paragraph --></dd>
<!-- /wp:vk-blocks/faq2-a --></dl><div class="vk_faq-footer"></div></div>
<!-- /wp:vk-blocks/faq2 -->';
	}

	/**
	 * Test VK_Blocks_Faq_Schema_Manager::output_schema() with the data collected by add_content().
	 * add_content() で集めたデータを VK_Blocks_Faq_Schema_Manager::output_schema() で出力するテスト。
	 *
	 * The questions and answers are given as written in the saved HTML (& is saved as &amp;, < as &lt;).
	 * 質問と回答は保存 HTML 上の表記で渡す（& は &amp;、< は &lt; で保存されている）。
	 *
	 * @return void
	 */
	public function test_output_schema() {
		$test_cases = array(
			array(
				'test_condition_name' => 'FAQ と新 FAQ（ああああ / いいいいい）=> 2 件の質問と回答がそのまま出る',
				'block_content'       => $this->faq_block( 'ああああ', 'いいいいい' ) . "\n\n" . $this->faq2_block( 'あああ', 'いいいいい' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"ああああ","acceptedAnswer":{"@type":"Answer","text":"いいいいい"}},{"@type":"Question","name":"あああ","acceptedAnswer":{"@type":"Answer","text":"いいいいい"}}]}</script>',
			),
			array(
				'test_condition_name' => 'FAQ で質問 Q &amp; A・回答 Tom &amp; Jerry => & に戻して Q & A・Tom & Jerry で出る',
				'block_content'       => $this->faq_block( 'Q &amp; A', 'Tom &amp; Jerry' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q & A","acceptedAnswer":{"@type":"Answer","text":"Tom & Jerry"}}]}</script>',
			),
			array(
				'test_condition_name' => '新 FAQ で質問 Q &amp; A・回答 Tom &amp; Jerry => & に戻して Q & A・Tom & Jerry で出る',
				'block_content'       => $this->faq2_block( 'Q &amp; A', 'Tom &amp; Jerry' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q & A","acceptedAnswer":{"@type":"Answer","text":"Tom & Jerry"}}]}</script>',
			),
			array(
				'test_condition_name' => '新 FAQ で回答 5 &lt; 6 => < が欠けずに 5 \u003C 6 で出る（JSON として読むと 5 < 6）',
				'block_content'       => $this->faq2_block( '比較', '5 &lt; 6' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"比較","acceptedAnswer":{"@type":"Answer","text":"5 \u003C 6"}}]}</script>',
			),
			array(
				'test_condition_name' => 'FAQ で質問 Math x&lt;5・回答 x&lt;5 &amp;&amp; y&gt;3 => < > & が欠けずに出る（JSON として読むと Math x<5・x<5 && y>3）',
				'block_content'       => $this->faq_block( 'Math x&lt;5', 'x&lt;5 &amp;&amp; y&gt;3' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Math x\u003C5","acceptedAnswer":{"@type":"Answer","text":"x\u003C5 && y\u003E3"}}]}</script>',
			),
			array(
				'test_condition_name' => '新 FAQ で回答に &lt;/script&gt; を含む => < > を \u003C \u003E で出し、script 要素が途中で閉じない',
				'block_content'       => $this->faq2_block( '危険な文字列', '&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"危険な文字列","acceptedAnswer":{"@type":"Answer","text":"\u003C/script\u003E\u003Cscript\u003Ealert(1)\u003C/script\u003E"}}]}</script>',
			),
			array(
				'test_condition_name' => '新 FAQ で回答に文字参照そのもの（画面に &amp; と表示する &amp;amp;）=> 1 回だけ戻して &amp; で出る',
				'block_content'       => $this->faq2_block( '文字参照の書き方', '&amp;amp; と書く' ),
				'expected'            => '<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"文字参照の書き方","acceptedAnswer":{"@type":"Answer","text":"&amp; と書く"}}]}</script>',
			),
			array(
				'test_condition_name'     => 'vk_blocks_additional_schema_graph で足したスキーマの値に </script> を含む => @graph で出し、< > を \u003C \u003E にして script 要素が途中で閉じない',
				'block_content'           => $this->faq_block( 'Q &amp; A', 'Tom &amp; Jerry' ),
				'additional_schema_graph' => array(
					array(
						'@type' => 'Organization',
						'name'  => '</script>A & B',
					),
				),
				'expected'                => '<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Q & A","acceptedAnswer":{"@type":"Answer","text":"Tom & Jerry"}}]},{"@type":"Organization","name":"\u003C/script\u003EA & B"}]}</script>',
			),
		);

		foreach ( $test_cases as $case ) {
			// Empty the data collected by the previous case, since add_content() keeps adding to it.
			// add_content() は呼ぶたびに追記するため、前のケースで溜まったデータを空にする。
			$this->get_data_property()->setValue( null, array() );

			// Add the schema given through the filter, if any.
			// フィルターで足すスキーマがあれば追加する。
			$add_schema_graph = null;
			if ( ! empty( $case['additional_schema_graph'] ) ) {
				$additional_schema_graph = $case['additional_schema_graph'];
				$add_schema_graph        = function ( $schema_graph ) use ( $additional_schema_graph ) {
					return array_merge( $schema_graph, $additional_schema_graph );
				};
				add_filter( 'vk_blocks_additional_schema_graph', $add_schema_graph );
			}

			// Collect the questions and answers, then output the JSON-LD.
			// 質問と回答を集めて、JSON-LD を出力する。
			VK_Blocks_Faq_Schema_Manager::add_content( $case['block_content'] );
			ob_start();
			VK_Blocks_Faq_Schema_Manager::output_schema();
			$actual = ob_get_clean();

			if ( null !== $add_schema_graph ) {
				remove_filter( 'vk_blocks_additional_schema_graph', $add_schema_graph );
			}

			$this->assertSame( $case['expected'], $actual, $case['test_condition_name'] );
		}
	}
}
