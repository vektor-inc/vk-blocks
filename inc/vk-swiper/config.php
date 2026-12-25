<?php
/**
 * VK Swiper Config
 *
 * @package vektor-inc/vk-blocks
 */

// Do not load directly.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use VektorInc\VK_Swiper\VkSwiper;
// Register this bundled copy before init selects the latest Swiper.
// init で最新版が選ばれる前に、この製品の同梱コピーを候補に登録する。
require_once dirname( __DIR__, 2 ) . '/vendor/vektor-inc/vk-swiper/bootstrap.php';

new VkSwiper();
VkSwiper::enqueue_swiper();
