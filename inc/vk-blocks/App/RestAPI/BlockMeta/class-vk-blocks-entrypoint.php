<?php
/**
 * VK Blocks REST API Init Actions
 *
 * @package vk_blocks
 */

use VektorInc\VK_Term_Color\VkTermColor;

/**
 * Vk_Blocks_EntryPoint
 */
class Vk_Blocks_EntryPoint {
	/**
	 * Constructor
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'vk_blocks_rest_api_init' ) );
	}

	/**
	 * Vk Blocks Rest Api Init
	 *
	 * @return void
	 */
	public function vk_blocks_rest_api_init() {
		register_rest_route(
			'vk-blocks/v1',
			'/update_vk_blocks_options',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_vk_blocks_options' ),
					'permission_callback' => function () {
						return current_user_can( 'edit_theme_options' );
					},
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'update_vk_blocks_options' ),
					'permission_callback' => function () {
						return current_user_can( 'edit_theme_options' );
					},
				),
			)
		);
		register_rest_route(
			'vk-blocks/v1',
			'/get_post_single_term_info',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'get_post_single_term_info' ),
					/**
					 * 操作権限に加えて、指定された投稿の取得権限を確認する。
					 * Check endpoint access and permission for the requested post.
					 *
					 * @param WP_REST_Request $request REST リクエスト / REST request.
					 * @return bool 許可する場合は true / Whether access is allowed.
					 */
					'permission_callback' => function ( $request ) {
						return current_user_can( 'edit_theme_options' ) && $this->get_post_multiple_terms_info_permission_check( $request );
					},
					'args'                => array(
						'post_id'  => array(
							'type'     => 'integer',
							'required' => true,
						),
						'taxonomy' => array(
							'type' => 'string',
						),
					),
				),
			)
		);
		register_rest_route(
			'vk-blocks/v1',
			'/get_post_multiple_terms_info',
			array(
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'get_post_multiple_terms_info' ),
					'permission_callback' => array( $this, 'get_post_multiple_terms_info_permission_check' ),
					// 型が違う値は、WordPress 本体が 400（rest_invalid_param）で弾く.
					// WordPress core rejects values of the wrong type with 400 ( rest_invalid_param ).
					'args'                => array(
						'post_id'  => array(
							'type'     => 'integer',
							'required' => true,
						),
						'taxonomy' => array(
							'type' => 'string',
						),
					),
				),
			)
		);
		register_rest_route(
			'vk-blocks/v1',
			'/post_meta_key_viewable',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_post_meta_key_viewable' ),
					'permission_callback' => function () {
						return current_user_can( 'edit_posts' );
					},
					// 文字列でない値と空文字は、WordPress 本体が 400（rest_invalid_param）で弾く.
					// WordPress core rejects values that are not strings and empty strings with 400 ( rest_invalid_param ).
					'args'                => array(
						'key' => array(
							'type'      => 'string',
							'required'  => true,
							'minLength' => 1,
						),
					),
				),
			)
		);
	}

	/**
	 * VK Blocks Rest Get Callback
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function get_vk_blocks_options() {
		$options                   = array();
		$options['vkBlocksOption'] = VK_Blocks_Options::get_options();
		return rest_ensure_response( $options );
	}

	/**
	 * VK Blocks Rest Update Callback
	 *
	 * @param object $request — .
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function update_vk_blocks_options( $request ) {
		$json_params = $request->get_json_params();
		update_option( 'vk_blocks_options', $json_params['vkBlocksOption'] );
		return rest_ensure_response(
			array(
				'success' => true,
			)
		);
	}

	/**
	 * Whether the value of the custom field may be shown on the public page
	 * カスタムフィールドの値を、公開ページに出してよいかを返す
	 *
	 * The editor uses this to decide whether to show the notice under the custom field name.
	 * Only the decision of vk_blocks_is_post_meta_key_viewable() is returned ( the site's filter is included ); no meta value is read.
	 * エディタが、カスタムフィールド名の下の注意書きを出すかを決めるために使う.
	 * vk_blocks_is_post_meta_key_viewable() の判定（サイトのフィルターも反映）だけを返し、カスタムフィールドの値は読まない.
	 *
	 * @param WP_REST_Request $request Request with the custom field name in "key". "key" にカスタムフィールド名が入ったリクエスト.
	 * @return \WP_REST_Response Response with "viewable" ( bool ). "viewable"（真偽）を持つ応答.
	 */
	public function get_post_meta_key_viewable( $request ) {
		return rest_ensure_response(
			array(
				'viewable' => vk_blocks_is_post_meta_key_viewable( $request->get_param( 'key' ) ),
			)
		);
	}

	/**
	 * VK Term Color Callback
	 *
	 * When a taxonomy is given and it may not be shown on the public page, the same answer as "not found" is returned.
	 * When no taxonomy is given, the first taxonomy with terms is chosen from the ones that may be shown on the public page.
	 * 指定されたタクソノミーが公開ページに出せないときは、見つからない場合と同じ応答を返す.
	 * 指定がないときは、公開ページに出せるタクソノミーのうち、タームがある最初のものを選ぶ.
	 *
	 * @param object $request — .
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_post_single_term_info( $request ) {

		$args     = array();
		$taxonomy = $request->get_param( 'taxonomy' );
		if ( $taxonomy ) {
			// 公開ページに出せないタクソノミー（文字列でない値を含む）は、存在しない場合と同じ応答にする.
			// Answer as if not found for a taxonomy that may not be shown on the public page ( including values that are not strings ).
			if ( ! vk_blocks_is_taxonomy_viewable( $taxonomy ) ) {
				return rest_ensure_response( array( 'error' => 'not found' ) );
			}
			$args['taxonomy'] = $taxonomy;
		}

		$post_id = $request->get_param( 'post_id' );
		$result  = vk_blocks_call_excluding_unviewable_taxonomies(
			static function () use ( $post_id, $args ) {
				return VkTermColor::get_post_single_term_info( $post_id, $args );
			}
		);
		if ( is_null( $result ) ) {
			return rest_ensure_response( array( 'error' => 'not found' ) );
		}
		return rest_ensure_response( $result );
	}

	/**
	 * Permission check for get_post_multiple_terms_info
	 * バッジ用のターム取得を使えるかを返す
	 *
	 * Published posts whose post type may be shown on the public page are open to everyone; other posts only to users who can edit them.
	 * 公開済みで、投稿タイプを公開ページに出せる投稿は誰でも使え、それ以外はその投稿を編集できる人だけが使える.
	 *
	 * @param object $request — .
	 * @return boolean
	 */
	public function get_post_multiple_terms_info_permission_check( $request ) {
		$post_id = $request->get_param( 'post_id' );

		// post_idが指定されていない場合は拒否
		if ( empty( $post_id ) ) {
			return false;
		}

		$post = get_post( $post_id );

		// 投稿が存在しない場合は拒否
		if ( ! $post ) {
			return false;
		}

		// 公開済みで、投稿タイプも公開ページに出せる（vk_blocks_is_post_type_viewable）投稿は許可
		// Allow published posts whose post type may be shown on the public page ( vk_blocks_is_post_type_viewable ).
		if ( 'publish' === $post->post_status && vk_blocks_is_post_type_viewable( $post->post_type ) ) {
			return true;
		}

		// 上の条件に当てはまらない投稿（公開済みでない、または投稿タイプを公開ページに出せない）は、その投稿を編集できるユーザーだけ許可
		// Allow other posts ( not published, or whose post type may not be shown on the public page ) only for users who can edit them.
		return current_user_can( 'edit_post', $post_id );
	}

	/**
	 * VK Term Color Multiple Terms Callback
	 *
	 * @param object $request — .
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_post_multiple_terms_info( $request ) {

		// VkTermColorクラスが存在するかチェック
		if ( ! class_exists( 'VektorInc\\VK_Term_Color\\VkTermColor' ) ) {
			return rest_ensure_response( array( 'error' => 'VkTermColor class not found' ) );
		}

		$post_id  = $request->get_param( 'post_id' );
		$taxonomy = $request->get_param( 'taxonomy' );

		// 投稿オブジェクトを取得
		$post = get_post( $post_id );
		if ( ! $post ) {
			return rest_ensure_response( array( 'error' => 'Post not found' ) );
		}

		// 結果を格納する配列
		$results = array();

		// 処理対象のタクソノミーを決定
		$target_taxonomies = array();
		if ( ! empty( $taxonomy ) ) {
			// 特定のタクソノミーが指定されている場合
			// 公開ページに出せないタクソノミーは、存在しない場合と同じ応答にする（存在を推測させない）.
			// Answer as if not found for a taxonomy that may not be shown on the public page, so its existence cannot be guessed.
			if ( ! vk_blocks_is_taxonomy_viewable( $taxonomy ) ) {
				return rest_ensure_response( array( 'error' => 'not found' ) );
			}
			$target_taxonomies[ $taxonomy ] = $taxonomy;
		} else {
			// 自動選択の場合：投稿に設定されているすべてのタクソノミーからタームを取得
			$taxonomies        = get_the_taxonomies( $post );
			$taxonomies        = VkTermColor::get_display_taxonomies_exclusion( $taxonomies, array( 'post_tag', 'product_type' ) );
			$target_taxonomies = array();
			// 公開ページに出せないタクソノミーは除く / Exclude taxonomies that may not be shown on the public page.
			foreach ( $taxonomies as $taxonomy_name => $value ) {
				if ( vk_blocks_is_taxonomy_viewable( $taxonomy_name ) ) {
					$target_taxonomies[ $taxonomy_name ] = $value;
				}
			}
		}

		// 各タクソノミーからタームを取得
		foreach ( $target_taxonomies as $taxonomy_name => $v ) {
			$terms = get_the_terms( $post, $taxonomy_name );

			if ( $terms && ! is_wp_error( $terms ) ) {
				foreach ( $terms as $term ) {
					$color      = VkTermColor::get_term_color( $term->term_id );
					$text_color = VkTermColor::get_dynamic_text_color( $color );
					$term_url   = get_term_link( $term );

					if ( is_wp_error( $term_url ) ) {
						$term_url = '';
					}

					$results[] = array(
						'term_id'    => $term->term_id,
						'term_name'  => $term->name,
						'color'      => $color,
						'term_url'   => $term_url,
						'text_color' => $text_color,
						'taxonomy'   => $taxonomy_name,
					);
				}
				// 最初のタクソノミーのみ処理（元のロジックに合わせる）
				break;
			}
		}

		if ( empty( $results ) ) {
			return rest_ensure_response( array( 'error' => 'not found' ) );
		}

		return rest_ensure_response( $results );
	}
}
