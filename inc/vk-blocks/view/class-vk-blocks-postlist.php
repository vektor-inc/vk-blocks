<?php
/**
 * Class VK Blocks PostList
 *
 * @package vk_blocks
 */

use VektorInc\VK_Component\VK_Component_Posts;

/**
 * VK Blocks PostList
 */
class Vk_Blocks_PostList {

	/**
	 * Return html to display latest post list.
	 *
	 * @param array  $attributes attributes.
	 * @param object $wp_query wp_query.
	 * @param array  $options_loop options loop.
	 *
	 * @return string
	 */
	public static function render_post_list( $attributes, $wp_query, $options_loop ) {

		if ( ! empty( $attributes['className'] ) ) {
			$options_loop['class_loop_outer'] .= ' ' . esc_attr( $attributes['className'] );
		}

		if ( ! isset( $wp_query ) || false === $wp_query || 'false' === $wp_query || empty( $wp_query->posts ) ) {
			return wp_kses_post( self::get_render_no_post( $wp_query, $attributes ) );
		}
		$options = array(
			'layout'                     => esc_html( $attributes['layout'] ),
			'slug'                       => '',
			'display_image'              => esc_html( $attributes['display_image'] ),
			'display_image_overlay_term' => esc_html( $attributes['display_image_overlay_term'] ),
			'display_excerpt'            => esc_html( $attributes['display_excerpt'] ),
			'display_author'             => esc_html( $attributes['display_author'] ),
			'display_date'               => esc_html( $attributes['display_date'] ),
			'display_modified'           => esc_html( $attributes['display_modified'] ),
			'display_new'                => esc_html( $attributes['display_new'] ),
			'display_taxonomies'         => esc_html( $attributes['display_taxonomies'] ),
			'display_btn'                => esc_html( $attributes['display_btn'] ),
			'image_default_url'          => esc_url( VK_BLOCKS_URL . 'images/no-image.png' ),
			'overlay'                    => false,
			'new_text'                   => esc_html( $attributes['new_text'] ),
			'new_date'                   => esc_html( $attributes['new_date'] ),
			'btn_text'                   => esc_html( $attributes['btn_text'] ),
			'btn_align'                  => esc_html( $attributes['btn_align'] ),
			'col_xs'                     => esc_html( $attributes['col_xs'] ),
			'col_sm'                     => esc_html( $attributes['col_sm'] ),
			'col_md'                     => esc_html( $attributes['col_md'] ),
			'col_lg'                     => esc_html( $attributes['col_lg'] ),
			'col_xl'                     => esc_html( $attributes['col_xl'] ),
			'col_xxl'                    => esc_html( $attributes['col_xxl'] ),
			'class_outer'                => '',
			'class_title'                => '',
			'body_prepend'               => '',
			'body_append'                => '',
			'vkb_hidden'                 => isset( $attributes['vkb_hidden'] ) ? esc_attr( $attributes['vkb_hidden'] ) : '',
			'vkb_hidden_xxl'             => isset( $attributes['vkb_hidden_xxl'] ) ? esc_attr( $attributes['vkb_hidden_xxl'] ) : '',
			'vkb_hidden_xl'              => isset( $attributes['vkb_hidden_xl'] ) ? esc_attr( $attributes['vkb_hidden_xl'] ) : '',
			'vkb_hidden_xl_v2'           => isset( $attributes['vkb_hidden_xl_v2'] ) ? esc_attr( $attributes['vkb_hidden_xl_v2'] ) : '',
			'vkb_hidden_lg'              => isset( $attributes['vkb_hidden_lg'] ) ? esc_attr( $attributes['vkb_hidden_lg'] ) : '',
			'vkb_hidden_md'              => isset( $attributes['vkb_hidden_md'] ) ? esc_attr( $attributes['vkb_hidden_md'] ) : '',
			'vkb_hidden_sm'              => isset( $attributes['vkb_hidden_sm'] ) ? esc_attr( $attributes['vkb_hidden_sm'] ) : '',
			'vkb_hidden_xs'              => isset( $attributes['vkb_hidden_xs'] ) ? esc_attr( $attributes['vkb_hidden_xs'] ) : '',
			'marginTop'                  => isset( $attributes['marginTop'] ) ? esc_attr( $attributes['marginTop'] ) : '',
			'marginBottom'               => isset( $attributes['marginBottom'] ) ? esc_attr( $attributes['marginBottom'] ) : '',
		);

		// 公開ページに出せないタクソノミーのタームは、分類の表示、1 つだけ出すターム（画像の上・テキスト形式）、投稿の class に出さない.
		// Terms of taxonomies that may not be shown on the public page are left out of the taxonomy list, the single term label ( on the image or in the text layout ) and the post classes.
		$elm = vk_blocks_call_excluding_unviewable_taxonomies(
			static function () use ( $wp_query, $options, $options_loop ) {
				return VK_Component_Posts::get_loop( $wp_query, $options, $options_loop );
			}
		);

		wp_reset_postdata();

		return $elm;
	}

	/**
	 * Is Array Exist
	 *
	 * @param array $arr array.
	 *
	 * @return bool
	 */
	private function is_array_exist( $arr ) {
		if ( ! $arr ) {
			return false;
		}
		return true;
	}

	/**
	 * Format Terms
	 *
	 * 絞り込むタームを tax_query の句に変換する。
	 * 選んだ投稿タイプに付いていて、公開ページに出せる分類のタームだけを条件に入れる。
	 * Convert the terms to include into tax_query clauses.
	 * Only terms of taxonomies that belong to the selected post types and may be shown on the public page are used.
	 *
	 * @param array  $tax_query_relation : AND or OR.
	 * @param array  $is_checked_terms : checked terms. チェックされたタームidの配列.
	 * @param string $post_type Post type.
	 *
	 * @return array $return : tax_query
	 */
	private static function format_terms( $tax_query_relation, $is_checked_terms, $post_type ) {
		$return = array(
			'relation' => $tax_query_relation,
		);

		foreach ( $is_checked_terms as $term_id ) {
			$term = get_term( $term_id );
			if ( ! $term || is_wp_error( $term ) ) {
				continue; // Skip invalid or non-existent terms
			}
			$post_type_taxonomies = get_object_taxonomies( $post_type );

			// 公開ページに出せない分類のタームは、投稿タイプに付いていない分類のタームと同じく読み飛ばす.
			// Skip terms of taxonomies that may not be shown on the public page, in the same way as terms of taxonomies the post type does not have.
			if ( in_array( $term->taxonomy, $post_type_taxonomies, true ) && vk_blocks_is_taxonomy_viewable( $term->taxonomy ) ) {
				$new_array = array(
					'taxonomy' => $term->taxonomy,
					'field'    => 'term_id',
					'terms'    => $term_id,
				);
				$return[]  = $new_array;
			}
		}
		return $return;
	}

	/**
	 * Format Exclude Terms
	 *
	 * 除外するタームを tax_query の NOT IN 句に変換する。
	 * 同一タクソノミーのタームはまとめて 1 つの NOT IN 句にし、各句は AND で連結する。
	 * 選んだ投稿タイプに付いていて、公開ページに出せる分類のタームだけを条件に入れる。
	 * Convert terms to be excluded into NOT IN clauses of tax_query.
	 * Terms belonging to the same taxonomy are grouped into a single NOT IN clause, and each clause is joined with AND.
	 * Only terms of taxonomies that belong to the selected post types and may be shown on the public page are used.
	 *
	 * @param array        $exclusion_terms : term ids to exclude. 除外するタームidの配列.
	 * @param array|string $post_type Post type(s).
	 *
	 * @return array $return : NOT IN clauses for tax_query.
	 */
	private static function format_exclude_terms( $exclusion_terms, $post_type ) {
		// タクソノミーごとに除外タームをまとめる / Group exclusion terms by taxonomy.
		$grouped_terms = array();

		// 投稿タイプのタクソノミー一覧はループ内で不変なので一度だけ取得する。
		// The post type's taxonomies are invariant within the loop, so fetch them once.
		$post_type_taxonomies = get_object_taxonomies( $post_type );

		foreach ( $exclusion_terms as $term_id ) {
			$term = get_term( $term_id );
			if ( ! $term || is_wp_error( $term ) ) {
				continue; // 不正なタームや存在しないタームはスキップ / Skip invalid or non-existent terms.
			}

			// 対象投稿タイプに属し、公開ページに出せるタクソノミーのタームのみ対象 / Only terms whose taxonomy belongs to the target post type and may be shown on the public page.
			if ( in_array( $term->taxonomy, $post_type_taxonomies, true ) && vk_blocks_is_taxonomy_viewable( $term->taxonomy ) ) {
				$grouped_terms[ $term->taxonomy ][] = $term_id;
			}
		}

		// タクソノミーごとに NOT IN 句を生成 / Build a NOT IN clause per taxonomy.
		$return = array();
		foreach ( $grouped_terms as $taxonomy => $term_ids ) {
			$return[] = array(
				'taxonomy' => $taxonomy,
				'field'    => 'term_id',
				'terms'    => $term_ids,
				'operator' => 'NOT IN',
			);
		}
		return $return;
	}

	/**
	 * Build Tax Query
	 *
	 * 絞り込み（include）と除外（exclude）の tax_query を組み立てて返す。
	 * 両方指定された場合は AND で連結する。
	 * Build the tax_query from the include and exclude conditions.
	 * When both are specified, they are joined with AND.
	 *
	 * @param string       $tax_query_relation : AND or OR ( relation for include terms ).
	 * @param array        $is_checked_terms : term ids to include. 絞り込むタームidの配列.
	 * @param array        $exclusion_terms : term ids to exclude. 除外するタームidの配列.
	 * @param array|string $post_type Post type(s).
	 *
	 * @return array $tax_query.
	 */
	private static function build_tax_query( $tax_query_relation, $is_checked_terms, $exclusion_terms, $post_type ) {
		// 絞り込み句を生成（relation のみで実句が無い場合は空扱い） / Build include clauses ( treated as empty when only relation exists ).
		$include_query   = ! empty( $is_checked_terms ) ? self::format_terms( $tax_query_relation, $is_checked_terms, $post_type ) : array();
		$include_clauses = array();
		foreach ( $include_query as $key => $value ) {
			if ( 'relation' !== $key ) {
				$include_clauses[] = $value;
			}
		}

		// 除外句を生成 / Build exclude clauses.
		$exclude_clauses = ! empty( $exclusion_terms ) ? self::format_exclude_terms( $exclusion_terms, $post_type ) : array();

		$has_include = ! empty( $include_clauses );
		$has_exclude = ! empty( $exclude_clauses );

		// どちらも無い場合は空の tax_query / Empty tax_query when neither is set.
		if ( ! $has_include && ! $has_exclude ) {
			return array();
		}

		// 絞り込みのみの場合は従来通りの構造を返す / Return the conventional structure when only include is set.
		if ( $has_include && ! $has_exclude ) {
			return $include_query;
		}

		// 除外のみの場合は除外句を AND で連結 / Join exclude clauses with AND when only exclude is set.
		if ( ! $has_include && $has_exclude ) {
			return array_merge( array( 'relation' => 'AND' ), $exclude_clauses );
		}

		// 絞り込み・除外の両方がある場合は、絞り込みサブクエリと除外句を AND で連結 / Join the include sub-query and exclude clauses with AND when both are set.
		return array_merge(
			array(
				'relation' => 'AND',
				$include_query,
			),
			$exclude_clauses
		);
	}

	/**
	 * Get Loop Query
	 *
	 * 表示条件から投稿リスト共通の問い合わせを組み立てる。
	 * Build the shared post list query from the display conditions.
	 *
	 * @param array $attributes attributes.
	 *
	 * @return WP_Query|bool WP_Query object or false.
	 */
	public static function get_loop_query( $attributes ) {

		// 公開ページに出せる投稿タイプだけを使う / Use only the post types that may be shown on the public page.
		$saved_post_types     = isset( $attributes['isCheckedPostType'] ) && is_string( $attributes['isCheckedPostType'] ) ? json_decode( $attributes['isCheckedPostType'], true ) : null;
		$checked_post_types   = self::split_checked_post_types( $attributes );
		$is_checked_post_type = $checked_post_types['viewable'];
		$is_checked_terms     = isset( $attributes['isCheckedTerms'] ) ? json_decode( $attributes['isCheckedTerms'], true ) : array();
		$tax_query_relation   = isset( $attributes['taxQueryRelation'] ) ? $attributes['taxQueryRelation'] : 'OR';
		// json_decode が配列以外（数値・文字列等）を返した場合に備えて配列へ正規化 / Normalize to array in case json_decode returns a non-array ( e.g. a number or a string ).
		$is_checked_terms = is_array( $is_checked_terms ) ? $is_checked_terms : array();

		// 除外設定（タクソノミー・投稿ID）を取得 / Get exclusion settings ( taxonomy / post id ).
		$exclusion_terms = isset( $attributes['exclusionTerms'] ) ? json_decode( $attributes['exclusionTerms'], true ) : array();
		$exclusion_posts = isset( $attributes['exclusionPosts'] ) ? json_decode( $attributes['exclusionPosts'], true ) : array();
		// json_decode が配列以外（null 等）を返した場合に備えて配列へ正規化 / Normalize to array in case json_decode returns a non-array ( e.g. null ).
		$exclusion_terms = is_array( $exclusion_terms ) ? $exclusion_terms : array();
		$exclusion_posts = is_array( $exclusion_posts ) ? $exclusion_posts : array();

		if ( empty( $is_checked_post_type ) ) {
			return false;
		}

		$post__not_in = array();
		if ( ! empty( $attributes['selfIgnore'] ) ) {
			$post__not_in = array( get_the_ID() );
		}

		// 除外する投稿IDを post__not_in にマージ / Merge excluded post ids into post__not_in.
		if ( ! empty( $exclusion_posts ) ) {
			$post__not_in = array_merge( $post__not_in, array_map( 'intval', $exclusion_posts ) );
		}

		$offset         = isset( $attributes['offset'] ) ? intval( $attributes['offset'] ) : 0;
		$posts_per_page = isset( $attributes['numberPosts'] ) ? intval( $attributes['numberPosts'] ) : 0;

		$date_query = array();
		if ( ! empty( $attributes['targetPeriod'] ) ) {
			switch ( $attributes['targetPeriod'] ) {
				case 'from-today':
					$date_query = array(
						array(
							'column'    => 'post_date_gmt',
							'after'     => gmdate( 'Y-m-d' ),
							'inclusive' => true,
						),
					);
					break;
				case 'from-now':
					$date_query = array(
						array(
							'column'    => 'post_date_gmt',
							'after'     => gmdate( 'Y-m-d H:i:s' ),
							'inclusive' => true,
						),
					);
					break;
				case 'from-tomorrow':
					$date_query = array(
						array(
							'column'    => 'post_date_gmt',
							'after'     => gmdate( 'Y-m-d', strtotime( '+1 day' ) ),
							'inclusive' => true,
						),
					);
					break;
				case 'within-year':
					$date_query = array(
						array(
							'column'    => 'post_date_gmt',
							'after'     => gmdate( 'Y-m-d', strtotime( '-1 year' ) ),
							'inclusive' => true,
						),
					);
					break;
			}
		}

		global $wp_query;

		// とりあえず１を入れつつ2ページ目の情報があったら上書き
		$paged = 1;
		if ( ! empty( $attributes['pagedlock'] ) ) {
			$paged = 1;
		} elseif ( is_singular() && isset( $wp_query->query_vars['page'] ) ) {
			$paged  = $wp_query->query_vars['page'] ? $wp_query->query_vars['page'] : 1;
			$offset = $offset + $posts_per_page * ( $paged - 1 );
		} elseif ( isset( $wp_query->query_vars['paged'] ) ) {
			$paged  = $wp_query->query_vars['paged'] ? $wp_query->query_vars['paged'] : 1;
			$offset = $offset + $posts_per_page * ( $paged - 1 );
		}

		$args = array(
			'post_type'              => $is_checked_post_type,
			// 絞り込み・除外を合わせた tax_query を構築 / Build the tax_query combining include and exclude conditions.
			// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query
			'tax_query'              => self::build_tax_query( $tax_query_relation, $is_checked_terms, $exclusion_terms, $is_checked_post_type ),
			'paged'                  => $paged,
			// 0で全件取得
			'posts_per_page'         => $posts_per_page,
			'order'                  => $attributes['order'],
			'orderby'                => $attributes['orderby'],
			'post__not_in'           => array_map( 'intval', $post__not_in ),
			'date_query'             => $date_query,
			'update_post_meta_cache' => false,
			'no_found_rows'          => true,
		);

		if ( ! is_null( $offset ) ) {
			$args['offset'] = $offset;
		}

		if ( ! empty( $date_query ) ) {
			$args['date_query'] = $date_query;
		}

		$sticky_posts_mode = isset( $attributes['stickyPosts'] ) ? $attributes['stickyPosts'] : 'include';

		switch ( $sticky_posts_mode ) {
			case 'include':
				$args['ignore_sticky_posts'] = false;
				break;

			case 'exclude':
				$args['post__not_in'] = array_merge( isset( $args['post__not_in'] ) ? $args['post__not_in'] : array(), get_option( 'sticky_posts' ) );
				break;

			case 'only':
				$sticky_posts           = get_option( 'sticky_posts' );
				$args['post__in']       = ! empty( $sticky_posts ) ? $sticky_posts : array( 0 );
				$args['posts_per_page'] = count( $args['post__in'] );
				$args['orderby']        = $attributes['orderby'];
				break;
		}

		// 固定の検索語を無害化し、空欄なら条件を追加しない。
		// Sanitize the fixed search term and omit the condition when empty.
		if ( isset( $attributes['searchKeyword'] ) ) {
			$search_keyword = trim( sanitize_text_field( $attributes['searchKeyword'] ) );
			if ( '' !== $search_keyword ) {
				$args['s'] = $search_keyword;
			}
		}

		// 親の指定は、候補を取得できる階層型投稿タイプ1つに限定する。
		// 1 つかどうかは保存値の配列で数える（出せない投稿タイプを外した後の数で数えると、以前は効かなかった親の指定が効いてしまうため）。
		// Limit the parent filter to a single hierarchical type available through REST.
		// Count the saved array, not the list left after removing hidden post types, so a parent filter that did not apply before does not start to apply.
		if ( isset( $attributes['postParent'] ) && is_numeric( $attributes['postParent'] ) && $attributes['postParent'] >= 0 && is_array( $saved_post_types ) && 1 === count( $saved_post_types ) && 1 === count( $is_checked_post_type ) ) {
			$post_type_object = get_post_type_object( reset( $is_checked_post_type ) );
			if ( $post_type_object && $post_type_object->hierarchical && $post_type_object->show_in_rest ) {
				$args['post_parent'] = (int) $attributes['postParent'];
			}
		}

		$args = apply_filters( 'vk_blocks_post_list_query_args', $args, $attributes );

		return new WP_Query( $args );
	}

	/**
	 * Split Checked Post Types
	 *
	 * 保存された投稿タイプを、公開ページに出せるものと出せないものに分ける。
	 * 文字列 1 つの指定（例: "page"）は、従来どおり投稿タイプ 1 つとして扱う。
	 * それ以外の配列でない指定や、文字列でない要素は、どちらにも入れない。
	 * Split the saved post types into the ones that may be shown on the public page and the ones that may not.
	 * A single string ( e.g. "page" ) counts as one post type, as before.
	 * Other values that are not arrays and elements that are not strings go into neither list.
	 *
	 * @param array $attributes attributes.
	 *
	 * @return array {
	 *     @type string[] $viewable   Post types that may be shown. 出せる投稿タイプ.
	 *     @type string[] $unviewable Registered or unknown post types that may not be shown. 出せない投稿タイプ.
	 * }
	 */
	public static function split_checked_post_types( $attributes ) {
		$result = array(
			'viewable'   => array(),
			'unviewable' => array(),
		);

		if ( ! isset( $attributes['isCheckedPostType'] ) || ! is_string( $attributes['isCheckedPostType'] ) ) {
			return $result;
		}

		$is_checked_post_type = json_decode( $attributes['isCheckedPostType'], true );
		// 文字列 1 つの指定は、以前は WP_Query にそのまま渡って表示されていたため、1 つだけの配列にして同じ判定を通す.
		// A single string used to go straight to WP_Query and be shown, so wrap it in an array and run the same check.
		if ( is_string( $is_checked_post_type ) ) {
			$is_checked_post_type = array( $is_checked_post_type );
		}
		if ( ! is_array( $is_checked_post_type ) ) {
			return $result;
		}

		foreach ( $is_checked_post_type as $post_type ) {
			if ( vk_blocks_is_post_type_viewable( $post_type ) ) {
				$result['viewable'][] = $post_type;
			} elseif ( is_string( $post_type ) && '' !== $post_type && ! in_array( $post_type, $result['unviewable'], true ) ) {
				$result['unviewable'][] = $post_type;
			}
		}

		return $result;
	}

	/**
	 * Get Post Type Option
	 *
	 * エディタの［投稿タイプ］の選択肢を返す。公開ページに出せる投稿タイプと同じ集合にする。
	 * Return the choices for "Filter by PostTypes" in the editor: the same set as the post types that may be shown on the public page.
	 *
	 * @return array[]
	 */
	public static function get_post_type_option() {
		$post_type_option = array();
		foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
			if ( ! vk_blocks_is_post_type_viewable( $post_type->name ) ) {
				continue;
			}
			$post_type_option[] = array(
				'label'        => $post_type->label,
				'slug'         => $post_type->name,
				'hierarchical' => $post_type->hierarchical,
				'show_in_rest' => $post_type->show_in_rest,
			);
		}
		return $post_type_option;
	}

	/**
	 * Get Unviewable Post Type Labels
	 *
	 * 公開ページに出せない投稿タイプの名前を返す。保存済みの選択に残っているものを、エディタで名前で示すために使う。
	 * 名前をキーにしたオブジェクトで渡すと「__proto__」のような名前が JS で自分のキーにならないため、名前と表示名の組の一覧で返す。
	 * Return the labels of the post types that may not be shown on the public page, so the editor can name the ones left in saved selections.
	 * Returned as a list of pairs of a name and a label, because a name such as "__proto__" does not become an own key in JS when passed as an object keyed by name.
	 *
	 * @return array<int, array{name: string, label: string}> Pairs of a post type name and its label. 投稿タイプ名と名前の組の一覧.
	 */
	public static function get_unviewable_post_type_labels() {
		$labels = array();
		foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
			if ( ! vk_blocks_is_post_type_viewable( $post_type->name ) ) {
				$labels[] = array(
					'name'  => $post_type->name,
					'label' => $post_type->label,
				);
			}
		}
		return $labels;
	}

	/**
	 * Render Unviewable Post Types Notice
	 *
	 * 公開ページに出せない投稿タイプが選ばれているときの注意書きを返す。
	 * 出す相手は vk_blocks_get_unviewable_notice() が決め、それ以外の人には空文字を返す。
	 * Return the notice shown when post types that may not be shown on the public page are selected.
	 * vk_blocks_get_unviewable_notice() decides who sees it; everyone else gets an empty string.
	 *
	 * @param array $attributes attributes.
	 *
	 * @return string
	 */
	public static function get_render_unviewable_post_types_notice( $attributes ) {
		$unviewable = self::split_checked_post_types( $attributes )['unviewable'];
		if ( empty( $unviewable ) ) {
			return '';
		}

		$labels = array();
		foreach ( $unviewable as $post_type ) {
			$post_type_object = get_post_type_object( $post_type );
			$labels[]         = ( $post_type_object && ! empty( $post_type_object->label ) ) ? $post_type_object->label : $post_type;
		}

		$message = sprintf(
			/* translators: %s: post type name(s) */
			_n( 'Posts of the post type “%s” are not shown in this list because site visitors cannot view this post type. Uncheck it under “Display conditions” > “Filter by PostTypes” in the block settings.', 'Posts of the post types “%s” are not shown in this list because site visitors cannot view these post types. Uncheck them under “Display conditions” > “Filter by PostTypes” in the block settings.', count( $labels ), 'vk-blocks' ),
			implode( wp_get_list_item_separator(), $labels )
		);

		return vk_blocks_get_unviewable_notice( $message );
	}

	/**
	 * 注意書きを一覧の前に付ける。
	 * 一覧に VK の広い上の余白（sm 以上）が付いているときは、その余白のクラスを注意書きへ移し、一覧の上の余白を 0 にする。
	 * 注意書きは一覧についての説明なので、前のブロックより一覧の近くに置くため。
	 * Prepend the notice to the list. When the list has a wide VK top margin ( sm or larger ),
	 * move the margin classes to the notice and set the top margin of the list to 0,
	 * so the notice, which explains the list, sits closer to the list than to the block before it.
	 *
	 * @param string $notice    Notice HTML, or an empty string. 注意書きの HTML か空文字.
	 * @param string $list_html List HTML. 一覧の HTML.
	 * @return string
	 */
	public static function prepend_notice_to_list( $notice, $list_html ) {
		// 注意書きが無い（訪問者など）ときは、一覧をそのまま返す.
		// Without a notice ( e.g. for visitors ), return the list as it is.
		if ( '' === $notice ) {
			return $list_html;
		}

		$list = new WP_HTML_Tag_Processor( $list_html );
		if ( ! $list->next_tag() ) {
			return $notice . $list_html;
		}

		// CSS のクラスは大文字小文字を区別するので、クラス名は大文字小文字を保ったまま比べる.
		// WordPress 6.6 以前の class_list() はクラス名を小文字にして返すため使わず、class 属性を HTML のクラスの区切り（ASCII の空白）で分ける.
		// CSS classes are case-sensitive, so compare the class names keeping their case.
		// class_list() returns lowercased class names on WordPress 6.6 and earlier, so split the class attribute at the class separators of HTML ( ASCII whitespace ) instead.
		$class_attribute = $list->get_attribute( 'class' );
		$class_names     = is_string( $class_attribute ) ? preg_split( '/[ \t\f\r\n]+/', $class_attribute, -1, PREG_SPLIT_NO_EMPTY ) : array();

		$margin_classes = array();
		$has_wide       = false;
		foreach ( $class_names as $class_name ) {
			if ( preg_match( '/^vk_block-margin-(0|xxs|xs|sm|md|lg|xl|xxl)--margin-top$/', $class_name, $matches ) ) {
				$margin_classes[] = $class_name;
				if ( in_array( $matches[1], array( 'sm', 'md', 'lg', 'xl', 'xxl' ), true ) ) {
					$has_wide = true;
				}
			}
		}

		// 0・xxs・xs だけなら、注意書きの下の余白（1em 前後）より狭く、重なって見えないので変えない.
		// With only 0, xxs or xs, the margin is narrower than the bottom margin of the notice ( about 1em ) and is hidden by it, so leave it.
		if ( ! $has_wide ) {
			return $notice . $list_html;
		}

		$notice_tag = new WP_HTML_Tag_Processor( $notice );
		if ( ! $notice_tag->next_tag() ) {
			return $notice . $list_html;
		}
		foreach ( $margin_classes as $class_name ) {
			$notice_tag->add_class( $class_name );
			$list->remove_class( $class_name );
		}
		$list->add_class( 'vk_block-margin-0--margin-top' );

		return $notice_tag->get_updated_html() . $list->get_updated_html();
	}

	/**
	 * Get Loop Query Child
	 *
	 * @param array $attributes attributes.
	 *
	 * @return WP_Query|bool WP_Query object or false.
	 */
	public static function get_loop_query_child( $attributes ) {

		// ParentIdを指定.
		if ( isset( $attributes['selectId'] ) && 'false' !== $attributes['selectId'] ) {
			$select_id = ( $attributes['selectId'] > 0 ) ? $attributes['selectId'] : get_the_ID();

			$post__not_in = array();
			if ( ! empty( $attributes['selfIgnore'] ) ) {
				$post__not_in = array( get_the_ID() );
			}

			$offset = '';
			if ( ! empty( $attributes['offset'] ) ) {
				$offset = intval( $attributes['offset'] );
			}

			$args = array(
				'post_type'      => 'page',
				'paged'          => 0,
				// 0で全件取得
				'posts_per_page' => -1,
				'order'          => 'ASC',
				'orderby'        => 'menu_order',
				'post_parent'    => intval( $select_id ),
				'offset'         => $offset,
				'post__not_in'   => $post__not_in,
			);
			return new WP_Query( $args );
		} else {
			return false;
		}
	}

	/**
	 * Render No Posts
	 *
	 * @param object $wp_query @since 1.27.0.
	 * @param array  $attributes attributes.
	 * @return string
	 */
	public static function get_render_no_post( $wp_query = null, $attributes = array() ) {
		$name = '';
		if ( ! empty( $wp_query->query['post_type'] ) ) {
			if ( is_array( $wp_query->query['post_type'] ) ) {
				$post_type = $wp_query->query['post_type'][0];
			} else {
				$post_type = $wp_query->query['post_type'];
			}
			$post_type_object = get_post_type_object( $post_type );
			if ( ! empty( $post_type_object->label ) ) {
				$name = $post_type_object->label;
			}
		}

		if ( ! $name ) {
			$name = __( 'Post', 'vk-blocks' );
		}

		$class_name = '';
		if ( ! empty( $attributes['className'] ) ) {
			$class_name = ' ' . esc_attr( $attributes['className'] );
		}

		/* translators: %s: 投稿タイプ名 */
		$html = '<div class="alert alert-warning text-center' . $class_name . '">' . sprintf( __( 'There are no %s.', 'vk-blocks' ), strtolower( $name ) ) . '</div>';
		return apply_filters( 'vk_blocks_post_list_render_no_post', $html, $wp_query );
	}
}
