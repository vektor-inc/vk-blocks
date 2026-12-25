import apiFetch from '@wordpress/api-fetch';
import { useEffect, useState } from '@wordpress/element';

// URL 欄には、ページ名の検索語や打ちかけのスキームもそのまま入り、Enter を押さなくても保存される。
// 保存されたまま公開ページでリンク先になる形のうち、検索語と見分けられるものを URL とみなす。
// 形ごとの扱い（境界を含む）は test/unit/link-toolbar-target-name.test.js の表にある。
const URL_FORMS = [
	// http(s) と、スキームを省いた //。ホスト名の 1 文字目まで打たれたものだけ（https:// までは打ちかけ）。
	/^(?:https?:)?\/\/[^\s/?#]/i,
	// / で始まるサイト内のパス。
	/^\/(?!\/)/,
	// ページ内の #、クエリだけの ?、./ と ../ で始まる相対パス。
	/^(?:#|\?|\.\.?\/)/,
	// http(s) 以外のスキーム（mailto:・tel:・sms:・ftp: など）。直後が空白のもの（Note: about など）は検索語とみなす。
	/^(?!https?:)[a-z][a-z0-9+.-]*:(?!\s)/i,
	// スキームを省いたドメインの形（example.com/about など）。最後の区切りが英字 2 文字以上のものだけ（ver1.0 などを除く）。
	/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i,
];

export const isUrlLike = (url) => {
	const value = typeof url === 'string' ? url.trim() : '';
	return URL_FORMS.some((pattern) => pattern.test(value));
};

// PHP は scheme や port より先に host を比較する。URL() による補正はせず、
// 両方が通常のホスト表記のときだけ、明らかな外部サイトと判断する。
export const isClearlyUnnamedUrl = (url, homeUrl) => {
	const value = typeof url === 'string' ? url.trim() : '';
	if (/^#|^(?:mailto|tel):/i.test(value)) {
		return true;
	}
	const hostPattern =
		/^(?:https?:)?\/\/([a-z0-9.-]+)(?::[0-9]+)?(?:[/?#]|$)/i;
	const target = value.match(hostPattern);
	const home = typeof homeUrl === 'string' && homeUrl.match(hostPattern);
	return !!(
		target &&
		home &&
		target[1].toLowerCase() !== home[1].toLowerCase()
	);
};

export const createNameResolver = (fetchName) => {
	const cache = new Map();
	return (url) => {
		if (!cache.has(url)) {
			// 同時に同じ URL を使うブロックでも問い合わせを共有する。失敗は再試行可能にする。
			cache.set(
				url,
				Promise.resolve()
					.then(() => fetchName(url))
					.then((result) => {
						if (
							!result ||
							!(
								result.name === null ||
								typeof result.name === 'string'
							)
						) {
							throw new Error(
								'Invalid link target name response'
							);
						}
						return result.name;
					})
					.catch((error) => {
						cache.delete(url);
						throw error;
					})
			);
		}
		return cache.get(url);
	};
};

const resolveName = createNameResolver((url) =>
	apiFetch({
		// 公開ページはサイトの言語で読み上げるので、見本もサイトの言語で問い合わせる。
		// apiFetch は、path に _locale が無いときだけ利用者の言語（_locale=user）を付ける。
		path: `/vk-blocks/v1/link-target-name?url=${encodeURIComponent(url)}&_locale=site`,
	})
);

export const useLinkTargetName = (url, enabled, homeUrl) => {
	const [result, setResult] = useState(null);
	const value = typeof url === 'string' ? url.trim() : '';
	// 検索語や打ち始めの値は、名前を確かめている間として扱い、問い合わせない。
	const isTarget = enabled && isUrlLike(value);
	useEffect(() => {
		if (!isTarget) {
			return;
		}
		let isCurrent = true;
		// 連続入力をまとめ、古い URL の返答を現在の欄へ反映しない。
		const timer = setTimeout(() => {
			// 外部サイトなど、問い合わせずに名前が無いと分かる URL も、同じ待ちのあとに反映する（ホスト名を打つ途中で点を出さない）。
			if (isClearlyUnnamedUrl(value, homeUrl)) {
				setResult({ url: value, name: null });
				return;
			}
			// 公開ページは保存された値をそのまま使うので、formatLinkUrl のように http:// を補わず、値のまま問い合わせる。
			resolveName(value).then(
				(name) => {
					if (isCurrent) {
						setResult({ url: value, name });
					}
				},
				(error) => {
					// 取得失敗は未入力の警告に変えず、診断用にコンソールへ残す。
					// eslint-disable-next-line no-console
					console.error(
						'Unable to resolve the link target name.',
						error
					);
					if (isCurrent) {
						setResult({ url: value, failed: true });
					}
				}
			);
		}, 300);
		return () => {
			isCurrent = false;
			clearTimeout(timer);
		};
	}, [value, isTarget, homeUrl]);

	if (!isTarget) {
		return null;
	}
	return result?.url === value && !result.failed ? result : null;
};
