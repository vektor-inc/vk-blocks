import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import apiFetch from '@wordpress/api-fetch';
import { useLinkTargetName } from '@vkblocks/components/link-toolbar/link-target-name';

jest.mock('@wordpress/api-fetch', () => jest.fn());
const Probe = ({ url, enabled = true, onResult }) => {
	const result = useLinkTargetName(url, enabled, 'https://example.com/');
	onResult(result);
	return null;
};

describe('名前の非同期確認', () => {
	let root;
	let container;
	let lastResult;
	let oldActEnvironment;
	const render = async (url, enabled = true) => {
		await act(async () =>
			root.render(
				<Probe
					url={url}
					enabled={enabled}
					onResult={(value) => {
						lastResult = value;
					}}
				/>
			)
		);
	};
	const tick = async () => {
		await act(async () => {
			jest.advanceTimersByTime(300);
		});
	};
	beforeEach(() => {
		oldActEnvironment = global.IS_REACT_ACT_ENVIRONMENT;
		global.IS_REACT_ACT_ENVIRONMENT = true;
		jest.useFakeTimers();
		apiFetch.mockReset();
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});
	afterEach(async () => {
		await act(async () => root.unmount());
		container.remove();
		jest.useRealTimers();
		global.IS_REACT_ACT_ENVIRONMENT = oldActEnvironment;
	});
	test('連続入力をまとめ、待機中は判定を返さない', async () => {
		apiFetch.mockResolvedValue({ name: '会社概要' });
		await render('/typing-a');
		await render('/typing-b');
		expect(lastResult).toBeNull();
		expect(apiFetch).not.toHaveBeenCalled();
		await tick();
		expect(apiFetch).toHaveBeenCalledTimes(1);
		expect(apiFetch.mock.calls[0][0].path).toContain(
			encodeURIComponent('/typing-b')
		);
		expect(lastResult.name).toBe('会社概要');
	});
	test('以前の URL の遅い返答を現在の見本にしない', async () => {
		let finishOld;
		apiFetch
			.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						finishOld = resolve;
					})
			)
			.mockResolvedValue({ name: '新しいページ' });
		await render('/old-response');
		await tick();
		await render('/new-response');
		expect(lastResult).toBeNull();
		await tick();
		expect(lastResult.name).toBe('新しいページ');
		await act(async () => finishOld({ name: '古いページ' }));
		expect(lastResult.name).toBe('新しいページ');
	});
	test('失敗は名前なしと区別し、確認結果を返さない', async () => {
		const log = jest.spyOn(console, 'error').mockImplementation(() => {});
		try {
			apiFetch.mockRejectedValue(new Error('offline'));
			await render('/failed-response');
			await tick();
			expect(lastResult).toBeNull();
			expect(log).toHaveBeenCalled();
		} finally {
			log.mockRestore();
		}
	});
	test('対象外は問い合わせず、外部サイトは待ちのあとに名前なしになる', async () => {
		await render('/disabled', false);
		await tick();
		expect(lastResult).toBeNull();
		await render('https://other.example/');
		expect(lastResult).toBeNull();
		await tick();
		expect(lastResult).toEqual({
			url: 'https://other.example/',
			name: null,
		});
		expect(apiFetch).not.toHaveBeenCalled();
	});
	test.each([
		['検索語', ['会', '会社', 'about', 'ver1.0', 'Note: about']],
		['打ち始めのスキーム', ['h', 'https', 'https:', 'https://', '//']],
		['スキームの後ろが空白', ['https:// example.com']],
	])(
		'%s は待っても問い合わせず、確かめている間のままにする',
		async (_label, values) => {
			for (const value of values) {
				await render(value);
				expect(lastResult).toBeNull();
			}
			await tick();
			await tick();
			expect(lastResult).toBeNull();
			expect(apiFetch).not.toHaveBeenCalled();
		}
	);
	test('自サイトの URL を打っている途中は、ホスト名の途中でも判定せず、打ち終えた URL だけを問い合わせる', async () => {
		apiFetch.mockResolvedValue({ name: '会社概要' });
		for (const value of [
			'https://e',
			'https://exam',
			'https://example.com',
			'https://example.com/about',
		]) {
			await render(value);
			expect(lastResult).toBeNull();
		}
		await tick();
		expect(apiFetch).toHaveBeenCalledTimes(1);
		expect(lastResult).toEqual({
			url: 'https://example.com/about',
			name: '会社概要',
		});
	});
	test.each([
		['http・https 以外のスキーム', 'sms:09012345678'],
		['スキームを省いたドメインの形', 'example.com/company/'],
		['./ で始まる相対パス', './company/'],
	])(
		'%s は、待ちのあとに値を書き換えずに問い合わせる',
		async (_label, url) => {
			apiFetch.mockResolvedValue({ name: null });
			await render(url);
			expect(lastResult).toBeNull();
			expect(apiFetch).not.toHaveBeenCalled();
			await tick();
			expect(apiFetch).toHaveBeenCalledTimes(1);
			const { path } = apiFetch.mock.calls[0][0];
			expect(new URLSearchParams(path.split('?')[1]).get('url')).toBe(
				url
			);
			expect(lastResult).toEqual({ url, name: null });
		}
	);
	test('サイトの言語で問い合わせ、apiFetch が利用者の言語に変えない', async () => {
		apiFetch.mockResolvedValue({ name: '製品' });
		await render('/products/');
		await tick();
		const { path } = apiFetch.mock.calls[0][0];
		const query = new URLSearchParams(path.split('?')[1]);
		expect(query.get('url')).toBe('/products/');
		expect(query.getAll('_locale')).toEqual(['site']);
		// 実際の apiFetch のミドルウェアを通しても、_locale=site のまま届く。
		const actualApiFetch = jest.requireActual(
			'@wordpress/api-fetch'
		).default;
		let sentPath;
		actualApiFetch.setFetchHandler((options) => {
			sentPath = options.path;
			return Promise.resolve({ name: null });
		});
		await actualApiFetch({ path });
		expect(
			new URLSearchParams(sentPath.split('?')[1]).getAll('_locale')
		).toEqual(['site']);
	});
});
