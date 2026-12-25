<?php
/**
 * Fixes for style escaping during post saves. / 投稿保存時のスタイルエスケープを修正します。
 *
 * @package vk-blocks
 */

/**
 * Class VK_Blocks_Fix_Gt_Style_Errors_Test / クラス VK_Blocks_Fix_Gt_Style_Errors_Test
 */
class VK_Blocks_Fix_Gt_Style_Errors_Test extends VK_UnitTestCase {

	/**
	 * Keeps post content when a regular expression fails. / 正規表現が失敗した場合も投稿本文を保持します。
	 */
	public function test_vk_blocks_fix_gt_style_errors() {
		$original_backtrack_limit = ini_get( 'pcre.backtrack_limit' );

		try {
			$cases = array(
				array(
					'test_condition_name' => '通常のブロック内ではスタイルの &gt; が > に置換される',
					'content'             => '<!-- wp:vk-blocks/test --><style>.test{width:1&gt;2}</style><!-- /wp:vk-blocks/test -->',
					'expected'            => '<!-- wp:vk-blocks/test --><style>.test{width:1>2}</style><!-- /wp:vk-blocks/test -->',
					'backtrack_limit'     => null,
				),
				array(
					'test_condition_name' => 'vk-blocks 以外のブロックだけの本文では、スタイルの &gt; は置換されない',
					'content'             => '<!-- wp:html --><style>.test{width:1&gt;2}</style><!-- /wp:html -->',
					'expected'            => '<!-- wp:html --><style>.test{width:1&gt;2}</style><!-- /wp:html -->',
					'backtrack_limit'     => null,
				),
				array(
					'test_condition_name' => '内側の正規表現だけが失敗しても、そのブロックは置換前のまま残る',
					'content'             => '<!-- wp:vk-blocks/test --><style>.test{width:1&gt;2}</style>' . str_repeat( 'a', 5000 ) . '<!-- /wp:vk-blocks/test -->',
					'expected'            => '<!-- wp:vk-blocks/test --><style>.test{width:1&gt;2}</style>' . str_repeat( 'a', 5000 ) . '<!-- /wp:vk-blocks/test -->',
					'backtrack_limit'     => '1000',
				),
				array(
					'test_condition_name' => '外側の正規表現が失敗しても保存前の本文が残る',
					'content'             => '<!-- wp:vk-blocks/test --><style>.test{content:"' . str_repeat( 'a', 200 ) . '&gt;"}</style><!-- /wp:vk-blocks/test -->',
					'expected'            => '<!-- wp:vk-blocks/test --><style>.test{content:"' . str_repeat( 'a', 200 ) . '&gt;"}</style><!-- /wp:vk-blocks/test -->',
					'backtrack_limit'     => '1',
				),
			);

			foreach ( $cases as $case ) {
				if ( null !== $case['backtrack_limit'] ) {
					// phpcs:ignore WordPress.PHP.IniSet.Risky -- Limit PCRE work to reproduce and verify graceful failure. / PCRE の処理量を制限し、安全な失敗処理を再現・検証します。
					ini_set( 'pcre.backtrack_limit', $case['backtrack_limit'] );
				}

				$data   = array( 'post_content' => $case['content'] );
				$actual = vk_blocks_fix_gt_style_errors( $data );

				$this->assertSame( $case['expected'], $actual['post_content'], $case['test_condition_name'] );
			}
		} finally {
			// phpcs:ignore WordPress.PHP.IniSet.Risky -- Restore the value changed for this test. / このテストで変更した値を元に戻します。
			ini_set( 'pcre.backtrack_limit', $original_backtrack_limit );
		}
	}
}
