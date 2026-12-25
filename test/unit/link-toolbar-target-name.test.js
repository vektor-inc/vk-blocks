import {
	createNameResolver,
	isClearlyUnnamedUrl,
	isUrlLike,
} from '@vkblocks/components/link-toolbar/link-target-name';

jest.mock('@wordpress/api-fetch', () => jest.fn());

describe('URL 欄の値の扱い', () => {
	// エディターの扱い（どれも 300ms の待ちのあとに反映する）。
	// none: URL とみなさず、問い合わせず、点も「未入力です。」も出さない。
	// unnamed: 問い合わせずに名前なしと決め、点と「未入力です。」を出す。
	// query: サーバーに問い合わせ、名前なし（null）なら点と「未入力です。」を出す。
	// 備考はサーバー（sanitize_url() と公開ページの get_name()）の答え。ホーム URL は https://example.com/。
	const judge = (url) => {
		if (!isUrlLike(url)) {
			return 'none';
		}
		return isClearlyUnnamedUrl(url, 'https://example.com/')
			? 'unnamed'
			: 'query';
	};
	test.each([
		// http(s): ホスト名の 1 文字目から URL とみなす。
		['https://example.com/about', 'query', '自サイト: 名前を解決する'],
		['http://example.com', 'query', '自サイト: 名前を解決する'],
		['HTTPS://EXAMPLE.COM/about', 'query', '自サイト: 名前を解決する'],
		['https://other.example/about', 'unnamed', '外部サイト: null'],
		[
			'https://e',
			'unnamed',
			'ホスト名を打つ途中で止まったとき: 外部サイトとして null',
		],
		['http://[', 'query', '不正なホスト: null'],
		// http(s) の打ちかけ: 続きによって答えが変わるので待つ。
		['h', 'none', '打ちかけ'],
		['http', 'none', '打ちかけ'],
		['https', 'none', '打ちかけ'],
		['http:', 'none', '打ちかけ'],
		['https:', 'none', '打ちかけ'],
		['https:/', 'none', '打ちかけ（サーバーはトップページとして解決する）'],
		['https://', 'none', '打ちかけ'],
		['HTTPS://', 'none', '打ちかけ'],
		['https:// example.com', 'none', 'スキームの後ろが空白'],
		['https:///about', 'none', 'ホスト名が無い: null'],
		['http:example.com', 'none', '// の無い http: null'],
		// http(s) 以外のスキーム: 続きによらずサーバーは null。
		['mailto:info@example.com', 'unnamed', 'null'],
		['MAILTO:info@example.com', 'unnamed', 'null'],
		['mailto:', 'unnamed', 'null'],
		['tel:+81-3-1234-5678', 'unnamed', 'null'],
		['sms:09012345678', 'query', 'null'],
		['SMS:090', 'query', 'null（PHP はホスト名とポートと読む）'],
		['sms:', 'query', 'null'],
		['line://ti/p/abc', 'query', 'null'],
		['ftp://example.com/file', 'query', 'null'],
		['javascript:alert(1)', 'query', 'null（受け取らない）'],
		['localhost:3000', 'query', 'ホスト名とポート: ポートが違えば null'],
		// / で始まるパスと、スキームを省いた //。
		['/', 'query', '名前を解決する'],
		['/about', 'query', '名前を解決する'],
		[' /about ', 'query', '前後の空白は除く'],
		['//example.com/about', 'query', '自サイト: 名前を解決する'],
		['//other.example/', 'unnamed', '外部サイト: null'],
		['//', 'none', '打ちかけ（https:// と同じ）'],
		['///about', 'none', 'ホスト名が無い: null'],
		// #・?・./・../ で始まる値。
		['#', 'unnamed', 'null'],
		['#section', 'unnamed', 'null'],
		['?page_id=3', 'query', 'パスの無いクエリ: null'],
		['?', 'query', 'null'],
		['./about', 'query', '相対パス: null'],
		['../about', 'query', '相対パス: null'],
		// スキームを省いたドメインの形: 書き換えずに問い合わせる。
		['example.com', 'query', '相対パスとして null'],
		['example.com/about', 'query', '相対パスとして null'],
		['EXAMPLE.COM', 'query', '相対パスとして null'],
		['www.example.co.jp/', 'query', '相対パスとして null'],
		['example.com?p=1', 'query', '相対パスとして null'],
		['example.com#top', 'query', '相対パスとして null'],
		[
			'example.com:8080/about',
			'query',
			'ホスト名とポート: 自サイトでなければ null',
		],
		['about.html', 'query', '相対パスとして null'],
		['example.c', 'none', '打ちかけ（最後の区切りが 1 文字）'],
		['www.', 'none', '打ちかけ'],
		// 検索語: URL とみなさない。
		['', 'none', '空'],
		['   ', 'none', '空白だけ'],
		[undefined, 'none', '文字列でない'],
		['会', 'none', '検索語'],
		['会社', 'none', '検索語'],
		['about', 'none', '検索語'],
		['ver1.0', 'none', '検索語（最後の区切りが数字）'],
		['Q&A', 'none', '検索語'],
		['Note: about', 'none', '検索語（コロンの直後が空白）'],
		['10:30', 'none', '検索語（数字で始まる）'],
		// 境界: 検索語と URL の形が重なる値。採った扱いと理由は備考のとおり。
		[
			'node.js',
			'query',
			'境界: ドメインの形なので URL とみなす（相対パスとして null）',
		],
		[
			'Vue.js',
			'query',
			'境界: ドメインの形なので URL とみなす（相対パスとして null）',
		],
		[
			'Note:about',
			'query',
			'境界: スキームの形なので URL とみなす（null）',
		],
		[
			'Note:',
			'query',
			'境界: Note: about を打つ途中で止まったとき（null）',
		],
		[
			'company/',
			'none',
			'境界: and/or などの検索語と見分けられない（相対パスとして null）',
		],
		['and/or', 'none', '検索語'],
		[
			'localhost',
			'none',
			'境界: 区切りの無い語は検索語と見分けられない（null）',
		],
		[
			'localhost/about',
			'none',
			'境界: company/ と同じ（相対パスとして null）',
		],
		[
			'192.168.0.1/about',
			'none',
			'境界: ver1.0 などと見分けられない（相対パスとして null）',
		],
		[
			'例.jp',
			'none',
			'境界: 英数字以外の名前は日本語の検索語と見分けられない（相対パスとして null）',
		],
	])('%j の扱いは %s（%s）', (url, expected) => {
		expect(judge(url)).toBe(expected);
	});
});

describe('リンク先名の判定', () => {
	test.each([
		['#', true],
		['#section', true],
		[' MAILTO:info@example.net ', true],
		['tel:0123456789', true],
		['https://other.example/about', true],
		['//other.example/about', true],
		['https://example.com.evil.test/', true],
		['https://EXAMPLE.com/about', false],
		['http://example.com/about', false],
		['https://example.com:8443/', false],
		['/about', false],
		['', false],
		['https://example.com@other.example/', false],
		['https://例.jp/', false],
		['https://other.example\\@example.com/', false],
		['?page_id=3', false],
	])('%s の即時判定: %s', (url, expected) => {
		expect(isClearlyUnnamedUrl(url, 'https://example.com/')).toBe(expected);
	});
	test('ホーム URL が分からないときはホストを推測しない', () => {
		expect(isClearlyUnnamedUrl('https://other.example/', undefined)).toBe(
			false
		);
	});
});

describe('リンク先名の再利用', () => {
	test.each(['会社概要', null])(
		'同じ URL の進行中と完了済みの結果を共有する: %s',
		async (name) => {
			const fetchName = jest.fn().mockResolvedValue({ name });
			const resolveName = createNameResolver(fetchName);
			const first = resolveName('/about');
			expect(resolveName('/about')).toBe(first);
			await expect(first).resolves.toBe(name);
			await expect(resolveName('/about')).resolves.toBe(name);
			expect(fetchName).toHaveBeenCalledTimes(1);
			await resolveName('/other');
			expect(fetchName).toHaveBeenCalledTimes(2);
		}
	);
	test('失敗を名前なしとして再利用せず、再試行できる', async () => {
		const fetchName = jest
			.fn()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ name: null });
		const resolveName = createNameResolver(fetchName);
		await expect(resolveName('/about')).rejects.toThrow('offline');
		await expect(resolveName('/about')).resolves.toBeNull();
	});
	test.each([{}, { name: 3 }, null])(
		'不正な返答は失敗として扱う: %s',
		async (response) => {
			const resolveName = createNameResolver(() => response);
			await expect(resolveName('/about')).rejects.toThrow();
		}
	);
});
