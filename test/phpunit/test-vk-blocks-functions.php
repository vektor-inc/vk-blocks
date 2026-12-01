<?php
/**
 * Class VkBlocksFunctionsTest
 *
 * @package Vk_Blocks_Pro
 */

/**
 * Tests for standalone helper functions defined in
 * inc/vk-blocks/vk-blocks-functions.php.
 */
class VkBlocksFunctionsTest extends VK_UnitTestCase {

	/**
	 * テストで使うダミーのスクリプトハンドル名.
	 *
	 * @var string
	 */
	private $test_handle = 'vk-blocks-functions-test-handle';

	/**
	 * Tear down each test method.
	 */
	public function tearDown(): void {
		wp_deregister_script( $this->test_handle );
		parent::tearDown();
	}

	/**
	 * vk_blocks_localize_slider_actual_count_label() の回帰テスト（#3080, CodeRabbit指摘）。
	 *
	 * 対象ハンドルに、この関数とは無関係な inline data（`wp_scripts()->add_data()`
	 * で先に登録されたもの）が既に付いている状態でも、`actualCountLabel` を含む
	 * `vkBlocksSliderI18n` が正しく追加され、かつ既存の無関係なデータが失われ
	 * ないことを検証する。以前のガード実装は「ハンドルに何らかの data がある
	 * か」だけを見ていたため、この状況で誤ってスキップしてしまっていた
	 * （#3080, CodeRabbit指摘）。
	 *
	 * Regression test for vk_blocks_localize_slider_actual_count_label()
	 * (#3080, CodeRabbit feedback). Verifies that vkBlocksSliderI18n
	 * (containing actualCountLabel) is still correctly added — and the
	 * existing unrelated data is preserved — even when the target handle
	 * already carries inline data unrelated to this function (registered
	 * beforehand via `wp_scripts()->add_data()`). The previous guard only
	 * checked whether the handle had any data at all, so it wrongly skipped
	 * in this situation (#3080, CodeRabbit feedback).
	 */
	public function test_localize_slider_actual_count_label_preserves_unrelated_existing_inline_data() {
		wp_register_script( $this->test_handle, 'https://example.com/dummy.js', array(), '1.0', true );

		$unrelated_inline_data = 'var someUnrelatedThing = { foo: 1 };';
		wp_scripts()->add_data( $this->test_handle, 'data', $unrelated_inline_data );

		vk_blocks_localize_slider_actual_count_label( $this->test_handle );

		$data_after = wp_scripts()->get_data( $this->test_handle, 'data' );

		$this->assertStringContainsString( $unrelated_inline_data, $data_after, '無関係な既存の inline data が保持されていること' );
		$this->assertStringContainsString( 'var vkBlocksSliderI18n =', $data_after, 'vkBlocksSliderI18n オブジェクトが追加されていること' );
		$this->assertStringContainsString( 'actualCountLabel', $data_after, 'actualCountLabel キーが含まれていること' );
	}

	/**
	 * 二重呼び出し防止ガードの回帰テスト（#3080, CodeRabbit指摘）。
	 *
	 * 同じハンドルに対して vk_blocks_localize_slider_actual_count_label() を
	 * 2回呼んでも、vkBlocksSliderI18n の登録が重複しないことを直接検証する。
	 * wp_localize_script() は同じハンドルへ複数回呼ぶと（上書きではなく）
	 * 既存の inline data に追記するため、ガードが無いと同じ内容の
	 * <script>タグが重複出力されてしまう（CodeRabbit指摘）。
	 *
	 * Regression test for the double-call guard (#3080, CodeRabbit feedback).
	 * Directly verifies that calling
	 * vk_blocks_localize_slider_actual_count_label() twice for the same
	 * handle does not duplicate the vkBlocksSliderI18n registration.
	 * wp_localize_script() appends to (rather than overwrites) a handle's
	 * existing inline data when called more than once, so without this guard
	 * the same <script> tag content would be output twice (CodeRabbit
	 * feedback).
	 */
	public function test_localize_slider_actual_count_label_does_not_duplicate_on_second_call() {
		wp_register_script( $this->test_handle, 'https://example.com/dummy.js', array(), '1.0', true );

		vk_blocks_localize_slider_actual_count_label( $this->test_handle );
		vk_blocks_localize_slider_actual_count_label( $this->test_handle );

		$data_after  = wp_scripts()->get_data( $this->test_handle, 'data' );
		$occurrences = substr_count( $data_after, 'var vkBlocksSliderI18n =' );

		$this->assertSame( 1, $occurrences, 'vkBlocksSliderI18n の登録は2回呼んでも1回だけであること' );
	}

	/**
	 * vk_blocks_is_block_type_template_supported() のテスト。
	 * WordPress 7.2 以降（ベータ版・RC 版・開発版を含む）だけ true になることを確認する。
	 * 引数を省略した場合は、現在の WordPress のバージョン（$wp_version）で判定することも確認する。
	 * Gutenberg プラグインが有効で、ブロックの設定の template に対応する前の版（23.8.0-rc.1 より前）なら false になることも確認する。
	 *
	 * Tests vk_blocks_is_block_type_template_supported().
	 * Verifies that it returns true only on WordPress 7.2 or later (including beta, RC and development versions),
	 * and that the current WordPress version ($wp_version) is used when the argument is omitted.
	 * Also verifies that it returns false when an active Gutenberg plugin is older than the supporting version (23.8.0-rc.1).
	 */
	public function test_vk_blocks_is_block_type_template_supported() {
		global $wp_version;
		$original_wp_version = $wp_version;

		$test_cases = array(
			array(
				'test_condition_name' => '7.2 の正式版 => true',
				'conditions'          => array( 'version' => '7.2' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 の RC 版 => true',
				'conditions'          => array( 'version' => '7.2-RC2' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 のベータ版 => true',
				'conditions'          => array( 'version' => '7.2-beta5' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 の開発版（trunk） => true',
				'conditions'          => array( 'version' => '7.2-alpha-61234-src' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '境界値: 7.2-alpha => true',
				'conditions'          => array( 'version' => '7.2-alpha' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 より後のマイナー版 7.2.1 => true',
				'conditions'          => array( 'version' => '7.2.1' ),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.1 のマイナー版 7.1.5 => false',
				'conditions'          => array( 'version' => '7.1.5' ),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '7.1 の RC 版 => false',
				'conditions'          => array( 'version' => '7.1-RC1' ),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '動作要件の下限 6.6 => false',
				'conditions'          => array( 'version' => '6.6' ),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '引数なしで現在のバージョンが 7.2-RC2 の場合 => true',
				'conditions'          => array(
					'version'    => '',
					'wp_version' => '7.2-RC2',
				),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '引数なしで現在のバージョンが 7.1.5 の場合 => false',
				'conditions'          => array(
					'version'    => '',
					'wp_version' => '7.1.5',
				),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '7.2-RC2 で Gutenberg が 23.7.2（対応前の最後の版） => false',
				'conditions'          => array(
					'version'           => '7.2-RC2',
					'gutenberg_version' => '23.7.2',
				),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '境界値: 7.2-RC2 で Gutenberg が 23.8.0-rc.1（対応した最初の版） => true',
				'conditions'          => array(
					'version'           => '7.2-RC2',
					'gutenberg_version' => '23.8.0-rc.1',
				),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 で Gutenberg が 24.2.0 => true',
				'conditions'          => array(
					'version'           => '7.2',
					'gutenberg_version' => '24.2.0',
				),
				'expected'            => true,
			),
			array(
				'test_condition_name' => '7.2 のベータ版で Gutenberg が 22.0.0 => false',
				'conditions'          => array(
					'version'           => '7.2-beta5',
					'gutenberg_version' => '22.0.0',
				),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '7.1.5 で Gutenberg が 24.2.0（本体が 7.2 未満なら Gutenberg が新しくても） => false',
				'conditions'          => array(
					'version'           => '7.1.5',
					'gutenberg_version' => '24.2.0',
				),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '7.2 で Gutenberg のバージョンを渡さず、GUTENBERG_VERSION も無い場合 => true',
				'conditions'          => array(
					'version'           => '7.2',
					'gutenberg_version' => null,
				),
				'expected'            => true,
			),
		);

		foreach ( $test_cases as $case ) {
			// GUTENBERG_VERSION を読むケースは、Gutenberg プラグインが有効でない環境でだけ確かめる / Only check the case that reads GUTENBERG_VERSION when the Gutenberg plugin is not active.
			if ( array_key_exists( 'gutenberg_version', $case['conditions'] ) && null === $case['conditions']['gutenberg_version'] && defined( 'GUTENBERG_VERSION' ) ) {
				continue;
			}

			// 現在のバージョンを差し替える（引数なしのケースのみ） / Override the current version (only for cases without an argument).
			if ( isset( $case['conditions']['wp_version'] ) ) {
				$wp_version = $case['conditions']['wp_version'];
			}

			// Gutenberg のバージョンの指定が無いケースは、プラグインが有効でない（空）として渡す / Cases without a Gutenberg version are passed as no active plugin (empty).
			$gutenberg_version = array_key_exists( 'gutenberg_version', $case['conditions'] ) ? $case['conditions']['gutenberg_version'] : '';

			$actual = vk_blocks_is_block_type_template_supported( $case['conditions']['version'], $gutenberg_version );

			// 差し替えたバージョンを元に戻す / Restore the overridden version.
			$wp_version = $original_wp_version;

			$this->assertSame( $case['expected'], $actual, $case['test_condition_name'] );
		}
	}
}
