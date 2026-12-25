<?php
/**
 * Class VK_Blocks_Viewable_Test
 *
 * 実装: inc/vk-blocks/utils/viewable.php
 * Implementation: inc/vk-blocks/utils/viewable.php
 *
 * @package vk-blocks-pro
 */

class VK_Blocks_Viewable_Test extends VK_UnitTestCase {

	/**
	 * テストで登録した投稿タイプ・タクソノミーを消す.
	 * Remove the post types and taxonomies registered by the tests.
	 */
	public function tear_down(): void {
		foreach ( array( 'vkb_public_only', 'vkb_queryable_only', 'vkb_hidden' ) as $name ) {
			if ( post_type_exists( $name ) ) {
				unregister_post_type( $name );
			}
			if ( taxonomy_exists( $name ) ) {
				unregister_taxonomy( $name );
			}
		}
		parent::tear_down();
	}

	/**
	 * 判定を確かめるための投稿タイプ・タクソノミーを登録する.
	 * Register post types and taxonomies used to check the decisions.
	 */
	private function register_objects() {
		$settings = array(
			'vkb_public_only'    => array(
				'public'             => true,
				'publicly_queryable' => false,
			),
			'vkb_queryable_only' => array(
				'public'             => false,
				'publicly_queryable' => true,
			),
			'vkb_hidden'         => array(
				'public'             => false,
				'publicly_queryable' => false,
			),
		);
		foreach ( $settings as $name => $args ) {
			register_post_type( $name, $args );
			register_taxonomy( $name, 'post', $args );
		}
	}

	/**
	 * 投稿タイプとタクソノミーは、public か publicly_queryable のどちらかが true なら許可する.
	 * Post types and taxonomies are allowed when either public or publicly_queryable is true.
	 */
	public function test_post_type_and_taxonomy_viewable() {
		$this->register_objects();

		$test_cases = array(
			array(
				'test_condition_name' => '標準の投稿 => 許可',
				'post_type'           => 'post',
				'taxonomy'            => 'category',
				'expected'            => true,
			),
			array(
				'test_condition_name' => '固定ページ・タグ => 許可',
				'post_type'           => 'page',
				'taxonomy'            => 'post_tag',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'メディア => 許可',
				'post_type'           => 'attachment',
				'taxonomy'            => 'category',
				'expected'            => true,
			),
			array(
				'test_condition_name' => '再利用ブロック（パターン） => 拒否',
				'post_type'           => 'wp_block',
				'taxonomy'            => 'wp_pattern_category',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'public だけ true => 許可',
				'post_type'           => 'vkb_public_only',
				'taxonomy'            => 'vkb_public_only',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'publicly_queryable だけ true => 許可',
				'post_type'           => 'vkb_queryable_only',
				'taxonomy'            => 'vkb_queryable_only',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'public も publicly_queryable も false => 拒否',
				'post_type'           => 'vkb_hidden',
				'taxonomy'            => 'vkb_hidden',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'WordPress 本体の公開されていない種類 => 拒否',
				'post_type'           => 'wp_template',
				'taxonomy'            => 'wp_pattern_category',
				'expected'            => false,
			),
			array(
				'test_condition_name' => '登録されていない名前 => 拒否',
				'post_type'           => 'vkb_not_registered',
				'taxonomy'            => 'vkb_not_registered',
				'expected'            => false,
			),
		);

		foreach ( array( 'administrator', 0 ) as $user ) {
			if ( 0 === $user ) {
				wp_set_current_user( 0 );
			} else {
				$this->set_current_user( $user );
			}
			foreach ( $test_cases as $case ) {
				$this->assertSame( $case['expected'], vk_blocks_is_post_type_viewable( $case['post_type'] ), $case['test_condition_name'] . ' / post type / user ' . $user );
				$this->assertSame( $case['expected'], vk_blocks_is_taxonomy_viewable( $case['taxonomy'] ), $case['test_condition_name'] . ' / taxonomy / user ' . $user );
			}
		}
	}

	/**
	 * カスタムフィールドは、名前が「_」で始まるもの（保護されたメタ）だけを拒否する.
	 * Only protected meta keys ( names starting with "_" ) are rejected.
	 */
	public function test_post_meta_key_viewable() {
		$test_cases = array(
			array(
				'test_condition_name' => '通常のカスタムフィールド => 許可',
				'meta_key'            => 'price',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'ボタンのリンク先に使うカスタムフィールド => 許可',
				'meta_key'            => 'cta_url',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'show_in_rest で登録していないカスタムフィールドでも => 許可',
				'meta_key'            => 'vkb_not_registered_meta',
				'expected'            => true,
			),
			array(
				'test_condition_name' => '「_」で始まるカスタムフィールド => 拒否',
				'meta_key'            => '_secret',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'WordPress 本体の内部用のカスタムフィールド => 拒否',
				'meta_key'            => '_edit_lock',
				'expected'            => false,
			),
		);

		foreach ( array( 'administrator', 0 ) as $user ) {
			if ( 0 === $user ) {
				wp_set_current_user( 0 );
			} else {
				$this->set_current_user( $user );
			}
			foreach ( $test_cases as $case ) {
				$this->assertSame( $case['expected'], vk_blocks_is_post_meta_key_viewable( $case['meta_key'] ), $case['test_condition_name'] . ' / user ' . $user );
			}
		}

		// WordPress 本体の is_protected_meta フィルターで保護を外したものは許可する.
		// A key unprotected through the core is_protected_meta filter is allowed.
		$unprotect = function ( $is_protected, $meta_key ) {
			return '_vkb_open' === $meta_key ? false : $is_protected;
		};
		add_filter( 'is_protected_meta', $unprotect, 10, 2 );
		try {
			$this->assertTrue( vk_blocks_is_post_meta_key_viewable( '_vkb_open' ) );
			$this->assertFalse( vk_blocks_is_post_meta_key_viewable( '_secret' ) );
		} finally {
			remove_filter( 'is_protected_meta', $unprotect, 10 );
		}
	}

	/**
	 * 専用フィルターで判定を変えられる。フィルターには判定と名前（文字列）が渡る.
	 * The dedicated filters can change the decision, and receive the decision and the name ( a string ).
	 */
	public function test_filters_change_decision() {
		$this->register_objects();

		$test_cases = array(
			array(
				'filter'   => 'vk_blocks_is_post_type_viewable',
				'callback' => 'vk_blocks_is_post_type_viewable',
				'allow'    => 'vkb_hidden',
				'deny'     => 'post',
			),
			array(
				'filter'   => 'vk_blocks_is_taxonomy_viewable',
				'callback' => 'vk_blocks_is_taxonomy_viewable',
				'allow'    => 'vkb_hidden',
				'deny'     => 'category',
			),
			array(
				'filter'   => 'vk_blocks_is_post_meta_key_viewable',
				'callback' => 'vk_blocks_is_post_meta_key_viewable',
				'allow'    => '_vkb_open',
				'deny'     => 'price',
			),
		);

		foreach ( $test_cases as $case ) {
			$received = array();
			$filter   = function ( $is_viewable, $name ) use ( $case, &$received ) {
				$received[] = array( $is_viewable, $name );
				if ( $case['allow'] === $name ) {
					return true;
				}
				if ( $case['deny'] === $name ) {
					return false;
				}
				return $is_viewable;
			};
			add_filter( $case['filter'], $filter, 10, 2 );
			try {
				$this->assertTrue( call_user_func( $case['callback'], $case['allow'] ), $case['filter'] . ' で許可に変える' );
				$this->assertFalse( call_user_func( $case['callback'], $case['deny'] ), $case['filter'] . ' で拒否に変える' );
				$this->assertSame(
					array(
						array( false, $case['allow'] ),
						array( true, $case['deny'] ),
					),
					$received,
					$case['filter'] . ' には、変える前の判定と名前が渡る'
				);
			} finally {
				remove_filter( $case['filter'], $filter, 10 );
			}
		}
	}

	/**
	 * フィルターの戻り値は bool だけを受け付ける。true のときだけ許可し、それ以外の値は許可しない.
	 * The filters accept only a bool. Only true allows; any other value is treated as not allowed.
	 */
	public function test_filters_accept_only_bool() {
		$this->register_objects();

		// 3 つの判定ごとに、フィルターが無ければ許可される名前と、拒否される名前.
		// For each of the 3 checks, a name allowed without filters and a name rejected without filters.
		$helpers = array(
			'vk_blocks_is_post_type_viewable'     => array(
				'allowed'  => 'post',
				'rejected' => 'vkb_hidden',
			),
			'vk_blocks_is_taxonomy_viewable'      => array(
				'allowed'  => 'category',
				'rejected' => 'vkb_hidden',
			),
			'vk_blocks_is_post_meta_key_viewable' => array(
				'allowed'  => 'price',
				'rejected' => '_secret',
			),
		);

		$test_cases = array(
			array(
				'test_condition_name' => 'フィルターが true を返す => 許可',
				'filter_return'       => true,
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'フィルターが false を返す => 許可しない',
				'filter_return'       => false,
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが文字列 "false" を返す => 許可しない',
				'filter_return'       => 'false',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが文字列 "true" を返す => 許可しない',
				'filter_return'       => 'true',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが文字列 "yes" を返す => 許可しない',
				'filter_return'       => 'yes',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが 1 を返す => 許可しない',
				'filter_return'       => 1,
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが配列を返す => 許可しない',
				'filter_return'       => array( true ),
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'フィルターが null を返す => 許可しない',
				'filter_return'       => null,
				'expected'            => false,
			),
		);

		foreach ( $helpers as $function_name => $names ) {
			foreach ( $test_cases as $case ) {
				$filter_return = $case['filter_return'];
				$filter        = function () use ( $filter_return ) {
					return $filter_return;
				};
				add_filter( $function_name, $filter );
				try {
					// フィルターが無ければ許可される名前でも、拒否される名前でも、結果はフィルターの戻り値だけで決まる.
					// For both a name allowed and a name rejected without filters, the result depends only on the filter's return value.
					foreach ( $names as $kind => $name ) {
						$this->assertSame( $case['expected'], call_user_func( $function_name, $name ), $case['test_condition_name'] . ' / ' . $function_name . ' / ' . $kind );
					}
				} finally {
					remove_filter( $function_name, $filter );
				}
			}
		}
	}

	/**
	 * 公開ページに出せないタクソノミーの名前の一覧は、判定（フィルター込み）と同じ結果になる.
	 * The list of taxonomy names that may not be shown matches the check, including the filter.
	 */
	public function test_vk_blocks_get_unviewable_taxonomy_names() {
		$this->register_objects();

		$test_cases = array(
			array(
				'test_condition_name' => 'フィルターなし => public も publicly_queryable も false のものだけ',
				'filter'              => null,
				'expected_contains'   => array( 'vkb_hidden', 'nav_menu' ),
				'expected_excludes'   => array( 'category', 'post_tag', 'vkb_public_only', 'vkb_queryable_only' ),
			),
			array(
				'test_condition_name' => 'フィルターで出せない分類を許可 => 一覧から外れる',
				'filter'              => function ( $is_viewable, $taxonomy ) {
					return 'vkb_hidden' === $taxonomy ? true : $is_viewable;
				},
				'expected_contains'   => array( 'nav_menu' ),
				'expected_excludes'   => array( 'vkb_hidden', 'category' ),
			),
			array(
				'test_condition_name' => 'フィルターで出せる分類を拒否 => 一覧に入る',
				'filter'              => function ( $is_viewable, $taxonomy ) {
					return 'category' === $taxonomy ? false : $is_viewable;
				},
				'expected_contains'   => array( 'vkb_hidden', 'category' ),
				'expected_excludes'   => array( 'post_tag' ),
			),
		);

		foreach ( $test_cases as $case ) {
			if ( $case['filter'] ) {
				add_filter( 'vk_blocks_is_taxonomy_viewable', $case['filter'], 10, 2 );
			}
			try {
				$actual = vk_blocks_get_unviewable_taxonomy_names();
				// エディタへ配列（JSON の配列）として渡せるよう、キーは連番 / Keys are sequential so it reaches the editor as a JSON array.
				$this->assertSame( array_values( $actual ), $actual, $case['test_condition_name'] . ' / 連番' );
				foreach ( $case['expected_contains'] as $name ) {
					$this->assertContains( $name, $actual, $case['test_condition_name'] . ' / ' . $name );
				}
				foreach ( $case['expected_excludes'] as $name ) {
					$this->assertNotContains( $name, $actual, $case['test_condition_name'] . ' / ' . $name );
				}
			} finally {
				if ( $case['filter'] ) {
					remove_filter( 'vk_blocks_is_taxonomy_viewable', $case['filter'], 10 );
				}
			}
		}
	}

	/**
	 * 呼んでいる間だけ、公開ページに出せないタクソノミーを、ターム表示の除外のフィルターに足し、ラベル用に選ばれた分類も確かめ、投稿の class に使う分類の一覧から外す。呼び終えたら元に戻す.
	 * Only during the call, the taxonomies that may not be shown are added to the exclusion filter of term output, the taxonomy chosen for the label is checked, and they are removed from the taxonomies used for post classes; all of this is undone after the call.
	 */
	public function test_vk_blocks_call_excluding_unviewable_taxonomies() {
		$this->register_objects();
		$hook       = 'vk_get_display_taxonomies_exclusion';
		$label_hook = 'vk_term_color_taxonomy';
		$class_hook = 'post_class_taxonomies';
		$unviewable = vk_blocks_get_unviewable_taxonomy_names();

		// 前提: 一覧に出せない分類が入り、出せる分類は入らない / Premise: the list has the taxonomies that may not be shown, and not the others.
		$this->assertContains( 'vkb_hidden', $unviewable );
		$this->assertNotContains( 'category', $unviewable );

		// 3 つのフィルターそれぞれに登録されたコールバックの数 / Number of callbacks registered to each of the three filters.
		$count_callbacks  = function () use ( $hook, $label_hook, $class_hook ) {
			global $wp_filter;
			$counts = array();
			foreach ( array( $hook, $label_hook, $class_hook ) as $name ) {
				$counts[ $name ] = 0;
				if ( isset( $wp_filter[ $name ] ) ) {
					foreach ( $wp_filter[ $name ]->callbacks as $callbacks ) {
						$counts[ $name ] += count( $callbacks );
					}
				}
			}
			return $counts;
		};
		$callbacks_before = $count_callbacks();

		// フィルターに渡る値・ほかのコールバックごとの、呼んでいる間のフィルターの結果.
		// Result of the filter during the call, per value passed to it and per other callback.
		$filter_cases = array(
			array(
				'test_condition_name' => '配列 => 後ろに出せない分類を足す',
				'conditions'          => array( 'input' => array( 'post_tag', 'product_type' ) ),
				'expected'            => array_merge( array( 'post_tag', 'product_type' ), $unviewable ),
			),
			array(
				'test_condition_name' => '空の配列 => 出せない分類だけ',
				'conditions'          => array( 'input' => array() ),
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => 'キー付きの配列 => キーを残し、後ろに出せない分類を足す',
				'conditions'          => array( 'input' => array( 'tag' => 'post_tag' ) ),
				'expected'            => array_merge( array( 'tag' => 'post_tag' ), $unviewable ),
			),
			array(
				'test_condition_name' => '文字列（配列でない値。これまでも何も除かれなかった） => 出せない分類だけ',
				'conditions'          => array( 'input' => 'category' ),
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => 'null => 出せない分類だけ',
				'conditions'          => array( 'input' => null ),
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => 'false => 出せない分類だけ',
				'conditions'          => array( 'input' => false ),
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => 'ほかのコールバック（優先順位 10）が一覧を丸ごと差し替える => 差し替えた一覧の後ろに足す',
				'conditions'          => array(
					'input'          => array( 'post_tag' ),
					'other_filter'   => function () {
						return array( 'vkb_public_only' );
					},
					'other_priority' => 10,
				),
				'expected'            => array_merge( array( 'vkb_public_only' ), $unviewable ),
			),
			array(
				'test_condition_name' => '先に同じ最後の優先順位で登録されたコールバックが差し替える => その後に足す',
				'conditions'          => array(
					'input'          => array( 'post_tag' ),
					'other_filter'   => function () {
						return array( 'vkb_queryable_only' );
					},
					'other_priority' => PHP_INT_MAX,
				),
				'expected'            => array_merge( array( 'vkb_queryable_only' ), $unviewable ),
			),
			array(
				'test_condition_name' => 'ほかのコールバックが配列でない値を返す => 出せない分類だけ',
				'conditions'          => array(
					'input'          => array( 'post_tag' ),
					'other_filter'   => function () {
						return 'category';
					},
					'other_priority' => 10,
				),
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => '出せない分類が 1 つも無い => 何も足さない',
				'conditions'          => array(
					'input'           => array( 'post_tag' ),
					'viewable_filter' => '__return_true',
				),
				'expected'            => array( 'post_tag' ),
			),
		);

		foreach ( $filter_cases as $case ) {
			$conditions = wp_parse_args(
				$case['conditions'],
				array(
					'other_filter'    => null,
					'other_priority'  => 10,
					'viewable_filter' => null,
				)
			);
			if ( $conditions['other_filter'] ) {
				add_filter( $hook, $conditions['other_filter'], $conditions['other_priority'] );
			}
			if ( $conditions['viewable_filter'] ) {
				add_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'] );
			}
			try {
				$input  = $conditions['input'];
				$actual = vk_blocks_call_excluding_unviewable_taxonomies(
					function () use ( $hook, $input ) {
						return apply_filters( $hook, $input );
					}
				);
				$this->assertSame( $case['expected'], $actual, $case['test_condition_name'] );
			} finally {
				if ( $conditions['other_filter'] ) {
					remove_filter( $hook, $conditions['other_filter'], $conditions['other_priority'] );
				}
				if ( $conditions['viewable_filter'] ) {
					remove_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'] );
				}
			}
			// 呼び終えたら、足したコールバックは残らない / Nothing added is left after the call.
			$this->assertSame( $callbacks_before, $count_callbacks(), $case['test_condition_name'] . ' / 呼び終えたあと' );
			$this->assertSame( array( 'post_tag' ), apply_filters( $hook, array( 'post_tag' ) ), $case['test_condition_name'] . ' / 呼び終えたあとのフィルター' );
		}

		// ラベル用に選ばれた分類の値・ほかのコールバックごとの、呼んでいる間のフィルターの結果.
		// Result of the label filter during the call, per value passed to it and per other callback.
		$return_hidden = function () {
			return 'vkb_hidden';
		};
		$label_cases   = array(
			array(
				'test_condition_name' => '出せる分類 => そのまま',
				'conditions'          => array( 'input' => 'category' ),
				'expected'            => 'category',
			),
			array(
				'test_condition_name' => 'publicly_queryable だけ true の分類 => そのまま',
				'conditions'          => array( 'input' => 'vkb_queryable_only' ),
				'expected'            => 'vkb_queryable_only',
			),
			array(
				'test_condition_name' => '出せない分類 => 空文字',
				'conditions'          => array( 'input' => 'vkb_hidden' ),
				'expected'            => '',
			),
			array(
				'test_condition_name' => '登録されていない名前 => 空文字',
				'conditions'          => array( 'input' => 'vkb_not_registered' ),
				'expected'            => '',
			),
			array(
				'test_condition_name' => '空文字 => 空文字',
				'conditions'          => array( 'input' => '' ),
				'expected'            => '',
			),
			array(
				'test_condition_name' => '配列 => 空文字',
				'conditions'          => array( 'input' => array( 'category', 'vkb_hidden' ) ),
				'expected'            => '',
			),
			array(
				'test_condition_name' => 'null => 空文字',
				'conditions'          => array( 'input' => null ),
				'expected'            => '',
			),
			array(
				'test_condition_name' => 'ほかのコールバック（優先順位 10）が出せない分類に差し替える => 空文字',
				'conditions'          => array(
					'input'        => 'category',
					'other_filter' => $return_hidden,
				),
				'expected'            => '',
			),
			array(
				'test_condition_name' => '先に同じ最後の優先順位で登録されたコールバックが出せない分類に差し替える => 空文字',
				'conditions'          => array(
					'input'          => 'category',
					'other_filter'   => $return_hidden,
					'other_priority' => PHP_INT_MAX,
				),
				'expected'            => '',
			),
			array(
				'test_condition_name' => 'フィルターで許可した分類 => そのまま',
				'conditions'          => array(
					'input'           => 'vkb_hidden',
					'viewable_filter' => function ( $is_viewable, $taxonomy ) {
						return 'vkb_hidden' === $taxonomy ? true : $is_viewable;
					},
				),
				'expected'            => 'vkb_hidden',
			),
			array(
				'test_condition_name' => '出せない分類が 1 つも登録されていない => 登録されていない名前でも変えない',
				'conditions'          => array(
					'input'           => 'vkb_not_registered',
					'viewable_filter' => function ( $is_viewable, $taxonomy ) {
						return taxonomy_exists( $taxonomy );
					},
				),
				'expected'            => 'vkb_not_registered',
			),
		);

		foreach ( $label_cases as $case ) {
			$conditions = wp_parse_args(
				$case['conditions'],
				array(
					'other_filter'    => null,
					'other_priority'  => 10,
					'viewable_filter' => null,
				)
			);
			if ( $conditions['other_filter'] ) {
				add_filter( $label_hook, $conditions['other_filter'], $conditions['other_priority'] );
			}
			if ( $conditions['viewable_filter'] ) {
				add_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'], 10, 2 );
			}
			try {
				$input  = $conditions['input'];
				$actual = vk_blocks_call_excluding_unviewable_taxonomies(
					function () use ( $label_hook, $input ) {
						return apply_filters( $label_hook, $input );
					}
				);
				$this->assertSame( $case['expected'], $actual, 'ラベル用の分類: ' . $case['test_condition_name'] );
			} finally {
				if ( $conditions['other_filter'] ) {
					remove_filter( $label_hook, $conditions['other_filter'], $conditions['other_priority'] );
				}
				if ( $conditions['viewable_filter'] ) {
					remove_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'], 10 );
				}
			}
			// 呼び終えたら、足したコールバックは残らない / Nothing added is left after the call.
			$this->assertSame( $callbacks_before, $count_callbacks(), 'ラベル用の分類: ' . $case['test_condition_name'] . ' / 呼び終えたあと' );
			$this->assertSame( 'vkb_hidden', apply_filters( $label_hook, 'vkb_hidden' ), 'ラベル用の分類: ' . $case['test_condition_name'] . ' / 呼び終えたあとのフィルター' );
		}

		// 投稿の class に使う分類の一覧の値・ほかのコールバックごとの、呼んでいる間のフィルターの結果.
		// Result of the post class filter during the call, per value passed to it and per other callback.
		$class_cases = array(
			array(
				'test_condition_name' => '出せる分類だけ => そのまま',
				'conditions'          => array( 'input' => array( 'category', 'post_tag' ) ),
				'expected'            => array( 'category', 'post_tag' ),
			),
			array(
				'test_condition_name' => 'キー付きの配列に出せない分類が混ざる => 出せない分類だけ外し、キーと順番は残す',
				'conditions'          => array(
					'input' => array(
						'category'           => 'category',
						'vkb_hidden'         => 'vkb_hidden',
						'vkb_queryable_only' => 'vkb_queryable_only',
					),
				),
				'expected'            => array(
					'category'           => 'category',
					'vkb_queryable_only' => 'vkb_queryable_only',
				),
			),
			array(
				'test_condition_name' => '出せない分類だけ => 空の配列',
				'conditions'          => array( 'input' => array( 'vkb_hidden' ) ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '空の配列 => 空の配列',
				'conditions'          => array( 'input' => array() ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '出せる分類の文字列 => その分類だけの配列',
				'conditions'          => array( 'input' => 'category' ),
				'expected'            => array( 'category' ),
			),
			array(
				'test_condition_name' => '出せない分類の文字列 => 空の配列',
				'conditions'          => array( 'input' => 'vkb_hidden' ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => 'null => 空の配列',
				'conditions'          => array( 'input' => null ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '文字列でない要素が混ざる => 警告を出さず、出せない分類だけ外す',
				'conditions'          => array( 'input' => array( array( 'category' ), null, 'vkb_hidden', 'category' ) ),
				'expected'            => array(
					0 => array( 'category' ),
					1 => null,
					3 => 'category',
				),
			),
			array(
				'test_condition_name' => 'ほかのコールバック（優先順位 10）が出せない分類を足す => 外す',
				'conditions'          => array(
					'input'        => array( 'category' ),
					'other_filter' => function ( $class_taxonomies ) {
						return array_merge( $class_taxonomies, array( 'vkb_hidden' ) );
					},
				),
				'expected'            => array( 'category' ),
			),
			array(
				'test_condition_name' => '先に同じ最後の優先順位で登録されたコールバックが出せない分類に差し替える => 外す',
				'conditions'          => array(
					'input'          => array( 'category' ),
					'other_filter'   => $return_hidden,
					'other_priority' => PHP_INT_MAX,
				),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => 'フィルターで拒否した public の分類 => 外す',
				'conditions'          => array(
					'input'           => array( 'category', 'post_tag' ),
					'viewable_filter' => function ( $is_viewable, $taxonomy ) {
						return 'category' === $taxonomy ? false : $is_viewable;
					},
				),
				'expected'            => array( 1 => 'post_tag' ),
			),
			array(
				'test_condition_name' => '出せない分類が 1 つも無い => 何も外さない',
				'conditions'          => array(
					'input'           => array( 'category', 'vkb_hidden' ),
					'viewable_filter' => '__return_true',
				),
				'expected'            => array( 'category', 'vkb_hidden' ),
			),
		);

		foreach ( $class_cases as $case ) {
			$conditions = wp_parse_args(
				$case['conditions'],
				array(
					'other_filter'    => null,
					'other_priority'  => 10,
					'viewable_filter' => null,
				)
			);
			if ( $conditions['other_filter'] ) {
				add_filter( $class_hook, $conditions['other_filter'], $conditions['other_priority'] );
			}
			if ( $conditions['viewable_filter'] ) {
				add_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'], 10, 2 );
			}
			try {
				$input  = $conditions['input'];
				$actual = vk_blocks_call_excluding_unviewable_taxonomies(
					function () use ( $class_hook, $input ) {
						return apply_filters( $class_hook, $input, 0, array(), array() );
					}
				);
				$this->assertSame( $case['expected'], $actual, '投稿の class: ' . $case['test_condition_name'] );
			} finally {
				if ( $conditions['other_filter'] ) {
					remove_filter( $class_hook, $conditions['other_filter'], $conditions['other_priority'] );
				}
				if ( $conditions['viewable_filter'] ) {
					remove_filter( 'vk_blocks_is_taxonomy_viewable', $conditions['viewable_filter'], 10 );
				}
			}
			// 呼び終えたら、足したコールバックは残らない / Nothing added is left after the call.
			$this->assertSame( $callbacks_before, $count_callbacks(), '投稿の class: ' . $case['test_condition_name'] . ' / 呼び終えたあと' );
			$this->assertSame( array( 'vkb_hidden' ), apply_filters( $class_hook, array( 'vkb_hidden' ), 0, array(), array() ), '投稿の class: ' . $case['test_condition_name'] . ' / 呼び終えたあとのフィルター' );
		}

		// 関数の終わり方ごとの、戻り値（例外はクラス名とメッセージ）.
		// Return value per way the function ends ( an exception as its class and message ).
		$call_cases = array(
			array(
				'test_condition_name' => '値を返す => その値をそのまま返す',
				'callback'            => function () {
					return 'rendered';
				},
				'expected'            => 'rendered',
			),
			array(
				'test_condition_name' => '例外が出る => 例外はそのまま投げる',
				'callback'            => function () {
					throw new RuntimeException( 'failed' );
				},
				'expected'            => 'RuntimeException: failed',
			),
			array(
				'test_condition_name' => '入れ子で呼ぶ => 内側を呼び終えたあとも、外側を呼んでいる間は足したまま',
				'callback'            => function () use ( $hook ) {
					vk_blocks_call_excluding_unviewable_taxonomies( '__return_null' );
					return apply_filters( $hook, array() );
				},
				'expected'            => $unviewable,
			),
			array(
				'test_condition_name' => '入れ子で呼ぶ => 内側を呼び終えたあとも、外側を呼んでいる間はラベル用の分類を確かめる',
				'callback'            => function () use ( $label_hook ) {
					vk_blocks_call_excluding_unviewable_taxonomies( '__return_null' );
					return apply_filters( $label_hook, 'vkb_hidden' );
				},
				'expected'            => '',
			),
			array(
				'test_condition_name' => '入れ子で呼ぶ => 内側を呼び終えたあとも、外側を呼んでいる間は投稿の class に使う分類から外す',
				'callback'            => function () use ( $class_hook ) {
					vk_blocks_call_excluding_unviewable_taxonomies( '__return_null' );
					return apply_filters( $class_hook, array( 'category', 'vkb_hidden' ), 0, array(), array() );
				},
				'expected'            => array( 'category' ),
			),
		);

		foreach ( $call_cases as $case ) {
			try {
				$actual = vk_blocks_call_excluding_unviewable_taxonomies( $case['callback'] );
			} catch ( RuntimeException $e ) {
				$actual = get_class( $e ) . ': ' . $e->getMessage();
			}
			$this->assertSame( $case['expected'], $actual, $case['test_condition_name'] );
			// 例外が出ても、足したコールバックは残らない / Nothing added is left, even after an exception.
			$this->assertSame( $callbacks_before, $count_callbacks(), $case['test_condition_name'] . ' / 呼び終えたあと' );
		}
	}

	/**
	 * 投稿フォーマットの分類を出せないときは、呼んでいる間だけ、WordPress が付ける投稿フォーマットの class を外す.
	 * When the post format taxonomy may not be shown, the class WordPress adds for the post format is removed only during the call.
	 */
	public function test_vk_blocks_call_excluding_unviewable_taxonomies_post_format() {
		// 投稿フォーマットと同じ「format-」で始まる class になる、別の分類 / Another taxonomy whose classes also start with "format-".
		register_taxonomy( 'format', array( 'post', 'page' ), array( 'public' => true ) );

		// 投稿の class のうち「format-」で始まるもの / Post classes which start with "format-".
		$get_format_classes = function ( $post_id, $css_class = '' ) {
			return array_values( preg_grep( '/^format-/', get_post_class( $css_class, $post_id ) ) );
		};
		$add_theme_class    = function ( $classes ) {
			$classes[] = 'format-theme';
			return $classes;
		};
		$add_standard_class = function ( $classes ) {
			$classes[] = 'format-standard';
			return $classes;
		};

		// 拒否する分類・投稿フォーマット・ほかの class の付き方ごとの、呼んでいる間の「format-」の class.
		// Classes starting with "format-" during the call, per rejected taxonomies, post format and other classes.
		$test_cases = array(
			array(
				'test_condition_name' => '投稿フォーマットを拒否、アサイド => 出さない',
				'conditions'          => array(
					'denied' => array( 'post_format' ),
					'format' => 'aside',
				),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、標準 => 出さない',
				'conditions'          => array( 'denied' => array( 'post_format' ) ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '何も拒否しない、アサイド => 残る',
				'conditions'          => array( 'format' => 'aside' ),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '何も拒否しない、標準 => 残る',
				'conditions'          => array(),
				'expected'            => array( 'format-standard' ),
			),
			array(
				'test_condition_name' => '別の分類だけ拒否、アサイド => 残る',
				'conditions'          => array(
					'denied' => array( 'category' ),
					'format' => 'aside',
				),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '別の分類だけ拒否、標準 => 残る',
				'conditions'          => array( 'denied' => array( 'category' ) ),
				'expected'            => array( 'format-standard' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、分類 format のターム special => 分類 format の class だけ残る',
				'conditions'          => array(
					'denied' => array( 'post_format' ),
					'format' => 'aside',
					'term'   => 'special',
				),
				'expected'            => array( 'format-special' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、分類 format に同じ名前のターム aside => 分類 format の class は残る',
				'conditions'          => array(
					'denied' => array( 'post_format' ),
					'format' => 'aside',
					'term'   => 'aside',
				),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '分類 format だけ拒否 => 投稿フォーマットの class だけ残る',
				'conditions'          => array(
					'denied' => array( 'format' ),
					'format' => 'aside',
					'term'   => 'special',
				),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、追加の class に同じ名前がある => 追加の class は残る',
				'conditions'          => array(
					'denied'    => array( 'post_format' ),
					'format'    => 'aside',
					'css_class' => 'card format-aside',
				),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、テーマなどが post_class で足した class => 残る',
				'conditions'          => array(
					'denied'            => array( 'post_format' ),
					'format'            => 'aside',
					'post_class_filter' => $add_theme_class,
				),
				'expected'            => array( 'format-theme' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、投稿フォーマットに対応しない投稿タイプ => 何も外さない',
				'conditions'          => array(
					'denied'    => array( 'post_format' ),
					'post_type' => 'page',
					'css_class' => 'card',
					'term'      => 'standard',
				),
				'expected'            => array( 'format-standard' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットを拒否、入れ子の内側 => 分類 format の同じ名前の class は残る',
				'conditions'          => array(
					'denied' => array( 'post_format' ),
					'format' => 'aside',
					'term'   => 'aside',
					'nested' => true,
				),
				'expected'            => array( 'format-aside' ),
			),
		);

		try {
			foreach ( $test_cases as $case ) {
				$conditions = wp_parse_args(
					$case['conditions'],
					array(
						'denied'            => array(),
						'format'            => '',
						'term'              => '',
						'css_class'         => '',
						'post_type'         => 'post',
						'post_class_filter' => null,
						'nested'            => false,
					)
				);
				$post_id    = self::factory()->post->create( array( 'post_type' => $conditions['post_type'] ) );
				if ( $conditions['format'] ) {
					set_post_format( $post_id, $conditions['format'] );
				}
				if ( $conditions['term'] ) {
					wp_set_object_terms( $post_id, $conditions['term'], 'format' );
				}
				$deny = function ( $is_viewable, $taxonomy ) use ( $conditions ) {
					return in_array( $taxonomy, $conditions['denied'], true ) ? false : $is_viewable;
				};
				add_filter( 'vk_blocks_is_taxonomy_viewable', $deny, 10, 2 );
				if ( $conditions['post_class_filter'] ) {
					add_filter( 'post_class', $conditions['post_class_filter'] );
				}
				try {
					$css_class = $conditions['css_class'];
					$before    = get_post_class( $css_class, $post_id );
					$render    = function () use ( $get_format_classes, $post_id, $css_class ) {
						return $get_format_classes( $post_id, $css_class );
					};
					if ( $conditions['nested'] ) {
						$inner  = $render;
						$render = function () use ( $inner ) {
							return vk_blocks_call_excluding_unviewable_taxonomies( $inner );
						};
					}
					$this->assertSame( $case['expected'], vk_blocks_call_excluding_unviewable_taxonomies( $render ), $case['test_condition_name'] );
					// 呼び終えたら元に戻る / Restored after the call.
					$this->assertSame( $before, get_post_class( $css_class, $post_id ), $case['test_condition_name'] . ' / 呼び終えたあと' );
				} finally {
					remove_filter( 'vk_blocks_is_taxonomy_viewable', $deny, 10 );
					if ( $conditions['post_class_filter'] ) {
						remove_filter( 'post_class', $conditions['post_class_filter'] );
					}
				}
			}

			// 内側を呼び終えたあとも外側の間は外したまま。例外が出たときも、呼び終えたら元に戻る.
			// Still removed for the outer call after an inner call. Restored after the call even when an exception is thrown.
			$post_id = self::factory()->post->create();
			set_post_format( $post_id, 'aside' );
			$deny = function ( $is_viewable, $taxonomy ) {
				return 'post_format' === $taxonomy ? false : $is_viewable;
			};
			add_filter( 'vk_blocks_is_taxonomy_viewable', $deny, 10, 2 );
			$during  = null;
			$message = '';
			try {
				vk_blocks_call_excluding_unviewable_taxonomies(
					function () use ( $get_format_classes, $post_id, &$during ) {
						vk_blocks_call_excluding_unviewable_taxonomies( '__return_null' );
						$during = $get_format_classes( $post_id );
						throw new RuntimeException( 'failed' );
					}
				);
			} catch ( RuntimeException $e ) {
				$message = $e->getMessage();
			} finally {
				remove_filter( 'vk_blocks_is_taxonomy_viewable', $deny, 10 );
			}
			$this->assertSame( 'failed', $message, '例外はそのまま投げる' );
			$this->assertSame( array(), $during, '入れ子の内側を呼び終えたあと、外側を呼んでいる間' );
			$this->assertSame( array( 'format-aside' ), $get_format_classes( $post_id ), '例外が出たあと' );
			$this->assertFalse( has_filter( 'post_class', 'vk_blocks_remove_post_format_class' ), '例外が出たあとのコールバック' );
		} finally {
			unregister_taxonomy( 'format' );
		}
	}

	/**
	 * 投稿の class の一覧から、WordPress が付けた投稿フォーマットの class を 1 つだけ外す。想定外の値はそのまま返す.
	 * Remove only the one class WordPress added for the post format from the list. Unexpected values are returned as they are.
	 */
	public function test_vk_blocks_remove_post_format_class() {
		$post_id = self::factory()->post->create();
		set_post_format( $post_id, 'aside' );

		$test_cases = array(
			array(
				'test_condition_name' => '投稿フォーマットの class がある => 外す',
				'conditions'          => array( array( 'post-1', 'format-aside', 'hentry' ), array(), $post_id ),
				'expected'            => array( 'post-1', 'hentry' ),
			),
			array(
				'test_condition_name' => '同じ名前が 2 つある => 先の 1 つだけ外す',
				'conditions'          => array( array( 'post-1', 'format-aside', 'hentry', 'format-aside' ), array(), $post_id ),
				'expected'            => array( 'post-1', 'hentry', 'format-aside' ),
			),
			array(
				'test_condition_name' => '先頭の追加の class に同じ名前がある => 追加の class は残す',
				'conditions'          => array( array( 'format-aside', 'post-1', 'format-aside' ), array( 'format-aside' ), $post_id ),
				'expected'            => array( 'format-aside', 'post-1' ),
			),
			array(
				'test_condition_name' => '投稿フォーマットの class が無い => そのまま',
				'conditions'          => array( array( 'post-1', 'format-gallery' ), array(), $post_id ),
				'expected'            => array( 'post-1', 'format-gallery' ),
			),
			array(
				'test_condition_name' => '空の配列 => そのまま',
				'conditions'          => array( array(), array(), $post_id ),
				'expected'            => array(),
			),
			array(
				'test_condition_name' => '文字列でない要素が混ざる => 警告を出さず、投稿フォーマットの class だけ外す',
				'conditions'          => array( array( null, array( 'format-aside' ), 'format-aside' ), array(), $post_id ),
				'expected'            => array( null, array( 'format-aside' ) ),
			),
			array(
				'test_condition_name' => '一覧が文字列 => そのまま',
				'conditions'          => array( 'format-aside', array(), $post_id ),
				'expected'            => 'format-aside',
			),
			array(
				'test_condition_name' => '一覧が null => そのまま',
				'conditions'          => array( null, array(), $post_id ),
				'expected'            => null,
			),
			array(
				'test_condition_name' => '追加の class が配列でない => 追加の class は無いものとして扱う',
				'conditions'          => array( array( 'format-aside', 'hentry' ), 'card', $post_id ),
				'expected'            => array( 'hentry' ),
			),
			array(
				'test_condition_name' => '投稿 ID が渡されない => そのまま',
				'conditions'          => array( array( 'format-aside' ) ),
				'expected'            => array( 'format-aside' ),
			),
			array(
				'test_condition_name' => '存在しない投稿 => そのまま',
				'conditions'          => array( array( 'format-standard' ), array(), PHP_INT_MAX ),
				'expected'            => array( 'format-standard' ),
			),
		);

		foreach ( $test_cases as $case ) {
			$this->assertSame( $case['expected'], vk_blocks_remove_post_format_class( ...$case['conditions'] ), $case['test_condition_name'] );
		}
	}

	/**
	 * 空でない文字列以外の値は、警告を出さずに拒否し、フィルターに渡さない.
	 * Values other than a non-empty string are rejected without warnings and are not passed to the filters.
	 */
	public function test_non_string_values_are_rejected_without_filters() {
		$filters  = array( 'vk_blocks_is_post_type_viewable', 'vk_blocks_is_taxonomy_viewable', 'vk_blocks_is_post_meta_key_viewable' );
		$received = array();
		$filter   = function ( $is_viewable, $name ) use ( &$received ) {
			$received[] = $name;
			return true;
		};
		foreach ( $filters as $hook ) {
			add_filter( $hook, $filter, 10, 2 );
		}

		try {
			foreach ( array( '', null, 0, 1, true, array( 'post' ), array( 'post' => 'page' ), new stdClass() ) as $value ) {
				foreach ( $filters as $function_name ) {
					$this->assertFalse( call_user_func( $function_name, $value ), $function_name . ' / ' . wp_json_encode( $value ) );
				}
			}
			$this->assertSame( array(), $received, 'フィルターは呼ばれない' );
		} finally {
			foreach ( $filters as $hook ) {
				remove_filter( $hook, $filter, 10 );
			}
		}
	}

	/**
	 * 注意書きを出すかを、役割と場面（公開ページ・エディタのプレビュー）の組み合わせで確かめる. 本文はエスケープする.
	 * Check whether the notice is shown for each role on the public page and in the editor preview, with the message escaped.
	 *
	 * @param string $expected_key Key of the expected value for the current request. 今の場面の期待値のキー.
	 */
	private function assert_unviewable_notice_for_roles( $expected_key ) {
		$message = 'Type <script>alert(1)</script> & “name”';

		$test_cases = array(
			array(
				'test_condition_name' => 'ログインしていない訪問者 => 公開ページでは出さない・エディタのプレビューでは出さない',
				'role'                => 0,
				'expected_public'     => false,
				'expected_preview'    => false,
			),
			array(
				'test_condition_name' => '購読者 => 公開ページでは出さない・エディタのプレビューでは出さない',
				'role'                => 'subscriber',
				'expected_public'     => false,
				'expected_preview'    => false,
			),
			array(
				'test_condition_name' => '寄稿者 => 公開ページでは出さない・エディタのプレビューでは出す',
				'role'                => 'contributor',
				'expected_public'     => false,
				'expected_preview'    => true,
			),
			array(
				'test_condition_name' => '投稿者 => 公開ページでは出さない・エディタのプレビューでは出す',
				'role'                => 'author',
				'expected_public'     => false,
				'expected_preview'    => true,
			),
			array(
				'test_condition_name' => '編集者 => 公開ページでは出す・エディタのプレビューでは出す',
				'role'                => 'editor',
				'expected_public'     => true,
				'expected_preview'    => true,
			),
			array(
				'test_condition_name' => '管理者 => 公開ページでは出す・エディタのプレビューでは出す',
				'role'                => 'administrator',
				'expected_public'     => true,
				'expected_preview'    => true,
			),
		);

		foreach ( $test_cases as $case ) {
			if ( 0 === $case['role'] ) {
				wp_set_current_user( 0 );
			} else {
				$this->set_current_user( $case['role'] );
			}
			$html = vk_blocks_get_unviewable_notice( $message );
			if ( ! $case[ $expected_key ] ) {
				$this->assertSame( '', $html, $case['test_condition_name'] );
				continue;
			}
			$this->assertStringContainsString( 'class="vk_unviewable-notice alert alert-warning"', $html, $case['test_condition_name'] );
			$this->assertStringContainsString( esc_html( $message ), $html, $case['test_condition_name'] );
			$this->assertStringNotContainsString( '<script>', $html, $case['test_condition_name'] );
			$this->assertStringContainsString( 'This notice is not shown to site visitors.', $html, $case['test_condition_name'] );

			// 箱の内側の余白と 2 つの文の間隔は、読み込まれる CSS に左右されないよう style 属性で付ける.
			// The padding of the box and the gap between the two sentences are set with style attributes, so they do not depend on the loaded CSS.
			$processor = new WP_HTML_Tag_Processor( $html );
			$processor->next_tag( array( 'class_name' => 'vk_unviewable-notice' ) );
			$this->assertSame( 'padding:1em 1.25em', $processor->get_attribute( 'style' ), $case['test_condition_name'] );
			$text_styles = array();
			while ( $processor->next_tag( array( 'class_name' => 'vk_unviewable-notice_text' ) ) ) {
				$text_styles[] = $processor->get_attribute( 'style' );
			}
			$this->assertSame( array( null, 'margin-top:0.375em' ), $text_styles, $case['test_condition_name'] );
		}
	}

	/**
	 * 公開ページでは、ほかの人の投稿も編集できる人（編集者・管理者）にだけ注意書きを出す.
	 * On the public page, the notice is shown only to users who can edit others' posts ( editors and administrators ).
	 */
	public function test_get_unviewable_notice() {
		// REST_REQUEST は一度定義すると戻せないため、公開ページの条件で実行していることを先に確かめる.
		// REST_REQUEST cannot be undefined, so make sure first that this runs as a public page.
		$this->assertFalse( wp_is_serving_rest_request(), '公開ページの条件で実行している' );

		$this->assert_unviewable_notice_for_roles( 'expected_public' );
	}

	/**
	 * エディタのプレビュー（REST）では、投稿を編集できる人（寄稿者・投稿者も含む）に注意書きを出す.
	 * In the editor preview ( REST ), the notice is shown to users who can edit posts, including contributors and authors.
	 *
	 * REST_REQUEST をほかのテストに残さないよう、別のプロセスで実行する.
	 * Runs in a separate process so REST_REQUEST does not remain for other tests.
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_get_unviewable_notice_rest_request() {
		define( 'REST_REQUEST', true );

		$this->assert_unviewable_notice_for_roles( 'expected_preview' );
	}
}
