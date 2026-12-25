<?php
/**
 * 公開 URL のリンク先名を解決する。
 * Resolve public destination names.
 *
 * @package vk-blocks
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * リンク先名をリクエスト内で再利用する。
 * Cache destination names within the current request.
 *
 * 保証する範囲（この範囲の外は、名前を決めず、従来のラベルのままにする）:
 * - WordPress 標準の動作と、標準的なフィルターの中で、そのサイトのリンク先と一致する名前だけを返す。判定できないとき・曖昧なときは null を返す（間違った名前を返すより、名前を付けないほうを選ぶ）。
 * - URL の読み方は、WordPress 本体の読み方に合わせる（クエリ変数の優先順位・書き換えルールの順・エンコード・階層パス）。
 *
 * 保証しない範囲:
 * - 他のプラグインが、同じ URL の行き先（優先の書き換えルールなど）や、処理の途中の投稿の状態（フィルターで公開状態を変えるなど）を、書き換える場合。
 * - 他のプラグインが、同じブロックの描画の途中で、リンクや文言を書き換える場合（先行する render_block フィルターなど）。
 *
 * Scope of the guarantee (outside it the name stays unresolved and the existing label is kept):
 * - A name is returned only when it matches the site's destination under standard WordPress behavior and standard filters; when it cannot be decided or is ambiguous, null is returned (no name is preferred to a wrong one).
 * - URLs are read the way WordPress core reads them (query variable precedence, rewrite rule order, encoding, hierarchical paths).
 *
 * Outside the guarantee:
 * - Another plugin changing where the same URL leads (such as a rewrite rule with priority) or the state of a post in the middle of the request (such as a filter that changes its visibility).
 * - Another plugin rewriting the link or its text in the middle of rendering the same block (such as an earlier render_block filter).
 */
class VK_Blocks_Link_Target_Name {
	/**
	 * サイト ID と URL ごとの名前。マルチサイトでサイトを切り替えても、別のサイトの名前を返さない。
	 * Names by site ID and URL, so switching sites on a multisite install never returns a name from another site.
	 *
	 * @var array
	 */
	private static $name_cache = array();

	/**
	 * 公開 URL のリンク先名を取得する。
	 * Return the public destination name, or null when unavailable.
	 *
	 * @param string $url リンク先 URL. Link URL.
	 * @return string|null 名前、または判定不能を示す null。 The name, or null when it cannot be decided.
	 */
	public static function get_name( $url ) {
		if ( ! is_string( $url ) ) {
			return null;
		}
		$url = trim( $url );
		if ( '' === $url || '#' === $url || preg_match( '/^(?:mailto|tel):/i', $url ) ) {
			return null;
		}
		$cache_key = get_current_blog_id() . '|' . $url;
		if ( array_key_exists( $cache_key, self::$name_cache ) ) {
			return self::$name_cache[ $cache_key ];
		}

		$name       = null;
		$home_parts = wp_parse_url( home_url( '/' ) );
		$url_parts  = wp_parse_url( $url );
		if ( ! is_array( $url_parts ) || ( ! isset( $url_parts['path'] ) && ! isset( $url_parts['host'] ) ) ) {
			return null;
		}
		if ( isset( $url_parts['scheme'] ) && ! in_array( strtolower( $url_parts['scheme'] ), array( 'http', 'https' ), true ) ) {
			return null;
		}
		if ( ! isset( $url_parts['host'] ) && isset( $url_parts['path'] ) && 0 !== strpos( $url_parts['path'], '/' ) ) {
			return null;
		}
		if ( isset( $url_parts['host'] ) && strtolower( $url_parts['host'] ) !== strtolower( $home_parts['host'] ) ) {
			return null;
		}
		if ( isset( $url_parts['host'] ) && ! self::has_same_port( $url_parts, $home_parts ) ) {
			return null;
		}

		$path      = '/' . trim( $url_parts['path'] ?? '/', '/' );
		$home_path = '/' . trim( $home_parts['path'] ?? '/', '/' );
		if ( '/' !== $home_path && rtrim( $home_path, '/' ) !== $path && 0 !== strpos( $path, rtrim( $home_path, '/' ) . '/' ) ) {
			return null;
		}
		// フィードのパス（/article/feed/ や /article/feed/atom/ など）と、埋め込みのパス（/article/embed/）は、url_to_postid() が元の投稿に解決してしまうため、投稿の名前を付けない。
		// 分類の名前は、パス全体が分類のリンクと一致したときだけ付けるので、/tag/rss/ のようなフィードと同じ名前のスラッグは、これまでどおり解決する。
		// トラックバックのパス（/article/trackback/）も元の投稿に解決するが、trackback は投稿のスラッグに使える（feed や embed と違って WordPress が予約していない）ため、解決した投稿の URL そのものかどうかを後で確かめる。
		// A feed path (such as /article/feed/ or /article/feed/atom/) and an embed path (/article/embed/) are resolved by url_to_postid() to the post they belong to, so they must not get the post's name.
		// A term name is used only when the whole path matches the term link, so a slug that shares a feed name, such as /tag/rss/, still resolves as before.
		// A trackback path (/article/trackback/) resolves to its post too, but trackback can be a post slug (unlike feed names and embed, WordPress does not reserve it), so check later that the path is the resolved post's own URL.
		$relative_path     = substr( $path, strlen( rtrim( $home_path, '/' ) ) );
		$is_endpoint_path  = $path !== $home_path && ( self::is_feed_path( $relative_path ) || self::has_endpoint_suffix( $relative_path, 'embed' ) );
		$is_trackback_path = $path !== $home_path && self::has_endpoint_suffix( $relative_path, 'trackback' );
		$query             = array();
		if ( isset( $url_parts['query'] ) ) {
			parse_str( $url_parts['query'], $query );
		}
		foreach ( array( 'cat', 'tag', 'taxonomy', 'term', 'post_type', 'p', 'page_id', 'name', 'pagename' ) as $query_key ) {
			if ( isset( $query[ $query_key ] ) && ! is_string( $query[ $query_key ] ) ) {
				return null;
			}
		}
		// p と page_id は、正の整数の ID のときだけ解決する。-1・0・abc などは WordPress が別の行き先として読むため、名前を決めない。
		// Resolve p and page_id only when they are positive integer IDs; values such as -1, 0 or abc are read by WordPress as something else, so leave the name unresolved.
		foreach ( array( 'p', 'page_id' ) as $id_key ) {
			if ( isset( $query[ $id_key ] ) && ( ! self::is_digits( $query[ $id_key ] ) || (int) $query[ $id_key ] < 1 ) ) {
				return null;
			}
		}
		global $wp;
		$has_routing_query = (bool) array_intersect( array_keys( $query ), array_merge( $wp->public_query_vars, get_taxonomies() ) );
		// 動的な一覧や特別な表示（日付・時刻・週・フィード・エラー・robots.txt・favicon・ランダム表示・トラックバック・埋め込み・REST API・サイトマップ）の URL は、静的なトップページや投稿の名前に取り違えない。
		// 添付ファイルの指定（attachment・attachment_id・subpost・subpost_id）も、添付ファイルの名前は付けず、ID だけで別の投稿に取り違えないよう、ここで決めない。
		// URLs of dynamic lists and special views (date, time, week, feed, error, robots.txt, favicon, random, trackback, embed, REST API, sitemaps) must not be mistaken for the name of a static front page or post.
		// The attachment keys (attachment, attachment_id, subpost, subpost_id) are left unresolved here too: an attachment is never named, and its ID must not be matched to a different kind of post.
		if ( array_intersect( array( 's', 'author', 'author_name', 'year', 'monthnum', 'day', 'w', 'hour', 'minute', 'second', 'm', 'feed', 'preview', 'error', 'robots', 'favicon', 'random', 'tb', 'embed', 'rest_route', 'sitemap', 'sitemap-subtype', 'attachment', 'attachment_id', 'subpost', 'subpost_id' ), array_keys( $query ) ) ) {
			return null;
		}
		// 閲覧できる投稿タイプ（や分類）の query_var が、このクラスが読む組み込みのキー（name・p・post_type など）と同じ名前のとき、WordPress は同じ値を二重に読む（投稿タイプでは post_type を差し替え、分類では絞り込み条件にする）。その選び方は再現せず、名前を決めない。
		// When the query_var of a viewable post type (or a taxonomy) has the same name as a built-in key this class reads (name, p, post_type and so on), WordPress reads the same value twice (it swaps the post type for a post type, and adds a term filter for a taxonomy). Do not reproduce that choice; leave the name unresolved.
		if ( self::has_query_var_overlap( $query ) ) {
			return null;
		}
		// 非ホームパスでは、クエリがパスの行き先を別の対象へ変えるため、名前を決めない。
		// On a non-home path, a query can retarget the request away from the path, so leave the name unresolved.
		if ( $path !== $home_path && self::has_retargeting_query( $query ) ) {
			return null;
		}

		// 個別の投稿を指すクエリが複数あるときは、WordPress がどれを優先して読むかを追わず、名前を決めない。
		// When several queries each name a single post, leave the name unresolved instead of guessing which one WordPress prefers.
		if ( $path === $home_path && count( self::get_individual_query_keys( $query ) ) > 1 ) {
			return null;
		}

		// クエリ形式の公開アーカイブを、トップページより先に判定する。
		// Resolve query-style public archives before the front page.
		// 下の $has_individual_query は p・page_id・name・pagename だけを見る。独自の投稿タイプの query_var は、別の処理で扱う。
		// $has_individual_query below looks only at p, page_id, name and pagename; the query_var of a custom post type is handled separately.
		$has_individual_query = isset( $query['p'] ) || isset( $query['page_id'] ) || isset( $query['name'] ) || isset( $query['pagename'] );
		if ( $path === $home_path && ! $has_individual_query ) {
			// 分類・投稿タイプの指定が 2 つ以上あるとき（/?cat=13&tag=blue など）は、WordPress が全部の条件で絞り込むため、片方の名前を決めない。
			// When two or more taxonomy or post type selectors are present (such as /?cat=13&tag=blue), WordPress narrows by all of them, so do not name just one.
			if ( self::count_target_selectors( $query ) > 1 ) {
				return null;
			}
			$term              = null;
			$has_term_selector = isset( $query['cat'] ) || isset( $query['tag'] ) || isset( $query['taxonomy'], $query['term'] );
			if ( isset( $query['cat'] ) ) {
				if ( ! self::is_digits( $query['cat'] ) ) {
					return null;
				}
				$term = get_term( (int) $query['cat'], 'category' );
			} elseif ( isset( $query['tag'] ) ) {
				$term = self::get_query_term( $query['tag'], 'post_tag' );
				if ( ! $term ) {
					return null;
				}
			} elseif ( isset( $query['taxonomy'], $query['term'] ) ) {
				$term = self::get_query_term( $query['term'], $query['taxonomy'] );
				if ( ! $term ) {
					return null;
				}
			} else {
				// public ではなく、閲覧できるか（publicly_queryable）で決める。見つけた分類が閲覧できないときは、下の is_taxonomy_viewable() で名前を決めない。
				// Decide by whether it is viewable (publicly_queryable), not by public; a found term of a non-viewable taxonomy is rejected by is_taxonomy_viewable() below.
				foreach ( get_taxonomies( array(), 'objects' ) as $taxonomy ) {
					$query_var = $taxonomy->query_var;
					if ( $query_var && isset( $query[ $query_var ] ) ) {
						$has_term_selector = true;
						if ( ! is_string( $query[ $query_var ] ) ) {
							return null;
						}
						$term = self::get_query_term( self::get_term_slug_for_query_var( $taxonomy->name, $query_var, $query[ $query_var ] ), $taxonomy->name, true );
						if ( ! $term ) {
							return null;
						}
						break;
					}
				}
			}
			if ( $term && ! is_wp_error( $term ) && is_taxonomy_viewable( $term->taxonomy ) ) {
				$name = $term->name;
			} elseif ( $has_term_selector ) {
				// 分類を指定しているのに、解決できない・閲覧できないときは、投稿タイプの一覧名にフォールバックしない（WordPress は分類を絞り込み条件として扱う）。
				// When a taxonomy is specified but cannot be resolved or viewed, do not fall back to the post type list name (WordPress uses the term as a filter).
				return null;
			} elseif ( isset( $query['post_type'] ) ) {
				$post_type = get_post_type_object( $query['post_type'] );
				if ( $post_type && is_post_type_viewable( $post_type ) && $post_type->has_archive ) {
					$name = $post_type->labels->name;
				}
			}
		}
		$query_post = null;
		if ( $path === $home_path && ( isset( $query['name'] ) || isset( $query['pagename'] ) ) ) {
			$slug = isset( $query['name'] ) ? $query['name'] : $query['pagename'];
			// name は 1 つのスラッグ。WordPress は name のスラッシュを取り除いて引くため、階層パスとして読まず、名前を決めない（pagename は階層パスを読む）。
			// name is one slug: WordPress strips its slashes before the lookup, so do not read it as a path and leave it unresolved (pagename does read a path).
			if ( isset( $query['name'] ) && false !== strpos( $slug, '/' ) ) {
				return null;
			}
			// 公開クエリで実際に使われる投稿タイプ（捨てられたときは null）。?post_type=page&name=about は、page が捨てられて、同じスラッグの通常の投稿を指す。
			// The post type the public query actually uses (null when dropped): ?post_type=page&name=about drops page and points to the regular post with that slug.
			$requested = self::get_public_query_post_type( $query );
			if ( isset( $query['name'] ) ) {
				// name は階層パスではなく、投稿タイプの中の 1 つの投稿スラッグ（post_name）として引く。階層のある投稿タイプの子は、親のパスが無くても name だけで表示される。
				// name is looked up as one post slug (post_name) inside the post type, not as a hierarchical path: a child of a hierarchical post type is shown by name alone, without its parent's path.
				$query_post = self::get_post_by_name( $slug, $requested ?? 'post' );
			} elseif ( null === $requested || 'page' === $requested ) {
				// page を指定しても、プラグインが page を公開クエリにしていれば捨てられずに残る。どちらも固定ページを指す。
				// Even with page given, a plugin that makes page publicly queryable keeps it; both point to a page.
				// クエリの値は parse_str() が 1 回デコード済みで、get_page_by_path() がもう 1 回デコードする（WordPress と同じ回数）。ここでさらにデコードすると、%25 を含む値を別のスラッグに読み替えてしまう。
				// parse_str() has decoded the query value once and get_page_by_path() decodes it once more (as many times as WordPress); decoding here as well would read a value containing %25 as another slug.
				$query_post = get_page_by_path( $slug, OBJECT, 'page' );
			} else {
				// pagename と、page 以外の閲覧できる投稿タイプの指定の組み合わせは、通常は該当なしになる（pagename は固定ページを指すため。階層のある投稿タイプで、同じスラッグの固定ページが無いときだけ見つかる例外は、名前を決めない側に倒す）。
				// pagename combined with a viewable post type other than page normally matches nothing (pagename points to a page; the exception of a hierarchical post type with no page of that slug is left unresolved, the safe side).
				return null;
			}
			if ( ! $query_post ) {
				return null;
			}
		} elseif ( $path === $home_path && ! $has_individual_query ) {
			// public ではなく、閲覧できる投稿タイプ（WordPress が query_var を登録する条件）で決める。public=false でも publicly_queryable=true なら、公開済みの投稿は個別ページとして表示される。
			// Decide by viewable post types (the condition under which WordPress registers the query_var), not by public: with public=false and publicly_queryable=true a published post is still shown as a single page.
			foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
				$query_var = $post_type->query_var;
				if ( $query_var && is_post_type_viewable( $post_type ) && isset( $query[ $query_var ] ) ) {
					if ( ! is_string( $query[ $query_var ] ) ) {
						return null;
					}
					// 階層のある投稿タイプの query_var は pagename として（パスで）、階層の無い投稿タイプの query_var は name として（1 つの投稿スラッグで）引かれる。
					// The query_var of a hierarchical post type is read as pagename (a path), and that of a non-hierarchical post type as name (one post slug).
					$query_post = $post_type->hierarchical ? get_page_by_path( $query[ $query_var ], OBJECT, $post_type->name ) : self::get_post_by_name( $query[ $query_var ], $post_type->name );
					if ( ! $query_post ) {
						return null;
					}
					break;
				}
			}
		}
		// トップページのパスでも、未解決の公開クエリは別の行き先を示す。
		// Even on the home path, an unresolved public query points to a different destination.
		if ( null === $name && ! $query_post && $path === $home_path && $has_routing_query && ! $has_individual_query ) {
			self::$name_cache[ $cache_key ] = null;
			return null;
		}
		$clean_url = home_url( '/' . ltrim( $relative_path, '/' ) );
		if ( ! empty( $query ) ) {
			// url_to_postid() は URL 全体から ?p= を探すため、キーと値の中の「&p=」を拾わないよう、キーも値も（入れ子のキーも）符号化して渡す。add_query_arg() は値しか符号化しない。
			// url_to_postid() scans the whole URL for ?p=, so encode keys and values (nested keys too) to keep an "&p=" inside one from matching; add_query_arg() encodes values only.
			$clean_url .= '?' . http_build_query( $query, '', '&', PHP_QUERY_RFC3986 );
		}
		// 基本のパーマリンクでは投稿ページとトップページのパスが同じため、クエリ付き URL をパスだけで照合しない。
		// With plain permalinks the posts page and the front page share one path, so never match a URL that has a query by its path alone.
		$posts_page_id  = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_for_posts' ) : 0;
		$posts_page_url = $posts_page_id && 'page' === get_post_type( $posts_page_id ) ? get_permalink( $posts_page_id ) : false;
		$is_posts_page  = $posts_page_url && null === wp_parse_url( $posts_page_url, PHP_URL_QUERY ) && ! $has_routing_query && self::normalize_path_for_compare( wp_parse_url( $posts_page_url, PHP_URL_PATH ) ) === self::normalize_path_for_compare( $path );
		// 投稿ページの URL が trackback で終わるとき（/親/trackback/ の子ページ）は、名前を付けない。固定ページの書き換えルールには必ず trackback のルールがあり、WordPress はこのパスを親のトラックバックに振り分ける（親が公開されていないなどの例外でも、名前を付けない側に倒れるだけ）。
		// When the posts page's URL ends in trackback (a child page at /parent/trackback/), do not name it: the page rewrite rules always include a trackback rule, so WordPress routes this path to the parent's trackback (in the exception where the parent is unpublished the result is only an unresolved name, the safe side).
		if ( $is_posts_page && $is_trackback_path ) {
			$is_posts_page = false;
		}
		// 投稿ページと同じパスを公開の一覧も使っていると、WordPress は一覧のほうを表示するため、投稿ページの名前を付けない。
		// When a public archive uses the same path as the posts page, WordPress shows the archive, so do not use the posts page's name.
		if ( $is_posts_page && self::get_matching_archive_names( $path, $query, 'post' ) ) {
			return null;
		}
		$post_id = $is_posts_page ? $posts_page_id : ( null === $name && ! $query_post && ! $is_endpoint_path ? url_to_postid( $clean_url ) : 0 );
		// trackback で終わるパスは、解決した投稿の URL そのもの（/2026/trackback/ のようにスラッグが trackback の投稿）のときだけ、その投稿を指すとみなす。
		// A path ending in trackback names the resolved post only when it is that post's own URL (a post whose slug is trackback, such as /2026/trackback/).
		if ( $post_id && $is_trackback_path && rtrim( rawurldecode( (string) wp_parse_url( get_permalink( $post_id ), PHP_URL_PATH ) ), '/' ) !== rtrim( rawurldecode( $path ), '/' ) ) {
			$post_id = 0;
		}
		if ( ! $post_id && ( isset( $query['p'] ) || isset( $query['page_id'] ) ) ) {
			return null;
		}
		$public_post_type = self::get_public_query_post_type( $query );
		if ( $post_id && null !== $public_post_type && get_post_type( $post_id ) !== $public_post_type ) {
			return null;
		}
		if ( $post_id ) {
			$post = get_post( $post_id );
		} elseif ( $query_post ) {
			$post = $query_post;
		}
		if ( isset( $post ) ) {
			// 投稿ページ（page_for_posts）に、ページ送りなど一覧を変えるクエリが付いているときは、一覧の途中のページなので名前を決めない（パス形式の ?paged=2 と同じ扱い）。
			// A posts page (page_for_posts) with a query that changes the list, such as paging, is a page in the middle of the list, so leave it unresolved (the same as ?paged=2 in the path form).
			if ( $post && $posts_page_id && (int) $post->ID === $posts_page_id && array_diff( array_intersect( array_keys( $query ), array_merge( $wp->public_query_vars, get_taxonomies() ) ), array( 'p', 'page_id', 'name', 'pagename' ) ) ) {
				return null;
			}
			// 個別の投稿が見つかったら、先に判定した一覧名を使わない。
			// Once a single post is found, drop the list name resolved earlier.
			$name = null;
			if ( $post && 'publish' === $post->post_status && '' === $post->post_password && is_post_type_viewable( $post->post_type ) ) {
				$name = $post->post_title;
			}
		} elseif ( null === $name && ! $has_routing_query && ( rtrim( $home_path, '/' ) === $path || $home_path === $path ) ) {
			if ( 'page' === get_option( 'show_on_front' ) && get_option( 'page_on_front' ) ) {
				$post = get_post( get_option( 'page_on_front' ) );
				if ( $post && 'publish' === $post->post_status && '' === $post->post_password && is_post_type_viewable( $post->post_type ) ) {
					$name = $post->post_title;
				}
			} else {
				$name = get_bloginfo( 'name' );
			}
		} elseif ( null === $name ) {
			// 同じ URL に複数の一覧が当てはまるとき（同じパスを使う投稿タイプや分類）は、WordPress がどれを表示するかが登録の順などで決まるため、名前を決めない。
			// When several archives share one URL (post types or taxonomies using the same path), which one WordPress shows depends on things like registration order, so leave the name unresolved.
			$archive_names = self::get_matching_archive_names( $path, $query );
			$name          = 1 === count( $archive_names ) ? $archive_names[0] : null;
		}

		$name                           = null !== $name ? self::trim_text( wp_strip_all_tags( html_entity_decode( $name, ENT_QUOTES, get_bloginfo( 'charset' ) ) ) ) : null;
		$name                           = '' === $name ? null : $name;
		self::$name_cache[ $cache_key ] = $name;
		return $name;
	}

	/**
	 * 正規 URL がパスとクエリに一致する公開の一覧（投稿タイプの一覧と、分類の一覧）の名前を、すべて返す。slug だけでの推測はしない。
	 * Return the names of every public archive (post type archives and term archives) whose canonical URL matches the path and query; no guessing from the slug alone.
	 *
	 * @param string $path                URL のパス. Path of the URL.
	 * @param array  $query               URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @param string $excluded_post_type  一覧を調べない投稿タイプ. A post type whose archive is not considered.
	 * @return string[] 一致した一覧の名前。 Names of the matching archives.
	 */
	private static function get_matching_archive_names( $path, $query, $excluded_post_type = '' ) {
		$names    = array();
		$taxonomy = null;
		foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
			if ( $excluded_post_type === $post_type->name ) {
				continue;
			}
			$archive_url   = is_post_type_viewable( $post_type ) && $post_type->has_archive ? get_post_type_archive_link( $post_type->name ) : false;
			$archive_query = array();
			if ( $archive_url ) {
				parse_str( (string) wp_parse_url( $archive_url, PHP_URL_QUERY ), $archive_query );
			}
			if ( $archive_url && ! array_diff_assoc( $archive_query, $query ) && self::normalize_path_for_compare( wp_parse_url( $archive_url, PHP_URL_PATH ) ) === self::normalize_path_for_compare( $path ) ) {
				$names[]  = $post_type->labels->name;
				$taxonomy = null;
			}
		}
		$slug = rawurldecode( basename( rtrim( $path, '/' ) ) );
		foreach ( get_taxonomies( array(), 'objects' ) as $candidate ) {
			if ( ! is_taxonomy_viewable( $candidate ) ) {
				continue;
			}
			// パスの末尾のスラッグは、投稿フォーマットでは保存スラッグ（post-format-gallery）と違う。照合した後の正規 URL の比較は変えない。
			// The last path segment differs from the stored slug (post-format-gallery) for post formats; the canonical URL comparison below stays as it is.
			$term = get_term_by( 'slug', self::get_term_slug_for_query_var( $candidate->name, (string) $candidate->query_var, $slug ), $candidate->name );
			if ( $term && ! is_wp_error( $term ) ) {
				$term_url = get_term_link( $term );
				if ( ! is_wp_error( $term_url ) && self::normalize_path_for_compare( wp_parse_url( $term_url, PHP_URL_PATH ) ) === self::normalize_path_for_compare( $path ) ) {
					$names[]  = $term->name;
					$taxonomy = $candidate;
				}
			}
		}
		// 一覧が 1 つだけ当てはまり、それが分類のタームのときは、WordPress がそのパスを実際にその分類へ振り分けるかを確かめる。同じ書き換えの形を使う分類が複数あると、後から登録した分類のルールだけが残り、先に登録した分類のタームのパスは、別の分類として引かれる（そのタームは存在しない）ため、名前を付けない。
		// When exactly one archive matches and it is a term, check that WordPress really routes the path to that taxonomy: when several taxonomies share one rewrite slug only the later one's rule survives, so the path of a term of an earlier taxonomy is looked up as the other taxonomy (where that term does not exist); do not name it.
		if ( 1 === count( $names ) && null !== $taxonomy && ! self::is_path_routed_to_taxonomy( $path, $taxonomy ) ) {
			return array();
		}
		return $names;
	}

	/**
	 * 比べるために、パスのパーセントエンコードをそろえ、末尾のスラッシュを除く。
	 * Decode the percent-encoding of a path and drop its trailing slash, so two paths can be compared.
	 *
	 * 日本語スラッグは、WordPress が小文字の 16 進数（%e6%97%a5）で保存し、リンクもその形で作る。ブラウザーからコピーした URL は大文字（%E6%97%A5）になり、手入力の URL は未エンコードの文字のままのこともある。
	 * WordPress stores and links non-ASCII slugs with lowercase hex (%e6%97%a5), a URL copied from a browser has uppercase hex (%E6%97%A5), and a hand-typed URL may carry the raw characters.
	 *
	 * @param string|null $path パス. Path.
	 * @return string 比べるためのパス。 The path to compare.
	 */
	private static function normalize_path_for_compare( $path ) {
		// エンコードされたスラッシュ（%2F）は、パスの区切りの / と同じ行き先ではない（WordPress は %2F を含む 1 つのスラッグとして引く）ので、先に %252F に変えて、デコード後も / にならないようにする。
		// An encoded slash (%2F) is not the same destination as a path separator (WordPress looks up one slug containing %2F), so turn it into %252F first so that decoding never yields a "/".
		return rtrim( rawurldecode( str_ireplace( '%2F', '%252F', (string) $path ) ), '/' );
	}

	/**
	 * 保存されている書き換えルールで、パスに最初に当てはまるルールが、指定した分類を指しているかを返す。
	 * Return whether the first stored rewrite rule that matches the path points to the given taxonomy.
	 *
	 * @param string      $path     URL のパス. Path of the URL.
	 * @param WP_Taxonomy $taxonomy 分類. Taxonomy.
	 * @return bool 指しているとき、またはパスがルールで決まらないときは true。 True when it does, or when the path is not decided by rewrite rules.
	 */
	private static function is_path_routed_to_taxonomy( $path, $taxonomy ) {
		global $wp_rewrite;
		$home_path = rtrim( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ), '/' );
		$request   = trim( substr( $path, strlen( $home_path ) ), '/' );
		// index.php を含むパーマリンクでは、分類のルールは index.php/ から始まる。WordPress は、index.php/ から始まるルールには、リクエストの index.php/ を残したまま照合するので、取り除かない。
		// With index.php permalinks the taxonomy rules start with index.php/, and WordPress matches such a rule against the request with its index.php/ kept, so do not strip it.
		if ( '' === $request || $wp_rewrite->index === $request ) {
			return true;
		}
		$rules = $wp_rewrite->wp_rewrite_rules();
		if ( ! is_array( $rules ) ) {
			return false;
		}
		// WP::parse_request() と同じ順に試し、最初に当てはまったルールだけを見る。
		// Try the rules in the order WP::parse_request() does and look only at the first one that matches.
		foreach ( $rules as $pattern => $target ) {
			if ( preg_match( "#^$pattern#", $request ) || preg_match( "#^$pattern#", urldecode( $request ) ) ) {
				parse_str( (string) preg_replace( '!^.+\?!', '', $target ), $vars );
				// 最初に当てはまったルールが、その分類の一覧そのものだけを指すときに限る。feed・paged・embed などの指定が付くルールは一覧の別の見せ方（/親/rss/ は親のフィード）で、同じ query_var を使う分類が複数あると、WordPress はそれぞれの分類の条件を適用する（複合条件の一覧）。
				// Only when the first matching rule points at nothing but that taxonomy's own archive: a rule that adds feed, paged, embed or the like is another view (/parent/rss/ is the parent's feed), and when several taxonomies share one query_var WordPress applies each taxonomy's condition (a combined list).
				if ( array_diff( array_keys( $vars ), $taxonomy->query_var ? array( $taxonomy->query_var ) : array( 'taxonomy', 'term' ) ) ) {
					return false;
				}
				if ( $taxonomy->query_var ) {
					return isset( $vars[ $taxonomy->query_var ] ) && 1 === self::count_target_selectors( $vars );
				}
				return isset( $vars['taxonomy'] ) && $taxonomy->name === $vars['taxonomy'];
			}
		}
		return false;
	}

	/**
	 * クエリの name を、投稿タイプの中の 1 つの投稿スラッグとして引く。公開済みで 1 件に決まるときだけ返す。
	 * Look up the name query as one post slug inside the post type; return the post only when exactly one published post matches.
	 *
	 * @param string $slug      クエリの name の値. The value of the name query.
	 * @param string $post_type 投稿タイプ. Post type.
	 * @return WP_Post|null 投稿、または決まらないとき null。 The post, or null when it cannot be decided.
	 */
	private static function get_post_by_name( $slug, $post_type ) {
		// 空のスラッグは name を指定しないことと同じになり、全部の投稿に当てはまってしまう。
		// An empty slug is the same as no name filter and would match every post.
		$post_name = sanitize_title_for_query( $slug );
		if ( '' === $post_name ) {
			return null;
		}
		$ids = get_posts(
			array(
				'name'             => $post_name,
				'post_type'        => $post_type,
				'post_status'      => 'publish',
				'posts_per_page'   => 2,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'suppress_filters' => true,
			)
		);
		// 階層のある投稿タイプでは、親が違えば同じスラッグが複数ある。どれが表示されるかを追わず、決めない。
		// A hierarchical post type can hold the same slug under different parents; do not guess which one is shown.
		return 1 === count( $ids ) ? get_post( (int) $ids[0] ) : null;
	}

	/**
	 * 絶対 URL のポートがサイトのポートと同じか判定する。
	 * ポートが省略された URL は、そのスキームの既定ポートとして比べる。
	 * ただし、URL もサイトもポートを省略しているときは、http から https へ移した後に残った古いリンクとして同じとみなす。
	 * Check whether an absolute URL has the same port as the site.
	 * An omitted port is compared as the default port of its scheme.
	 * When both the URL and the site omit the port, they count as the same, so old http links on a site moved to https keep resolving.
	 *
	 * @param array $url_parts  リンク先 URL の wp_parse_url() の結果. Result of wp_parse_url() for the link URL.
	 * @param array $home_parts ホーム URL の wp_parse_url() の結果. Result of wp_parse_url() for the home URL.
	 * @return bool 同じときは true。 True when the ports match.
	 */
	private static function has_same_port( $url_parts, $home_parts ) {
		if ( ! isset( $url_parts['port'] ) && ! isset( $home_parts['port'] ) ) {
			return true;
		}
		$default_ports = array(
			'http'  => 80,
			'https' => 443,
		);
		$home_scheme   = strtolower( $home_parts['scheme'] ?? 'http' );
		$url_scheme    = strtolower( $url_parts['scheme'] ?? $home_scheme );
		$home_port     = (int) ( $home_parts['port'] ?? ( $default_ports[ $home_scheme ] ?? 0 ) );
		$url_port      = (int) ( $url_parts['port'] ?? ( $default_ports[ $url_scheme ] ?? 0 ) );
		return $home_port === $url_port;
	}

	/**
	 * クエリにある、行き先（分類の一覧・個別の投稿）を指す指定の数を返す（cat・taxonomy と term の組・分類の query_var・閲覧できる投稿タイプの query_var）。
	 * taxonomy と term は 1 組として 1 つに数える。post_type は一覧の種類を決める指定なので、数えない。
	 * Count the selectors that name a destination (a term list or a single post): cat, the taxonomy and term pair, taxonomy query_vars and the query_var of viewable post types.
	 * The taxonomy and term pair counts as one; post_type picks the kind of list, so it is not counted.
	 *
	 * @param array $query URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @return int 指定の数。 Number of selectors.
	 */
	private static function count_target_selectors( $query ) {
		if ( empty( $query ) ) {
			return 0;
		}
		// 同じ query_var を複数の分類が登録していると、WordPress はそれぞれの分類の条件を適用する。キーではなく、そのキーが有効にする条件の数を数える（array_unique() で束ねない）。投稿タイプでは WordPress が後の登録で上書きするため実際は 1 つだが、多めに数えて名前を決めない側に倒れるだけで安全。
		// When several taxonomies register the same query_var, WordPress applies each taxonomy's condition, so count the conditions a key enables, not the distinct keys (no array_unique()). For post types WordPress lets a later registration overwrite an earlier one, so the count can be one too high, which only leaves the name unresolved (the safe side).
		$keys = array_merge( array( 'cat' ), self::get_viewable_post_type_query_vars() );
		foreach ( get_taxonomies( array(), 'objects' ) as $taxonomy ) {
			if ( $taxonomy->query_var ) {
				$keys[] = $taxonomy->query_var;
			}
		}
		$count = isset( $query['taxonomy'] ) || isset( $query['term'] ) ? 1 : 0;
		return $count + count( array_intersect( $keys, array_keys( $query ) ) );
	}

	/**
	 * 値が半角数字だけの文字列か判定する。ctype 拡張（無効にしてビルドされた PHP がある）に依存しない。
	 * Check whether a value is a string of ASCII digits only, without depending on the ctype extension (some PHP builds disable it).
	 *
	 * @param mixed $value 判定する値. The value to check.
	 * @return bool 半角数字だけのときは true。 True for a non-empty string of ASCII digits.
	 */
	private static function is_digits( $value ) {
		return is_string( $value ) && 1 === preg_match( '/\A[0-9]+\z/', $value );
	}

	/**
	 * パスがフィードを指すか判定する（WordPress のリライトルールと同じく、末尾が feed・rdf・rss・rss2・atom、または feed/<種類>）。
	 * Check whether a path points to a feed, matching the WordPress rewrite rules: it ends with feed, rdf, rss, rss2 or atom, or with feed/<type>.
	 *
	 * @param string $path ホームのパスより後ろのパス（先頭は /）. The path below the home path, starting with a slash.
	 * @return bool フィードのときは true。 True for a feed path.
	 */
	private static function is_feed_path( $path ) {
		global $wp_rewrite;
		$feeds = ! empty( $wp_rewrite->feeds ) && is_array( $wp_rewrite->feeds ) ? $wp_rewrite->feeds : array( 'feed', 'rdf', 'rss', 'rss2', 'atom' );
		$base  = ! empty( $wp_rewrite->feed_base ) ? $wp_rewrite->feed_base : 'feed';
		$feeds = implode( '|', array_map( 'preg_quote', $feeds, array_fill( 0, count( $feeds ), '#' ) ) );
		return (bool) preg_match( '#/(?:' . preg_quote( $base, '#' ) . '/)?(?:' . $feeds . ')$#', $path );
	}

	/**
	 * クエリのキーが、閲覧できる投稿タイプ・分類の query_var と、このクラスが読む組み込みのキーの両方に当たるか判定する。
	 * 組み込みの分類（category・post_tag）の query_var（category_name・tag）は、もともと組み込みのキーなので数えない。
	 * Check whether a query key is both a query_var of a viewable post type or taxonomy and a built-in key this class reads.
	 * The query_vars of the built-in taxonomies (category_name and tag of category and post_tag) are built-in keys by design, so they do not count.
	 *
	 * @param array $query URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @return bool 重なるときは true。 True when a key overlaps.
	 */
	private static function has_query_var_overlap( $query ) {
		if ( empty( $query ) ) {
			return false;
		}
		$registered = self::get_viewable_post_type_query_vars();
		foreach ( get_taxonomies( array(), 'objects' ) as $taxonomy ) {
			if ( $taxonomy->query_var && ! in_array( $taxonomy->name, array( 'category', 'post_tag' ), true ) ) {
				$registered[] = $taxonomy->query_var;
			}
		}
		$built_in = array( 'name', 'pagename', 'p', 'page_id', 'cat', 'category_name', 'tag', 'taxonomy', 'term', 'post_type' );
		return (bool) array_intersect( $registered, $built_in, array_keys( $query ) );
	}

	/**
	 * 分類の query_var の値を、WordPress が分類を引くときのスラッグにそろえる。
	 * 投稿フォーマットは、query_var とパスでは gallery と書くが、保存スラッグは post-format-gallery（WordPress の _post_format_request() と同じ）。ほかの分類は変えない。
	 * Turn a taxonomy query_var value into the slug WordPress looks the term up by.
	 * A post format is written as gallery in the query_var and in the path, but stored as post-format-gallery (as in WordPress's _post_format_request()). Other taxonomies are left as they are.
	 *
	 * @param string $taxonomy  分類名. Taxonomy name.
	 * @param string $query_var 分類の query_var. The taxonomy's query_var.
	 * @param string $slug      クエリまたはパスにあるスラッグ. The slug from the query or the path.
	 * @return string 分類を引くスラッグ。 The slug to look the term up by.
	 */
	private static function get_term_slug_for_query_var( $taxonomy, $query_var, $slug ) {
		if ( 'post_format' !== $taxonomy || 'post_format' !== $query_var ) {
			return $slug;
		}
		$format_slugs = get_post_format_slugs();
		return isset( $format_slugs[ $slug ] ) ? 'post-format-' . $format_slugs[ $slug ] : $slug;
	}

	/**
	 * 公開クエリの post_type のうち、WordPress が実際に使うものを返す（publicly_queryable な投稿タイプだけ。page など、そうでないものは捨てられる）。
	 * Return the post type of a public query that WordPress actually uses: only publicly queryable post types survive, and others such as page are dropped.
	 *
	 * @param array $query URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @return string|null 使われる投稿タイプ。指定が無い・捨てられるときは null。 The post type in use, or null when absent or dropped.
	 */
	private static function get_public_query_post_type( $query ) {
		$requested = $query['post_type'] ?? null;
		if ( ! is_string( $requested ) ) {
			return null;
		}
		return in_array( $requested, get_post_types( array( 'publicly_queryable' => true ) ), true ) ? $requested : null;
	}

	/**
	 * パスが、1 つ以上の階層のあとに指定の受け口（trackback や embed）が付いた形かどうか判定する（WordPress のリライトルールと同じ形）。
	 * Check whether a path ends with the given endpoint (such as trackback or embed) after at least one segment, the shape of the WordPress rewrite rules.
	 *
	 * @param string $path     ホームのパスより後ろのパス（先頭は /）. The path below the home path, starting with a slash.
	 * @param string $endpoint 受け口の名前. The endpoint name.
	 * @return bool その形のときは true。 True when the path has that shape.
	 */
	private static function has_endpoint_suffix( $path, $endpoint ) {
		return 1 === preg_match( '#/[^/]+/' . preg_quote( $endpoint, '#' ) . '/?$#', $path );
	}

	/**
	 * クエリが、パスで決まる行き先を別の投稿・分類・投稿タイプへ変えるか判定する。
	 * WordPress は、これらのクエリをパスから決めた指定より優先して読む。
	 * 閲覧できる投稿タイプと、query_var を持つ分類の query_var も、行き先の指定として扱う（WordPress が query_var を登録する条件と同じ）。
	 * Check whether a query retargets the request to another post, term or post type than the path names.
	 * WordPress reads these query vars in preference to the ones derived from the path.
	 * The query_var of every viewable post type and of every taxonomy that has one counts too, matching what WordPress registers.
	 *
	 * @param array $query URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @return bool 行き先を変えるクエリがあるときは true。 True when the query retargets the request.
	 */
	private static function has_retargeting_query( $query ) {
		if ( empty( $query ) ) {
			return false;
		}
		$keys = array_merge(
			array( 'name', 'pagename', 'p', 'page_id', 'attachment', 'attachment_id', 'subpost', 'subpost_id', 'cat', 'category_name', 'tag', 'taxonomy', 'term', 'post_type' ),
			self::get_viewable_post_type_query_vars()
		);
		foreach ( get_taxonomies( array(), 'objects' ) as $taxonomy ) {
			if ( $taxonomy->query_var ) {
				$keys[] = $taxonomy->query_var;
			}
		}
		return (bool) array_intersect( $keys, array_keys( $query ) );
	}

	/**
	 * 閲覧できる投稿タイプの query_var を返す。WordPress がリクエストの解釈で登録する条件と同じ。
	 * Return the query_var of every viewable post type, matching the condition WordPress uses when it parses a request.
	 *
	 * @return string[] query_var の一覧。 List of query_var names.
	 */
	private static function get_viewable_post_type_query_vars() {
		$query_vars = array();
		foreach ( get_post_types( array(), 'objects' ) as $post_type ) {
			if ( $post_type->query_var && is_post_type_viewable( $post_type ) ) {
				$query_vars[] = $post_type->query_var;
			}
		}
		return $query_vars;
	}

	/**
	 * クエリのうち、個別の投稿を指すキーを返す（name・pagename・p・page_id・添付ファイルの指定と、閲覧できる投稿タイプの query_var）。
	 * 複数あるときは、WordPress がどれを優先するかがキーの種類によって違う。
	 * Return the query keys that each name a single post: name, pagename, p, page_id, the attachment keys and the query_var of viewable post types.
	 * When there is more than one, which one WordPress prefers depends on the key.
	 *
	 * @param array $query URL のクエリを parse_str() で分けた配列. The URL query parsed by parse_str().
	 * @return string[] クエリにあった個別指定のキー。 Individual-post keys found in the query.
	 */
	private static function get_individual_query_keys( $query ) {
		if ( empty( $query ) ) {
			return array();
		}
		$keys = array_merge( array( 'name', 'pagename', 'p', 'page_id', 'attachment', 'attachment_id', 'subpost', 'subpost_id' ), self::get_viewable_post_type_query_vars() );
		return array_values( array_intersect( array_unique( $keys ), array_keys( $query ) ) );
	}

	/**
	 * クエリの単一スラッグから分類を探し、階層パスは祖先まで照合する。
	 * Find a term from the single slug in the query; for a hierarchical path, check the ancestors as well.
	 * 階層パス（parent/child）を認めるのは、分類の query_var（category_name など）で、その分類の rewrite が階層ありのときだけ。tag と、明示的な taxonomy と term の組は、WordPress が 1 つのスラッグとして引くため、スラッシュを含む値は引かない。
	 * A hierarchical path (parent/child) is accepted only for a taxonomy's query_var (such as category_name) when the taxonomy's rewrite is hierarchical; tag and the explicit taxonomy and term pair are looked up by WordPress as one slug, so a value with a slash is not looked up.
	 *
	 * @param string $slug クエリ内のスラッグまたは階層パス. Slug or hierarchical path in the query.
	 * @param string $taxonomy 分類名. Taxonomy name.
	 * @param bool   $allow_path 階層パスを認めるとき true. True to accept a hierarchical path.
	 * @return WP_Term|false 一致したターム、または false。 The matching term, or false.
	 */
	private static function get_query_term( $slug, $taxonomy, $allow_path = false ) {
		if ( preg_match( '/[\s+,]/u', $slug ) ) {
			return false;
		}
		$taxonomy_object = get_taxonomy( $taxonomy );
		if ( ! $taxonomy_object ) {
			return false;
		}
		if ( false === strpos( $slug, '/' ) ) {
			return get_term_by( 'slug', sanitize_title( $slug ), $taxonomy );
		}
		if ( ! $allow_path || ! $taxonomy_object->hierarchical || empty( $taxonomy_object->rewrite['hierarchical'] ) ) {
			return false;
		}
		$parts = array_map( 'sanitize_title', explode( '/', rawurldecode( $slug ) ) );
		if ( in_array( '', $parts, true ) ) {
			return false;
		}
		$term = get_term_by( 'slug', end( $parts ), $taxonomy );
		if ( ! $term || is_wp_error( $term ) ) {
			return false;
		}
		$actual_path = array();
		foreach ( array_reverse( get_ancestors( $term->term_id, $taxonomy, 'taxonomy' ) ) as $ancestor_id ) {
			$ancestor = get_term( $ancestor_id, $taxonomy );
			if ( ! $ancestor || is_wp_error( $ancestor ) ) {
				return false;
			}
			$actual_path[] = $ancestor->slug;
		}
		$actual_path[] = $term->slug;
		return implode( '/', $actual_path ) === implode( '/', $parts ) ? $term : false;
	}

	/**
	 * 前後の Unicode 空白を取り除く。
	 * Trim Unicode whitespace, falling back to PHP trim for invalid UTF-8.
	 *
	 * @param string $text 対象文字列. Target string.
	 * @return string 空白を除いた文字列。 The string without surrounding whitespace.
	 */
	public static function trim_text( $text ) {
		$trimmed = preg_replace( '/^[\s\p{Z}]+|[\s\p{Z}]+$/u', '', $text );
		return null === $trimmed ? trim( $text ) : $trimmed;
	}

	/**
	 * リクエスト内キャッシュを消去する。テスト間と、名前のもとのデータが同じリクエストの中で変わったとき（フックから）に使う。
	 * Reset the request-local cache: between tests, and, as a hook callback, when the data names are built from changes within the request.
	 *
	 * @return void
	 */
	public static function reset_cache() {
		self::$name_cache = array();
	}

	/**
	 * 名前のもとになる設定（サイト名・トップページの設定・URL の形・書き換えルール）が変わったら、リクエスト内キャッシュを消去する。
	 * Reset the request-local cache when an option that names or URL shapes are built from changes (site title, front page settings, permalink structure, rewrite rules).
	 *
	 * @param string $option 変更された設定名. The option name that changed.
	 * @return void
	 */
	public static function reset_cache_for_option( $option ) {
		if ( in_array( $option, array( 'blogname', 'show_on_front', 'page_on_front', 'page_for_posts', 'home', 'permalink_structure', 'category_base', 'tag_base', 'rewrite_rules' ), true ) ) {
			self::reset_cache();
		}
	}
}
