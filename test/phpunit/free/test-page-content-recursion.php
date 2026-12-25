<?php
/**
 * Page Content block recursion tests.
 *
 * @package VK_Blocks_Pro
 */

/**
 * Page Content recursion test case.
 */
class PageContentRecursionTest extends VK_UnitTestCase {

	/**
	 * Original value of the block being rendered.
	 *
	 * @var array|null
	 */
	private $original_block_to_render;

	/**
	 * Sets the block being rendered, as WP_Block::render() does.
	 * WordPress 7.0 raises a warning in get_block_wrapper_attributes() without it when a test calls the render callback directly.
	 * WP_Block::render() と同じように、描画中のブロックを設定する。
	 * 設定しないと、テストから描画関数を直接呼んだときに WordPress 7.0 の get_block_wrapper_attributes() で警告が出る。
	 *
	 * @return void
	 */
	public function set_up() {
		parent::set_up();
		$this->original_block_to_render     = WP_Block_Supports::$block_to_render;
		WP_Block_Supports::$block_to_render = array(
			'blockName' => 'vk-blocks/page-content',
			'attrs'     => array(),
		);
	}

	/**
	 * Restores the block being rendered.
	 *
	 * @return void
	 */
	public function tear_down() {
		WP_Block_Supports::$block_to_render = $this->original_block_to_render;
		parent::tear_down();
	}

	/**
	 * Creates a published page used by the tests.
	 *
	 * @param string $content Page content.
	 * @return int
	 */
	private function create_page( $content ) {
		return self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => $content,
			)
		);
	}

	/**
	 * Returns a Page Content block.
	 *
	 * @param int $page_id Target page ID.
	 * @return string
	 */
	private function page_content_block( $page_id ) {
		return '<!-- wp:vk-blocks/page-content {"TargetPost":' . $page_id . '} /-->';
	}

	/**
	 * Returns a query loop that lists only the given pages in the given order.
	 * The list is passed through a filter, which the test case removes after each test.
	 *
	 * @param int[]  $page_ids Listed page IDs.
	 * @param string $template Post template content.
	 * @return string
	 */
	private function query_loop( $page_ids, $template ) {
		add_filter(
			'query_loop_block_query_vars',
			static function ( $query ) use ( $page_ids ) {
				$query['post__in'] = $page_ids;
				$query['orderby']  = 'post__in';
				return $query;
			}
		);
		return '<!-- wp:query {"query":{"postType":"page","perPage":' . count( $page_ids ) . ',"inherit":false}} --><div class="wp-block-query"><!-- wp:post-template -->' . $template . '<!-- /wp:post-template --></div><!-- /wp:query -->';
	}

	/**
	 * Creates page A whose query loop lists A, B and C and shows one of them in every item.
	 *
	 * @param string $target Page shown by the Page Content block: "a" or "b".
	 * @return int[] IDs of pages A, B and C.
	 */
	private function create_loop_pages( $target ) {
		$ids = array(
			'a' => $this->create_page( '' ),
			'b' => $this->create_page( '<!-- wp:paragraph --><p>Loop target body</p><!-- /wp:paragraph -->' ),
			'c' => $this->create_page( '<!-- wp:paragraph --><p>Other loop page</p><!-- /wp:paragraph -->' ),
		);
		wp_update_post(
			array(
				'ID'           => $ids['a'],
				'post_content' => '<!-- wp:paragraph --><p>Page A marker</p><!-- /wp:paragraph -->' . $this->query_loop( array_values( $ids ), $this->page_content_block( $ids[ $target ] ) ),
			)
		);
		return $ids;
	}

	/**
	 * Runs the content of a page through `the_content` in the main loop.
	 *
	 * @param int $page_id Page ID.
	 * @return string
	 */
	private function render_in_main_loop( $page_id ) {
		$this->go_to( get_permalink( $page_id ) );
		the_post();
		$output = apply_filters( 'the_content', get_the_content() );
		wp_reset_postdata();
		return $output;
	}

	/**
	 * Calls the REST block renderer for the Page Content block.
	 *
	 * @param int $post_id Edited post ID.
	 * @param int $target_id Target page ID.
	 * @return string
	 */
	private function render_in_block_renderer( $post_id, $target_id ) {
		$request = new WP_REST_Request( 'POST', '/wp/v2/block-renderer/vk-blocks/page-content' );
		$request->set_param( 'name', 'vk-blocks/page-content' );
		$request->set_param( 'post_id', $post_id );
		$request->set_param( 'attributes', array( 'TargetPost' => $target_id ) );

		$response = ( new WP_REST_Block_Renderer_Controller( 'wp/v2' ) )->get_item( $request );

		$this->assertSame( 200, $response->get_status() );
		return $response->get_data()['rendered'];
	}

	/**
	 * Another page is shown in every item although the query loop switches the global post.
	 * クエリーループがグローバル投稿を切り替えても、別のページは毎回表示する。
	 *
	 * @return void
	 */
	public function test_page_content_block_renders_other_page_in_every_query_loop_item() {
		$ids = $this->create_loop_pages( 'b' );

		$output = $this->render_in_main_loop( $ids['a'] );

		$this->assertSame( 3, substr_count( $output, 'Loop target body' ), $output );
	}

	/**
	 * The page whose content is being processed is not inserted into its own query loop.
	 * クエリーループの中でも、本文を処理中のページ自身は差し込まない。
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_outer_page_in_query_loop() {
		$ids = $this->create_loop_pages( 'a' );

		$output = $this->render_in_main_loop( $ids['a'] );

		$this->assertSame( 1, substr_count( $output, 'Page A marker' ), $output );
		$this->assertSame( 0, substr_count( $output, 'vk_pageContent-id-' . $ids['a'] ), $output );
	}

	/**
	 * A page processed by a nested core/post-content is skipped only until that pass finishes.
	 * 入れ子の core/post-content が処理中のページは差し込まず、処理が終わったあとは差し込める。
	 *
	 * @return void
	 */
	public function test_page_content_block_tracks_nested_post_content() {
		$page_b_id = $this->create_page( '' );
		wp_update_post(
			array(
				'ID'           => $page_b_id,
				'post_content' => '<!-- wp:paragraph --><p>Nested body</p><!-- /wp:paragraph -->' . $this->page_content_block( $page_b_id ),
			)
		);
		$loop = $this->query_loop( array( $page_b_id ), '<!-- wp:post-content /-->' );

		$test_cases = array(
			array(
				'test_condition_name' => 'クエリーループの中の core/post-content だけ => B の本文は 1 回',
				'content'             => $loop,
				'expected'            => 1,
			),
			array(
				'test_condition_name' => 'クエリーループの後ろに B を指定したブロックがある => B の本文は 2 回',
				'content'             => $loop . $this->page_content_block( $page_b_id ),
				'expected'            => 2,
			),
		);

		foreach ( $test_cases as $case ) {
			$page_a_id = $this->create_page( $case['content'] );

			$output = $this->render_in_main_loop( $page_a_id );

			$this->assertSame( $case['expected'], substr_count( $output, 'Nested body' ), $case['test_condition_name'] );
		}
	}

	/**
	 * A record left by a failed `the_content` pass does not hide later renders.
	 * 例外で終わった `the_content` の記録が、後の表示を消さない。
	 *
	 * @return void
	 */
	public function test_page_content_block_ignores_post_left_by_failed_the_content() {
		global $wp_current_filter;
		$page_a_id = $this->create_page( '<p>Left page marker</p>' );
		$page_b_id = $this->create_page( $this->page_content_block( $page_a_id ) );
		$filters   = $wp_current_filter;
		$thrower   = function () {
			throw new RuntimeException( 'Expected test exception.' );
		};
		add_filter( 'the_content', $thrower, 20 );
		try {
			$this->render_in_main_loop( $page_a_id );
			$this->fail( 'The test filter should throw.' );
		} catch ( RuntimeException $exception ) {
			$this->assertSame( 'Expected test exception.', $exception->getMessage() );
		} finally {
			remove_filter( 'the_content', $thrower, 20 );
			// WordPress does not restore its filter stack after an exception, so restore it here.
			// WordPress は例外後にフィルターの記録を戻さないため、ここで戻す。
			$wp_current_filter = $filters;
			wp_reset_postdata();
		}

		$outside = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_a_id ) );
		$inside  = $this->render_in_main_loop( $page_b_id );

		$this->assertStringContainsString( 'Left page marker', $outside, 'the_content の外' );
		$this->assertStringContainsString( 'Left page marker', $inside, '別のページの the_content の中' );
	}

	/**
	 * REST content.rendered shows another page in the query loop without a warning.
	 * REST の content.rendered では、クエリーループ内の別ページを警告なしで表示する。
	 *
	 * @return void
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_page_content_block_renders_query_loop_in_rest_content() {
		define( 'REST_REQUEST', true );
		$ids = $this->create_loop_pages( 'b' );

		$response = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/pages/' . $ids['a'] ) );
		$output   = $response->get_data()['content']['rendered'];

		$this->assertSame( 3, substr_count( $output, 'Loop target body' ), $output );
		$this->assertStringNotContainsString( 'cannot be displayed here', $output );
	}

	/**
	 * A query loop inside the inserted page renders without a warning in the REST block renderer.
	 * REST のブロックレンダラーで差し込んだページ内のクエリーループは、警告なしで表示する。
	 *
	 * @return void
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_page_content_block_renders_query_loop_of_target_in_rest_block_renderer() {
		define( 'REST_REQUEST', true );
		$edited_id = $this->create_page( '' );
		$ids       = $this->create_loop_pages( 'b' );

		// Insert the page that has the query loop.
		// 差し込むのは、クエリーループを持つページ。
		$output = $this->render_in_block_renderer( $edited_id, $ids['a'] );

		$this->assertSame( 3, substr_count( $output, 'Loop target body' ), $output );
		$this->assertStringNotContainsString( 'cannot be displayed here', $output );
	}

	/**
	 * The REST block renderer stops a reference from the inserted page back to the edited page.
	 * REST のブロックレンダラーで、差し込んだページから編集中のページへ戻る参照を止める。
	 *
	 * @return void
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_page_content_block_stops_reference_back_to_edited_page_in_rest_block_renderer() {
		define( 'REST_REQUEST', true );
		$page_a_id = $this->create_page( '<p>Edited page marker</p>' );
		$page_b_id = $this->create_page( '<p>Target page marker</p>' . $this->page_content_block( $page_a_id ) );

		$output = $this->render_in_block_renderer( $page_a_id, $page_b_id );

		$this->assertSame( 1, substr_count( $output, 'Target page marker' ), $output );
		$this->assertSame( 0, substr_count( $output, 'Edited page marker' ), $output );
		$this->assertSame( 1, substr_count( $output, 'cannot be displayed here' ), $output );
	}

	/**
	 * Text of another page passed to `the_content` without switching the post keeps its Page Content block.
	 * 投稿を切り替えずに別のページの本文を `the_content` に渡しても、固定ページ本文ブロックは表示する。
	 *
	 * @return void
	 */
	public function test_page_content_block_renders_in_text_of_another_page() {
		$page_a_id = $this->create_page( '' );
		wp_update_post(
			array(
				'ID'           => $page_a_id,
				'post_content' => '<!-- wp:paragraph --><p>Page A marker</p><!-- /wp:paragraph -->' . $this->page_content_block( $page_a_id ),
			)
		);
		$page_b_id = $this->create_page( '<!-- wp:paragraph --><p>Page B marker</p><!-- /wp:paragraph -->' );
		$page_c_id = $this->create_page( '<!-- wp:paragraph --><p>Page C marker</p><!-- /wp:paragraph -->' );

		$test_cases = array(
			array(
				'test_condition_name' => 'B を表示中に、B を指定した本文を渡す => B の本文が出る',
				'viewed'              => $page_b_id,
				'target'              => $page_b_id,
				'marker'              => 'Page B marker',
			),
			array(
				'test_condition_name' => 'C を表示中に、B を指定した本文を渡す => B の本文が出る',
				'viewed'              => $page_c_id,
				'target'              => $page_b_id,
				'marker'              => 'Page B marker',
			),
			array(
				'test_condition_name' => 'A を表示中に、自分を指定する A を指定した本文を渡す => A の本文は 1 回で止まる',
				'viewed'              => $page_a_id,
				'target'              => $page_a_id,
				'marker'              => 'Page A marker',
			),
		);

		foreach ( $test_cases as $case ) {
			$this->go_to( get_permalink( $case['viewed'] ) );

			$output = apply_filters( 'the_content', $this->page_content_block( $case['target'] ) );

			$this->assertSame( $case['viewed'], get_the_ID(), $case['test_condition_name'] );
			$this->assertSame( 1, substr_count( $output, $case['marker'] ), $case['test_condition_name'] );
		}
	}

	/**
	 * A page that targets itself is stopped even when the displayed content differs from the stored one.
	 * 表示する本文が保存内容と違っても、自分自身を指定したブロックは止める。
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_current_page_in_template_content() {
		$marker   = '<!-- wp:paragraph --><p>Self marker ]]> end</p><!-- /wp:paragraph -->';
		$nextpage = '<!-- wp:nextpage --><!--nextpage--><!-- /wp:nextpage -->';
		$more     = '<!-- wp:more --><!--more--><!-- /wp:more -->';
		$rest     = '<!-- wp:paragraph --><p>Rest</p><!-- /wp:paragraph -->';

		$test_cases = array(
			array(
				'test_condition_name' => '分割なし',
				'before'              => $marker,
				'after'               => '',
				'url_args'            => array(),
			),
			array(
				'test_condition_name' => 'nextpage の 1 ページ目',
				'before'              => $marker,
				'after'               => $nextpage . $rest,
				'url_args'            => array(),
			),
			array(
				'test_condition_name' => 'nextpage の 2 ページ目',
				'before'              => $rest . $nextpage . $marker,
				'after'               => '',
				'url_args'            => array( 'page' => 2 ),
			),
			array(
				'test_condition_name' => 'more のある個別ページ',
				'before'              => $marker,
				'after'               => $more . $rest,
				'url_args'            => array(),
			),
			array(
				'test_condition_name' => 'more のある一覧で、独自の「続きを読む」文言',
				'before'              => $marker,
				'after'               => $more . $rest,
				'url_args'            => null,
			),
		);

		foreach ( $test_cases as $case ) {
			$page_id = $this->create_page( '' );
			wp_update_post(
				array(
					'ID'           => $page_id,
					'post_content' => $case['before'] . $this->page_content_block( $page_id ) . $case['after'],
				)
			);
			if ( null === $case['url_args'] ) {
				$this->go_to( home_url( '/?s=Self&post_type=page' ) );
				$GLOBALS['wp_query']->posts      = array( get_post( $page_id ) );
				$GLOBALS['wp_query']->post_count = 1;
			} else {
				$this->go_to( add_query_arg( $case['url_args'], get_permalink( $page_id ) ) );
			}
			the_post();

			ob_start();
			the_content( 'Custom more text' );
			$output = ob_get_clean();
			wp_reset_postdata();

			$this->assertSame( 1, substr_count( $output, 'Self marker' ), $case['test_condition_name'] );
			$this->assertStringNotContainsString( 'vk_pageContent-id-' . $page_id, $output, $case['test_condition_name'] );
		}
	}

	/**
	 * A paged page that targets itself is stopped when core/post-content shows it.
	 * ページ分割したページが自分自身を指定しても、core/post-content 経由の表示で止める。
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_current_page_in_paged_post_content() {
		$page_b_id = $this->create_page( '' );
		wp_update_post(
			array(
				'ID'           => $page_b_id,
				'post_content' => '<!-- wp:paragraph --><p>Paged body ]]> end</p><!-- /wp:paragraph -->' . $this->page_content_block( $page_b_id ) . '<!-- wp:nextpage --><!--nextpage--><!-- /wp:nextpage --><!-- wp:paragraph --><p>Rest</p><!-- /wp:paragraph -->',
			)
		);
		$page_a_id = $this->create_page( $this->query_loop( array( $page_b_id ), '<!-- wp:post-content /-->' ) );

		$output = $this->render_in_main_loop( $page_a_id );

		$this->assertSame( 1, substr_count( $output, 'Paged body' ), $output );
		$this->assertStringNotContainsString( 'vk_pageContent-id-' . $page_b_id, $output );
	}

	/**
	 * REST content.rendered stops a self reference behind a "more" tag inside a group.
	 * REST の content.rendered では、グループ内の more より後ろにある自己参照も止める。
	 *
	 * @return void
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_page_content_block_stops_current_page_in_split_rest_content() {
		define( 'REST_REQUEST', true );
		$page_id = $this->create_page( '' );
		wp_update_post(
			array(
				'ID'           => $page_id,
				'post_content' => '<!-- wp:group --><div class="wp-block-group"><!-- wp:paragraph --><p>Split body</p><!-- /wp:paragraph --><!-- wp:more --><!--more--><!-- /wp:more -->' . $this->page_content_block( $page_id ) . '</div><!-- /wp:group -->',
			)
		);

		$response = rest_do_request( new WP_REST_Request( 'GET', '/wp/v2/pages/' . $page_id ) );
		$output   = $response->get_data()['content']['rendered'];

		$this->assertSame( 1, substr_count( $output, 'Split body' ), $output );
		$this->assertSame( 1, substr_count( $output, 'cannot be displayed here' ), $output );
	}

	/**
	 * Only the stored content of the post, or a part split at "nextpage" or "more", is recognized.
	 * 保存された本文と、nextpage・more で分けた断片だけを本文とみなす。
	 *
	 * @return void
	 */
	public function test_vk_blocks_page_content_is_post_content() {
		$paged = "<p>First</p>\n<!-- wp:nextpage -->\n<!--nextpage-->\n<!-- /wp:nextpage -->\n<p>Second</p>";
		$more  = "<p>Teaser</p>\n<!-- wp:more -->\n<!--more-->\n<!-- /wp:more -->\n<p>Rest</p>";

		$test_cases = array(
			array(
				'test_condition_name' => '保存された本文 => true',
				'post_content'        => 'Own body',
				'content'             => 'Own body',
				'expected'            => true,
			),
			array(
				'test_condition_name' => '本文の後ろに追記 => true',
				'post_content'        => 'Own body',
				'content'             => 'Own body and links',
				'expected'            => true,
			),
			array(
				'test_condition_name' => ']]> を置き換えた本文 => true',
				'post_content'        => 'Own ]]> body',
				'content'             => 'Own ]]&gt; body',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'nextpage の 1 ページ目 => true',
				'post_content'        => $paged,
				'content'             => "<p>First</p>\n",
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'nextpage の 2 ページ目 => true',
				'post_content'        => $paged,
				'content'             => "\n<p>Second</p>",
				'expected'            => true,
			),
			array(
				'test_condition_name' => '先頭の nextpage の後ろ => true',
				'post_content'        => '<!--nextpage--><p>First</p>',
				'content'             => '<p>First</p>',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'more の前 => true',
				'post_content'        => $more,
				'content'             => "<p>Teaser</p>\n\n<a>more</a>",
				'expected'            => true,
			),
			array(
				'test_condition_name' => '一覧でタグが整えられた more の前 => true',
				'post_content'        => '<p>a<br>b</p><!--more--><p>Rest</p>',
				'content'             => '<p>a<br />b</p> <a>more</a>',
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'more の後ろ => true',
				'post_content'        => $more,
				'content'             => "\n\n<p>Rest</p>",
				'expected'            => true,
			),
			array(
				'test_condition_name' => 'more の後ろが改行だけ => 改行で始まる別の文字列は false',
				'post_content'        => "<p>Teaser</p><!--more-->\n",
				'content'             => "\nOther text",
				'expected'            => false,
			),
			array(
				'test_condition_name' => '別の文字列 => false',
				'post_content'        => $paged,
				'content'             => 'Other text',
				'expected'            => false,
			),
			array(
				'test_condition_name' => '空文字 => false',
				'post_content'        => 'Own body',
				'content'             => '',
				'expected'            => false,
			),
			array(
				'test_condition_name' => 'null => false',
				'post_content'        => 'Own body',
				'content'             => null,
				'expected'            => false,
			),
			array(
				'test_condition_name' => '配列 => false',
				'post_content'        => 'Own body',
				'content'             => array( 'Own body' ),
				'expected'            => false,
			),
			array(
				'test_condition_name' => '本文が空の投稿 => false',
				'post_content'        => '',
				'content'             => 'Other text',
				'expected'            => false,
			),
		);

		foreach ( $test_cases as $case ) {
			$post = new WP_Post( (object) array( 'post_content' => $case['post_content'] ) );

			$actual = vk_blocks_page_content_is_post_content( $case['content'], $post );

			$this->assertSame( $case['expected'], $actual, $case['test_condition_name'] );
		}
	}

	/**
	 * The `the_content` callback only records, without generating post data.
	 * `the_content` のコールバックは記録だけを行い、投稿データを生成しない。
	 *
	 * @return void
	 */
	public function test_vk_blocks_page_content_track_the_content() {
		global $vk_blocks_page_content_the_content_records, $wp_actions;
		$page_id        = $this->create_page( 'Own body' );
		$actions_backup = $wp_actions;
		$records_backup = $vk_blocks_page_content_the_content_records;
		$generated      = 0;
		$counter        = static function ( $pages ) use ( &$generated ) {
			++$generated;
			return $pages;
		};

		$test_cases = array(
			array(
				'test_condition_name' => '投稿と文字列',
				'post_id'             => $page_id,
				'content'             => 'Other text',
			),
			array(
				'test_condition_name' => 'グローバル投稿なし',
				'post_id'             => 0,
				'content'             => 'Other text',
			),
			array(
				'test_condition_name' => '文字列でない値',
				'post_id'             => $page_id,
				'content'             => null,
			),
		);

		try {
			// Before `the_post`, reading the content would generate post data.
			// `the_post` の前は、本文を読むと投稿データが生成される。
			unset( $wp_actions['the_post'] );
			add_filter( 'content_pagination', $counter );

			foreach ( $test_cases as $case ) {
				$GLOBALS['post'] = $case['post_id'] ? get_post( $case['post_id'] ) : null;

				list( $actual, $errors ) = $this->capture_errors(
					static function () use ( $case ) {
						return vk_blocks_page_content_track_the_content( $case['content'] );
					}
				);

				$record = end( $vk_blocks_page_content_the_content_records );
				$this->assertSame( array(), $errors, $case['test_condition_name'] );
				$this->assertSame( $case['content'], $actual, $case['test_condition_name'] );
				$this->assertSame( $case['post_id'], $record['post_id'], $case['test_condition_name'] );
				$this->assertSame( $case['content'], $record['content'], $case['test_condition_name'] );
			}
			$this->assertSame( 0, $generated );
		} finally {
			remove_filter( 'content_pagination', $counter );
			$wp_actions                                 = $actions_backup;
			$vk_blocks_page_content_the_content_records = $records_backup;
			unset( $GLOBALS['post'] );
		}
	}

	/**
	 * Text of another page renders without errors or changes when the post data globals are broken.
	 * 投稿データのグローバル変数が欠けていても、別のページの本文はエラーも状態の変化もなく表示する。
	 *
	 * @return void
	 */
	public function test_page_content_block_renders_with_broken_post_data_globals() {
		$page_a_id = $this->create_page( 'Own body' );
		$page_b_id = $this->create_page( '<!-- wp:paragraph --><p>Page B marker</p><!-- /wp:paragraph -->' );
		$names     = array( 'page', 'more', 'preview', 'pages', 'multipage' );

		// "unset" lists removed globals, "set" lists overwritten ones.
		// unset は削除する変数、set は上書きする値。
		$test_cases = array(
			'pages なし'          => array( 'unset' => array( 'pages' ) ),
			'pages が null'       => array( 'set' => array( 'pages' => null ) ),
			'pages が文字列'      => array( 'set' => array( 'pages' => 'text' ) ),
			'pages が空配列'      => array( 'set' => array( 'pages' => array() ) ),
			'pages の中身が null' => array( 'set' => array( 'pages' => array( null ) ) ),
			'page なし'           => array( 'unset' => array( 'page' ) ),
			'page が 0'           => array( 'set' => array( 'page' => 0 ) ),
			'page が数値でない'   => array( 'set' => array( 'page' => 'abc' ) ),
			'page が配列'         => array( 'set' => array( 'page' => array( 1 ) ) ),
			'more なし'           => array( 'unset' => array( 'more' ) ),
			'preview なし'        => array( 'unset' => array( 'preview' ) ),
			'multipage なし'      => array( 'unset' => array( 'multipage' ) ),
			'すべてなし'          => array( 'unset' => $names ),
		);

		foreach ( $test_cases as $condition => $case ) {
			$this->go_to( get_permalink( $page_a_id ) );
			the_post();
			$backup = array_intersect_key( $GLOBALS, array_flip( $names ) );
			try {
				foreach ( isset( $case['unset'] ) ? $case['unset'] : array() as $name ) {
					unset( $GLOBALS[ $name ] );
				}
				foreach ( isset( $case['set'] ) ? $case['set'] : array() as $name => $value ) {
					$GLOBALS[ $name ] = $value;
				}
				$before = array_intersect_key( $GLOBALS, array_flip( $names ) );

				list( $output, $errors ) = $this->capture_errors(
					function () use ( $page_b_id ) {
						return apply_filters( 'the_content', $this->page_content_block( $page_b_id ) );
					}
				);

				$this->assertSame( array(), $errors, $condition );
				$this->assertSame( 1, substr_count( $output, 'Page B marker' ), $condition );
				$this->assertSame( $before, array_intersect_key( $GLOBALS, array_flip( $names ) ), $condition );
			} finally {
				foreach ( $names as $name ) {
					unset( $GLOBALS[ $name ] );
				}
				foreach ( $backup as $name => $value ) {
					$GLOBALS[ $name ] = $value;
				}
				wp_reset_postdata();
			}
		}
	}

	/**
	 * Runs a callback and collects the PHP errors raised during it.
	 *
	 * @param callable $callback Callback to run.
	 * @return array Return value of the callback and the error messages.
	 */
	private function capture_errors( $callback ) {
		$errors = array();
		set_error_handler(
			static function ( $severity, $message ) use ( &$errors ) {
				$errors[] = $message;
				return true;
			}
		);
		try {
			$result = $callback();
		} finally {
			restore_error_handler();
		}
		return array( $result, $errors );
	}

	/**
	 * A to B to A content references stop when A is encountered for the second time.
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_mutual_page_recursion() {
		$page_a_id = $this->create_page( '' );
		$page_b_id = $this->create_page( '' );
		wp_update_post(
			array(
				'ID'           => $page_a_id,
				'post_content' => '<!-- wp:paragraph --><p>Page A marker</p><!-- /wp:paragraph --><!-- wp:vk-blocks/page-content {"TargetPost":' . $page_b_id . '} /-->',
			)
		);
		wp_update_post(
			array(
				'ID'           => $page_b_id,
				'post_content' => '<!-- wp:paragraph --><p>Page B marker</p><!-- /wp:paragraph --><!-- wp:vk-blocks/page-content {"TargetPost":' . $page_a_id . '} /-->',
			)
		);
		$output = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_a_id ) );
		$this->assertSame( 1, substr_count( $output, 'Page A marker' ) );
		$this->assertSame( 1, substr_count( $output, 'Page B marker' ) );
		$this->assertSame( 1, substr_count( $output, 'vk_pageContent-id-' . $page_a_id ) );
	}

	/**
	 * Repeated renders of a page after the previous render has completed remain available.
	 *
	 * @return void
	 */
	public function test_page_content_block_allows_repeated_non_recursive_renders() {
		$page_id = $this->create_page( '<!-- wp:paragraph --><p>Repeated page</p><!-- /wp:paragraph -->' );

		$first  = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_id ) );
		$second = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_id ) );

		$this->assertStringContainsString( 'Repeated page', $first );
		$this->assertStringContainsString( 'Repeated page', $second );
	}

	/**
	 * Separate Page Content blocks can render separate pages in sequence.
	 *
	 * @return void
	 */
	public function test_page_content_block_renders_separate_pages_in_sequence() {
		$page_a_id = $this->create_page( '<p>First page marker</p>' );
		$page_b_id = $this->create_page( '<p>Second page marker</p>' );
		$first = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_a_id ) );
		$second = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_b_id ) );
		$this->assertStringContainsString( 'First page marker', $first );
		$this->assertStringContainsString( 'Second page marker', $second );
	}

	/**
	 * Verify that rendering the current page outside its content still displays it.
	 *
	 * @return void
	 */
	public function test_page_content_block_renders_current_page_outside_the_content_filter() {
		$page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => 'Current page body',
			)
		);
		$this->go_to( get_permalink( $page_id ) );
		$GLOBALS['post'] = get_post( $page_id );

		$parsed_block = parse_blocks( '<!-- wp:vk-blocks/page-content {"TargetPost":' . $page_id . '} /-->' )[0];
		$output = render_block( $parsed_block );

		$this->assertStringContainsString( 'Current page body', $output );
		wp_reset_postdata();
	}

	/**
	 * Verify that rendering the current page in its content filter is stopped.
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_current_page_inside_the_content_filter() {
		$page_id = self::factory()->post->create(
			array(
				'post_type'    => 'page',
				'post_status'  => 'publish',
				'post_content' => 'Current page body',
			)
		);
		$content = '<!-- wp:paragraph --><p>Current page marker</p><!-- /wp:paragraph --><!-- wp:vk-blocks/page-content {"TargetPost":' . $page_id . '} /-->';
		wp_update_post( array( 'ID' => $page_id, 'post_content' => $content ) );
		$this->go_to( get_permalink( $page_id ) );
		$GLOBALS['post'] = get_post( $page_id );

		$output = apply_filters( 'the_content', $content );

		$this->assertSame( 1, substr_count( $output, 'Current page marker' ) );
		$this->assertSame( 0, substr_count( $output, 'vk_pageContent-id-' . $page_id ) );
		wp_reset_postdata();
	}

	/**
	 * Verify query-loop content does not repeat its current page.
	 *
	 * @return void
	 */
	public function test_page_content_block_stops_current_page_in_non_singular_content() {
		$page_id = $this->create_page( '<p>Loop page marker</p>' );
		$content = '<!-- wp:paragraph --><p>Loop page marker</p><!-- /wp:paragraph --><!-- wp:vk-blocks/page-content {"TargetPost":' . $page_id . '} /-->';
		wp_update_post( array( 'ID' => $page_id, 'post_content' => $content ) );
		$this->go_to( home_url( '/?s=loop' ) );
		$this->assertFalse( is_singular() );
		$GLOBALS['post'] = get_post( $page_id );
		$output = apply_filters( 'the_content', $content );
		$this->assertSame( 1, substr_count( $output, 'Loop page marker' ) );
		$this->assertSame( 0, substr_count( $output, 'vk_pageContent-id-' . $page_id ) );
		wp_reset_postdata();
	}

	/**
	 * A failed render must release its recursion guard.
	 *
	 * @return void
	 */
	public function test_page_content_block_releases_rendering_id_after_exception() {
		$page_id = $this->create_page( '<p>Retry marker</p>' );
		$filter = function () {
			throw new RuntimeException( 'Expected test exception.' );
		};
		add_filter( 'vk_page_content', $filter, 99 );
		try {
			vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_id ) );
			$this->fail( 'The test filter should throw.' );
		} catch ( RuntimeException $exception ) {
			$this->assertSame( 'Expected test exception.', $exception->getMessage() );
		} finally {
			remove_filter( 'vk_page_content', $filter, 99 );
		}
		$output = vk_blocks_page_content_render_callback( array( 'TargetPost' => $page_id ) );
		$this->assertStringContainsString( 'Retry marker', $output );
	}

	/**
	 * REST のブロックレンダラーで投稿 ID と同じページを指定した場合に表示を止める。
	 *
	 * @return void
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_page_content_block_stops_self_target_in_rest_block_renderer() {
		define( 'REST_REQUEST', true );
		$page_id = $this->create_page( 'Current page body' );
		$request = new WP_REST_Request( 'POST', '/wp/v2/block-renderer/vk-blocks/page-content' );
		$request->set_param( 'name', 'vk-blocks/page-content' );
		$request->set_param( 'post_id', $page_id );
		$request->set_param( 'attributes', array( 'TargetPost' => $page_id ) );

		$response = ( new WP_REST_Block_Renderer_Controller( 'wp/v2' ) )->get_item( $request );

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringContainsString( 'cannot be displayed here', $response->get_data()['rendered'] );
	}
}
