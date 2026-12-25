<?php
/**
 * Swiper integration tests.
 * Swiper の組み込みテスト。
 *
 * @package vektor-inc/vk-blocks-pro
 */

use VektorInc\VK_Swiper\SwiperRegistry;

/**
 * Tests the product integration with the shared registry.
 * 共有レジストリへの製品の組み込みを検証する。
 */
class VK_Blocks_Vk_Swiper_Test extends VK_UnitTestCase {

	/**
	 * Verify the bundled candidate and compatible asset handles.
	 * 同梱候補と互換性のあるアセットハンドルを確認する。
	 *
	 * @return void
	 */
	public function test_get_asset_info() {
		$path = dirname( __DIR__, 3 ) . '/vendor/vektor-inc/vk-swiper';

		// Check that the product registered its own bundled copy.
		// 製品自身の同梱コピーが候補登録されていることを確認する。
		$candidates = apply_filters( 'vk_swiper_candidates', array() );
		$this->assertContains(
			array(
				'version' => require $path . '/src/swiper-version.php',
				'path'    => $path,
			),
			$candidates
		);

		// Confirm that both handles use the selected bundled assets.
		// 両ハンドルが選択された同梱アセットを使用することを確認する。
		SwiperRegistry::register_swiper();
		$info = SwiperRegistry::get_asset_info();
		$this->assertSame( $path, $info['selected']['path'] );
		foreach ( array( 'style', 'script' ) as $type ) {
			$this->assertSame( $info['selected']['version'], $info['registered'][ $type ]['version'] );
			$this->assertStringContainsString( '/vendor/vektor-inc/vk-swiper/src/assets/', $info['registered'][ $type ]['url'] );
		}
		$this->assertTrue( wp_style_is( 'vk-swiper-style', 'registered' ) );
		$this->assertTrue( wp_script_is( 'vk-swiper-script', 'registered' ) );
	}
}
