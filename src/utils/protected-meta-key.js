import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

/**
 * 入力が止まってから、サーバーの判定に問い合わせるまで待つ時間（ミリ秒）。
 * Time to wait after typing stops before asking the server ( milliseconds ).
 */
export const PROTECTED_META_KEY_CHECK_DELAY = 300;

// サーバーの判定（名前 → 内部用か）。判定は編集中に変わらないため、同じ名前は問い合わせ直さない。
// The server's answers ( name -> internal or not ). They do not change while editing, so a name is not asked again.
const serverAnswers = new Map();
// 問い合わせ中の名前。同じ名前の問い合わせを 1 回にまとめる。
// Names being asked. Requests for the same name are merged into one.
const pendingRequests = new Map();

/**
 * WordPress が内部用として扱うカスタムフィールド名（「_」で始まる名前）かを返す。
 * サーバーの判定が届くまでの仮の判定に使う。
 * Returns whether WordPress treats the custom field name as internal ( a name starting with "_" ).
 * Used as a provisional check until the server's answer arrives.
 *
 * @param {string|undefined} name カスタムフィールド名 / Custom field name.
 * @return {boolean} 内部用なら true / True when internal.
 */
export const isProtectedMetaKey = (name) =>
	typeof name === 'string' && name.startsWith('_');

/**
 * 公開ページでカスタムフィールドの値を出せないか（内部用か）を、サーバーの判定に問い合わせる。
 * サーバーは公開ページと同じ判定（vk_blocks_is_post_meta_key_viewable。サイトのフィルターも反映）を返す。
 * Asks the server whether the value of the custom field cannot be shown on the public page ( whether it is internal ).
 * The server answers with the same check as the public page ( vk_blocks_is_post_meta_key_viewable, including the site's filter ).
 *
 * @param {string} name カスタムフィールド名 / Custom field name.
 * @return {Promise<boolean>} 内部用なら true。問い合わせに失敗したときは reject する / True when internal. Rejects when the request fails.
 */
export const fetchIsProtectedMetaKey = (name) => {
	// 待っている間に、別のブロックの問い合わせで判定が届いていることがあるため、届いた判定を先に使う
	// The answer may have arrived from another block's request during the wait, so an answer already received is used first.
	if (serverAnswers.has(name)) {
		return Promise.resolve(serverAnswers.get(name));
	}
	if (!pendingRequests.has(name)) {
		const request = apiFetch({
			path: addQueryArgs('/vk-blocks/v1/post_meta_key_viewable', {
				key: name,
			}),
		})
			.then((response) => {
				if (typeof response?.viewable !== 'boolean') {
					throw new Error('Unexpected response');
				}
				serverAnswers.set(name, !response.viewable);
				return !response.viewable;
			})
			.finally(() => {
				// 失敗した名前は覚えず、次に入力されたときに問い合わせ直す / Failed names are not remembered and are asked again next time.
				pendingRequests.delete(name);
			});
		pendingRequests.set(name, request);
	}
	return pendingRequests.get(name);
};

/**
 * 公開ページで使えないカスタムフィールド名を入力したときの注意書きを返す。
 * 「_」で始まる名前に限らず、サイトのフィルターで使えなくした名前にも出すため、理由を名前の形に結びつけない。
 * Returns the notice shown when a custom field name that cannot be used on the public page is entered.
 * It is also shown for names the site's filter rejects, not only names starting with "_", so it does not tie the reason to the form of the name.
 *
 * @return {string} 注意書き / Notice text.
 */
export const getProtectedMetaKeyNotice = () =>
	__(
		'This custom field cannot be used on the public page, so enter a different custom field name.',
		'vk-blocks'
	);

/**
 * カスタムフィールド名が内部用（公開ページで使えない）かを返し、入力中に内部用へ切り替わったときだけ、注意書きを 1 回読み上げる。
 * 入力が止まってから約 300ms 後にサーバーの判定に問い合わせ、届くまでと失敗したときは「_」で始まるかで仮に判定する。
 * 保存済みの値を開いたときは、サーバーの判定で内部用に変わっても読み上げない。
 * 名前を使うモード（入力欄を出すモード）でない間は、問い合わせず、読み上げない。モードに入った（戻った）ときは、その時点の判定を基準にし、読み上げない。
 * Returns whether the custom field name is internal ( cannot be used on the public page ), and announces the notice once when typing turns it internal.
 * Asks the server about 300ms after typing stops; until the answer arrives, or when the request fails, a name starting with "_" is treated as internal.
 * Nothing is announced for a saved name, even when the server's answer turns it internal.
 * While the mode that uses the name ( the mode that shows the input ) is off, nothing is asked or announced. On entering ( returning to ) the mode, the check at that point is the baseline and nothing is announced.
 *
 * @param {string|undefined} name             カスタムフィールド名 / Custom field name.
 * @param {boolean}          [isEnabled=true] 名前を使うモードか / Whether the mode that uses the name is on.
 * @return {boolean} 内部用なら true / True when internal.
 */
export const useProtectedMetaKeyNotice = (name, isEnabled = true) => {
	// サーバーの判定が届いたときに描き直すための値 / Value that triggers a re-render when the server's answer arrives.
	const [, setAnsweredName] = useState();

	// この描画の時点で、サーバーの判定が届いていたか / Whether the server's answer had arrived at this render.
	const hasServerAnswer = typeof name === 'string' && serverAnswers.has(name);
	const isProtected = hasServerAnswer
		? serverAnswers.get(name)
		: isProtectedMetaKey(name);

	// 入力が止まったら、まだ判定の無い名前をサーバーに問い合わせる / Once typing stops, ask the server about a name it has not answered.
	useEffect(() => {
		if (!isEnabled || typeof name !== 'string' || name === '') {
			return undefined;
		}
		if (serverAnswers.has(name)) {
			// 描画のあと（effect の前）に、別のブロックの問い合わせで届いた判定は、描き直して反映する
			// Re-render to apply an answer that arrived from another block's request after the render ( before the effect ).
			if (!hasServerAnswer) {
				setAnsweredName(name);
			}
			return undefined;
		}
		let isCurrentName = true;
		const timer = setTimeout(() => {
			fetchIsProtectedMetaKey(name).then(
				() => {
					if (isCurrentName) {
						setAnsweredName(name);
					}
				},
				(error) => {
					// 失敗したときは仮の判定のまま使う。原因を追えるよう記録だけ残す
					// Keep the provisional check on failure. Only log the cause so it can be traced.
					// eslint-disable-next-line no-console
					console.error(error);
				}
			);
		}, PROTECTED_META_KEY_CHECK_DELAY);
		return () => {
			isCurrentName = false;
			clearTimeout(timer);
		};
	}, [name, isEnabled, hasServerAnswer]);

	// 読み上げは、名前を書き換えた後に、名前を使うモードの間に内部用へ変わったときだけ
	// Announce only when the name turns internal, after it has been edited, while the mode that uses the name stays on.
	const initialName = useRef(name);
	const hasEdited = useRef(false);
	const wasProtected = useRef(isProtected);
	const wasEnabled = useRef(isEnabled);

	useEffect(() => {
		if (name !== initialName.current) {
			hasEdited.current = true;
		}
		if (
			isEnabled &&
			wasEnabled.current &&
			isProtected &&
			!wasProtected.current &&
			hasEdited.current
		) {
			speak(getProtectedMetaKeyNotice(), 'polite');
		}
		wasProtected.current = isProtected;
		wasEnabled.current = isEnabled;
	}, [name, isProtected, isEnabled]);

	return isProtected;
};
