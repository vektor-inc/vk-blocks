<?php
/**
 * Class VK_Blocks_Faq_Aria_Label_Test
 *
 * Tests for adding the FAQ aria-label at render time (#3448).
 * FAQ の aria-label を描画時に付ける処理（#3448）のテスト。
 *
 * @package vektor-inc/vk-blocks-pro
 */

/**
 * FAQ aria-label test case.
 */
class VK_Blocks_Faq_Aria_Label_Test extends VK_UnitTestCase {

	/**
	 * Schema data held before the test.
	 * テスト前に溜まっていた構造化データ。
	 *
	 * @var array
	 */
	private $original_data = array();

	/**
	 * Keeps the schema data and empties it.
	 * 構造化データを退避して空にする。
	 *
	 * @return void
	 */
	public function set_up() {
		parent::set_up();
		$this->original_data = $this->get_data_property()->getValue();
		$this->get_data_property()->setValue( null, array() );
	}

	/**
	 * Restores the schema data.
	 * 構造化データを元に戻す。
	 *
	 * @return void
	 */
	public function tear_down() {
		$this->get_data_property()->setValue( null, $this->original_data );
		parent::tear_down();
	}

	/**
	 * Gets the private static property holding the schema data.
	 * 構造化データを持つ private static のプロパティを取得する。
	 *
	 * @return ReflectionProperty プロパティ.
	 */
	private function get_data_property() {
		$property = new ReflectionProperty( 'VK_Blocks_Faq_Schema_Manager', 'data' );
		// Needed to access a private property before PHP 8.1.
		// PHP 8.1 未満で private のプロパティを読み書きするために必要。
		if ( PHP_VERSION_ID < 80100 ) {
			$property->setAccessible( true );
		}
		return $property;
	}

	/**
	 * Test vk_blocks_add_faq_question_label().
	 * vk_blocks_add_faq_question_label() のテスト。
	 *
	 * @return void
	 */
	public function test_vk_blocks_add_faq_question_label() {
		$test_cases = array(
			array(
				'test_condition_name' => 'aria-label の無い dt => 訳語を付ける',
				'content'             => '<dt class="wp-block-vk-blocks-faq2-q vk_faq_title"><p>Q</p></dt>',
				'expected'            => '<dt aria-label="Question" class="wp-block-vk-blocks-faq2-q vk_faq_title"><p>Q</p></dt>',
			),
			array(
				'test_condition_name' => '別の言語の aria-label を持つ dt => 現在の訳語で上書き',
				'content'             => '<dt class="vk_faq_title" aria-label="質問"><p>Q</p></dt>',
				'expected'            => '<dt class="vk_faq_title" aria-label="Question"><p>Q</p></dt>',
			),
			array(
				'test_condition_name' => '中に利用者の dl と入れ子の FAQ がある => 自身の dt だけに付ける',
				'content'             => '<dt class="vk_faq_title"><dl><dt>用語</dt><dd>説明</dd></dl><dl><dt class="vk_faq_title">入れ子</dt></dl></dt>',
				'expected'            => '<dt aria-label="Question" class="vk_faq_title"><dl><dt>用語</dt><dd>説明</dd></dl><dl><dt class="vk_faq_title">入れ子</dt></dl></dt>',
			),
			array(
				'test_condition_name' => '対象の dt が無い => 何も変えない',
				'content'             => '<dl><dt>用語</dt></dl>',
				'expected'            => '<dl><dt>用語</dt></dl>',
			),
			array(
				'test_condition_name' => '空文字 => 空文字',
				'content'             => '',
				'expected'            => '',
			),
		);

		foreach ( $test_cases as $case ) {
			$this->assertSame( $case['expected'], vk_blocks_add_faq_question_label( $case['content'] ), $case['test_condition_name'] );
		}
	}

	/**
	 * Test vk_blocks_add_faq_answer_label().
	 * vk_blocks_add_faq_answer_label() のテスト。
	 *
	 * @return void
	 */
	public function test_vk_blocks_add_faq_answer_label() {
		$test_cases = array(
			array(
				'test_condition_name' => 'aria-label の無い dd => 訳語を付ける',
				'content'             => '<dd class="vk_faq_content"><p>A</p></dd>',
				'expected'            => '<dd aria-label="Answer" class="vk_faq_content"><p>A</p></dd>',
			),
			array(
				'test_condition_name' => '別の言語の aria-label を持つ dd => 現在の訳語で上書き',
				'content'             => '<dd class="vk_faq_content" aria-label="回答"><p>A</p></dd>',
				'expected'            => '<dd class="vk_faq_content" aria-label="Answer"><p>A</p></dd>',
			),
			array(
				'test_condition_name' => '中に利用者の dl がある => 自身の dd だけに付ける',
				'content'             => '<dd class="vk_faq_content"><dl><dt>用語</dt><dd>説明</dd></dl></dd>',
				'expected'            => '<dd aria-label="Answer" class="vk_faq_content"><dl><dt>用語</dt><dd>説明</dd></dl></dd>',
			),
			array(
				'test_condition_name' => '対象の dd が無い => 何も変えない',
				'content'             => '<dl><dd>説明</dd></dl>',
				'expected'            => '<dl><dd>説明</dd></dl>',
			),
		);

		foreach ( $test_cases as $case ) {
			$this->assertSame( $case['expected'], vk_blocks_add_faq_answer_label( $case['content'] ), $case['test_condition_name'] );
		}
	}

	/**
	 * Test vk_blocks_add_faq_classic_labels().
	 * vk_blocks_add_faq_classic_labels() のテスト。
	 *
	 * @return void
	 */
	public function test_vk_blocks_add_faq_classic_labels() {
		$test_cases = array(
			array(
				'test_condition_name' => 'aria-label の無い旧投稿 => dt と dd に訳語を付ける',
				'content'             => '<dl class="vk_faq"><dt class="vk_faq_title">Q</dt><dd class="vk_faq_content">A</dd></dl>',
				'expected'            => '<dl class="vk_faq"><dt aria-label="Question" class="vk_faq_title">Q</dt><dd aria-label="Answer" class="vk_faq_content">A</dd></dl>',
			),
			array(
				'test_condition_name' => '別の言語の aria-label => 現在の訳語で上書き',
				'content'             => '<dl class="vk_faq"><dt class="vk_faq_title" aria-label="質問">Q</dt><dd class="vk_faq_content" aria-label="回答">A</dd></dl>',
				'expected'            => '<dl class="vk_faq"><dt class="vk_faq_title" aria-label="Question">Q</dt><dd class="vk_faq_content" aria-label="Answer">A</dd></dl>',
			),
			array(
				'test_condition_name' => '回答の中に利用者の dl と入れ子の FAQ がある => 自身の dt / dd だけに付ける',
				'content'             => '<dl class="vk_faq"><dt class="vk_faq_title">Q</dt><dd class="vk_faq_content"><dl><dt>用語</dt><dd>説明</dd></dl><dl><dt class="vk_faq_title">q</dt><dd class="vk_faq_content">a</dd></dl></dd></dl>',
				'expected'            => '<dl class="vk_faq"><dt aria-label="Question" class="vk_faq_title">Q</dt><dd aria-label="Answer" class="vk_faq_content"><dl><dt>用語</dt><dd>説明</dd></dl><dl><dt class="vk_faq_title">q</dt><dd class="vk_faq_content">a</dd></dl></dd></dl>',
			),
			array(
				'test_condition_name' => '対象の dt / dd が無い => 何も変えない',
				'content'             => '<p>text</p>',
				'expected'            => '<p>text</p>',
			),
		);

		foreach ( $test_cases as $case ) {
			$this->assertSame( $case['expected'], vk_blocks_add_faq_classic_labels( $case['content'] ), $case['test_condition_name'] );
		}

		// Translations are escaped only once. The free build uses the vk-blocks text domain.
		// 訳文が二重エスケープされずに属性へ入る。無料版のテキストドメインは vk-blocks。
		$filter = function ( $translation, $text, $domain ) {
			if ( in_array( $domain, array( 'vk-blocks-pro', 'vk-blocks' ), true ) && in_array( $text, array( 'Question', 'Answer' ), true ) ) {
				return $text . ' & "<x>"';
			}
			return $translation;
		};
		add_filter( 'gettext', $filter, 10, 3 );
		$actual = vk_blocks_add_faq_classic_labels( '<dl><dt class="vk_faq_title">Q</dt><dd class="vk_faq_content">A</dd></dl>' );
		remove_filter( 'gettext', $filter, 10 );

		$this->assertSame( '<dl><dt aria-label="Question &amp; &quot;&lt;x&gt;&quot;" class="vk_faq_title">Q</dt><dd aria-label="Answer &amp; &quot;&lt;x&gt;&quot;" class="vk_faq_content">A</dd></dl>', $actual, '訳文に記号がある => 1 回だけエスケープする' );
	}

	/**
	 * Verifies rendering through do_blocks() and that the schema data does not change.
	 * do_blocks() を通した描画と、構造化データが変わらないことを確認する。
	 *
	 * @return void
	 */
	public function test_do_blocks() {
		$new_faq = '<!-- wp:vk-blocks/faq2 -->
<div class="wp-block-vk-blocks-faq2 vk_faq  [accordion_trigger_switch]"><dl class="vk_faq-body"><!-- wp:vk-blocks/faq2-q -->
<dt class="wp-block-vk-blocks-faq2-q vk_faq_title"><!-- wp:paragraph -->
<p>質問文</p>
<!-- /wp:paragraph --></dt>
<!-- /wp:vk-blocks/faq2-q -->
<!-- wp:vk-blocks/faq2-a -->
<dd class="wp-block-vk-blocks-faq2-a vk_faq_content" aria-label="回答"><!-- wp:html -->
<dl><dt>用語</dt><dd>説明</dd></dl>
<!-- /wp:html --></dd>
<!-- /wp:vk-blocks/faq2-a --></dl></div>
<!-- /wp:vk-blocks/faq2 -->';

		$actual = do_blocks( $new_faq );

		$this->assertStringContainsString( '<dt aria-label="Question" class="wp-block-vk-blocks-faq2-q vk_faq_title">', $actual );
		$this->assertStringContainsString( '<dd class="wp-block-vk-blocks-faq2-a vk_faq_content" aria-label="Answer">', $actual );
		$this->assertStringContainsString( '<dl><dt>用語</dt><dd>説明</dd></dl>', $actual );
		$this->assertSame( 2, substr_count( $actual, 'aria-label=' ) );

		// The schema data matches what is collected from markup without labels.
		// 構造化データは、ラベルの無いマークアップから集めた内容と同じになる。
		$with_labels = $this->get_data_property()->getValue();
		$this->get_data_property()->setValue( null, array() );
		VK_Blocks_Faq_Schema_Manager::add_content( '<dl><dt><p>質問文</p></dt><dd><dl><dt>用語</dt><dd>説明</dd></dl></dd></dl>' );
		$without_labels = $this->get_data_property()->getValue();
		$this->assertSame( $without_labels[0]['name'], $with_labels[0]['name'] );
		$this->assertSame( $without_labels[0]['acceptedAnswer']['text'], $with_labels[0]['acceptedAnswer']['text'] );
		$this->assertCount( count( $without_labels ), $with_labels );

		$classic = do_blocks(
			'<!-- wp:vk-blocks/faq -->
<dl class="wp-block-vk-blocks-faq vk_faq [accordion_trigger_switch]"><dt class="vk_faq_title">Q</dt><dd class="vk_faq_content"><!-- wp:paragraph -->
<p>A</p>
<!-- /wp:paragraph --></dd></dl>
<!-- /wp:vk-blocks/faq -->'
		);
		$this->assertStringContainsString( '<dt aria-label="Question" class="vk_faq_title">Q</dt>', $classic );
		$this->assertStringContainsString( '<dd aria-label="Answer" class="vk_faq_content">', $classic );
	}
}
