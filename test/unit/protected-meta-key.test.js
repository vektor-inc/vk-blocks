/**
 * @jest-environment jsdom
 */
import React, { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { speak } from '@wordpress/a11y';
import apiFetch from '@wordpress/api-fetch';
import {
	isProtectedMetaKey,
	getProtectedMetaKeyNotice,
	useProtectedMetaKeyNotice,
	fetchIsProtectedMetaKey,
	PROTECTED_META_KEY_CHECK_DELAY,
} from '../../src/utils/protected-meta-key';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@wordpress/i18n', () => ({
	__: (text) => text,
}));

jest.mock('@wordpress/a11y', () => ({
	speak: jest.fn(),
}));

jest.mock('@wordpress/api-fetch', () => ({
	__esModule: true,
	default: jest.fn(),
}));

// サーバーの判定は、エディタを開いている間は名前ごとに覚えておく作りのため、テストごとに別の名前を使う。
// The server's answers are remembered per name while editing, so each test uses its own names.

// 描いた回数（Probe の id ごと） / Number of renders ( per Probe id ).
const renderCounts = {};

// フックの戻り値を data 属性に出し、描いた回数を数える / Expose the hook's return value as a data attribute and count renders.
const Probe = ({ name, isEnabled = true, id = 'probe' }) => {
	const isProtected = useProtectedMetaKeyNotice(name, isEnabled);
	renderCounts[id] = (renderCounts[id] || 0) + 1;
	return <span data-id={id} data-protected={isProtected ? 'yes' : 'no'} />;
};

// 問い合わせた名前 / The name asked about.
const getRequestedKey = (call) =>
	new URL(call[0].path, 'http://example.com').searchParams.get('key');

// 問い合わせた名前の一覧（問い合わせた順） / Names asked about, in order.
const getRequestedKeys = () => apiFetch.mock.calls.map(getRequestedKey);

// その場で結果を渡す then を持つ値。回答が描画と effect の間に届いた状態を作るために使う。
// A value whose then passes the result at once. Used to make an answer arrive between the render and the effect.
const settledAtOnce = (value) => ({
	then: (onFulfilled) =>
		settledAtOnce(onFulfilled ? onFulfilled(value) : value),
	finally: (onFinally) => {
		onFinally();
		return settledAtOnce(value);
	},
});

describe('isProtectedMetaKey', () => {
	it.each([
		['_secret', true],
		['_edit_lock', true],
		['cta_url', false],
		['price_', false],
		['', false],
		[undefined, false],
		[null, false],
		[['_secret'], false],
	])('%p => %p', (name, expected) => {
		expect(isProtectedMetaKey(name)).toBe(expected);
	});
});

describe('getProtectedMetaKeyNotice', () => {
	// サイトのフィルターが「_」で始まらない名前を使えなくしたときにも出すため、名前の形を理由にしない
	// It is also shown when the site's filter rejects a name without "_", so the form of the name is not given as the reason.
	it('「_」で始まる名前を理由にしない / does not give a name starting with "_" as the reason', () => {
		expect(getProtectedMetaKeyNotice()).not.toMatch(/_/);
	});
});

describe('useProtectedMetaKeyNotice', () => {
	let container;
	let root;
	// 名前ごとのサーバーの判定（viewable）。無い名前は「_」で始まらなければ許可 / Server answers ( viewable ) per name; other names are allowed unless they start with "_".
	let serverViewable;

	const render = (name, isEnabled = true) => {
		act(() => {
			root.render(<Probe name={name} isEnabled={isEnabled} />);
		});
		return container.firstChild.getAttribute('data-protected');
	};

	// id を指定して、そのフックの戻り値を読む / Read the return value of the hook with the id.
	const getProtected = (id) =>
		container
			.querySelector(`[data-id="${id}"]`)
			.getAttribute('data-protected');

	// 名前ごとのサーバーの判定（viewable）。無い名前は「_」で始まらなければ許可 / The server's answer ( viewable ) per name; other names are allowed unless they start with "_".
	const getServerViewable = (key) =>
		Object.prototype.hasOwnProperty.call(serverViewable, key)
			? serverViewable[key]
			: !key.startsWith('_');

	// 入力が止まってからの待ち時間を進め、サーバーの判定を反映させる / Let the wait after typing pass and apply the server's answer.
	const waitForServer = async (ms = PROTECTED_META_KEY_CHECK_DELAY) => {
		await act(async () => {
			jest.advanceTimersByTime(ms);
		});
		await act(async () => {
			for (let i = 0; i < 10; i++) {
				await Promise.resolve();
			}
		});
		return container.firstChild.getAttribute('data-protected');
	};

	beforeEach(() => {
		jest.useFakeTimers();
		speak.mockClear();
		apiFetch.mockReset();
		serverViewable = {};
		apiFetch.mockImplementation((options) =>
			Promise.resolve({
				viewable: getServerViewable(getRequestedKey([options])),
			})
		);
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(() => {
		act(() => {
			root.unmount();
		});
		container.remove();
		jest.useRealTimers();
	});

	it('保存済みの「_」で始まる名前を開いたときは読み上げない / does not announce a saved internal name', async () => {
		expect(render('_saved_secret')).toBe('yes');
		expect(await waitForServer()).toBe('yes');
		expect(speak).not.toHaveBeenCalled();
	});

	it('入力中に「_」で始まる名前へ変わったときだけ 1 回読み上げる / announces once when typing turns the name internal', async () => {
		expect(render('typed_price')).toBe('no');
		expect(render('_')).toBe('yes');
		expect(render('_t')).toBe('yes');
		expect(render('_typed_price')).toBe('yes');
		expect(speak).toHaveBeenCalledTimes(1);
		expect(speak).toHaveBeenCalledWith(
			getProtectedMetaKeyNotice(),
			'polite'
		);

		// サーバーの判定が同じなら、注意書きは出たまま、読み上げも増えない / The same server answer keeps the notice without another announcement.
		expect(await waitForServer()).toBe('yes');
		expect(speak).toHaveBeenCalledTimes(1);

		// 通常の名前に戻してから再び「_」にしたら、もう 1 回読み上げる / Announces again after returning to a normal name.
		expect(render('typed_price')).toBe('no');
		expect(render('_typed_price')).toBe('yes');
		expect(speak).toHaveBeenCalledTimes(2);
	});

	it('入力が止まって約 300ms 後に、最後の名前だけを問い合わせる / asks only about the last name about 300ms after typing stops', async () => {
		render('d');
		await act(async () => {
			jest.advanceTimersByTime(100);
		});
		render('de');
		await act(async () => {
			jest.advanceTimersByTime(100);
		});
		render('debounce_name');
		await act(async () => {
			jest.advanceTimersByTime(PROTECTED_META_KEY_CHECK_DELAY - 1);
		});
		expect(apiFetch).not.toHaveBeenCalled();

		await waitForServer(1);
		expect(apiFetch).toHaveBeenCalledTimes(1);
		expect(apiFetch.mock.calls[0][0].path).toContain(
			'/vk-blocks/v1/post_meta_key_viewable'
		);
		expect(getRequestedKey(apiFetch.mock.calls[0])).toBe('debounce_name');
	});

	it('サイトのフィルターで許可された「_」で始まる名前は、サーバーの判定で注意書きを消す / hides the notice for an internal-looking name the site allows', async () => {
		serverViewable._allowed_price = true;
		// 判定が届くまでは仮の判定 / The provisional check until the answer arrives.
		expect(render('_allowed_price')).toBe('yes');
		expect(await waitForServer()).toBe('no');
		expect(speak).not.toHaveBeenCalled();
	});

	it('「_」で始まらない名前が保護されているときは、サーバーの判定で注意書きを出す。保存済みの値では読み上げない / shows the notice for a protected name without "_", without announcing a saved value', async () => {
		serverViewable.saved_protected = false;
		expect(render('saved_protected')).toBe('no');
		expect(await waitForServer()).toBe('yes');
		expect(speak).not.toHaveBeenCalled();
	});

	it('入力した名前がサーバーの判定で内部用に変わったときは、1 回読み上げる / announces once when the server turns a typed name internal', async () => {
		serverViewable.typed_protected = false;
		expect(render('typed_open')).toBe('no');
		expect(await waitForServer()).toBe('no');
		expect(render('typed_protected')).toBe('no');
		expect(await waitForServer()).toBe('yes');
		expect(speak).toHaveBeenCalledTimes(1);
	});

	it('問い合わせに失敗したとき・応答の形が違うときは、仮の判定のまま / keeps the provisional check when the request fails or the answer is malformed', async () => {
		apiFetch.mockImplementation(() => Promise.reject(new Error('network')));
		expect(render('_failed_name')).toBe('yes');
		expect(await waitForServer()).toBe('yes');
		expect(render('failed_name')).toBe('no');
		expect(await waitForServer()).toBe('no');

		apiFetch.mockImplementation(() => Promise.resolve({ viewable: 'no' }));
		expect(render('_malformed_name')).toBe('yes');
		expect(await waitForServer()).toBe('yes');
		expect(render('malformed_name')).toBe('no');
		expect(await waitForServer()).toBe('no');

		// 失敗の原因は記録に残す / The cause of each failure is logged.
		expect(console).toHaveErrored();
	});

	it('判定が届いた名前は問い合わせ直さず、戻したときはすぐに使う / reuses an answered name immediately without asking again', async () => {
		serverViewable._cached_price = true;
		render('_cached_price');
		expect(await waitForServer()).toBe('no');
		render('other_cached');
		await waitForServer();
		// 戻した直後から、届いていた判定を使う / The answer is used right after returning.
		expect(render('_cached_price')).toBe('no');
		await waitForServer();
		expect(
			apiFetch.mock.calls.filter(
				(call) => getRequestedKey(call) === '_cached_price'
			)
		).toHaveLength(1);
	});

	it('空の名前は問い合わせない / does not ask about an empty name', async () => {
		expect(render('')).toBe('no');
		expect(render(undefined)).toBe('no');
		await waitForServer();
		expect(apiFetch).not.toHaveBeenCalled();
	});

	describe('対象のモードの往復 / round trips of the target mode', () => {
		// まだ届けていない回答 / Answers not delivered yet.
		let undelivered;

		beforeEach(() => {
			undelivered = [];
			apiFetch.mockImplementation(
				(options) =>
					new Promise((resolve) => {
						const key = getRequestedKey([options]);
						undelivered.push(() =>
							resolve({ viewable: getServerViewable(key) })
						);
					})
			);
		});

		// 手順 / Steps:
		// [ 名前, 対象のモードか ] => その値で描き直す / Re-render with the values.
		// 'stop' => 入力が止まってからの待ち時間を進める（問い合わせが始まる） / Let the wait after typing pass ( the request starts ).
		// 'answer' => まだ届けていない回答を届ける / Deliver the answers not delivered yet.
		// { speak, requested } => その時点の読み上げの回数と、問い合わせた名前 / The number of announcements and the names asked about at that point.
		const ROUND_TRIPS = [
			{
				test_condition_name:
					'保存済みの「_」で始まる名前を開き、モードを離れて戻る => 読み上げない',
				steps: [
					['_trip_saved', true],
					'stop',
					'answer',
					['_trip_saved', false],
					'stop',
					'answer',
					['_trip_saved', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 0,
					requested: ['_trip_saved'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否された保存済みの名前を、モードの外で開く => 問い合わせない',
				viewable: { trip_saved_away: false },
				steps: [['trip_saved_away', false], 'stop', 'answer'],
				expected: { speak: 0, requested: [], protected: 'no' },
			},
			{
				test_condition_name:
					'フィルターで拒否された保存済みの名前を、モードの外で開いてからモードに入る => 入ってから問い合わせ、読み上げない',
				viewable: { trip_saved_enter: false },
				steps: [
					['trip_saved_enter', false],
					'stop',
					'answer',
					{ speak: 0, requested: [] },
					['trip_saved_enter', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 0,
					requested: ['trip_saved_enter'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'入力して「_」で始まる名前に変わり（読み上げ済み）、モードを離れて戻る => 読み上げは 1 回のまま',
				steps: [
					['trip_typed', true],
					'stop',
					'answer',
					['_trip_typed', true],
					{ speak: 1 },
					'stop',
					'answer',
					['_trip_typed', false],
					['_trip_typed', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 1,
					requested: ['trip_typed', '_trip_typed'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否される名前を入力し、問い合わせが始まる前にモードを離れる => 問い合わせず、読み上げない',
				viewable: { trip_before_request: false },
				steps: [
					['trip_open_1', true],
					'stop',
					'answer',
					['trip_before_request', true],
					['trip_before_request', false],
					'stop',
					'answer',
				],
				expected: {
					speak: 0,
					requested: ['trip_open_1'],
					protected: 'no',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否される名前を入力し、問い合わせが始まる前に離れて戻る => 戻ってから問い合わせ、表示中に内部用へ変わるので 1 回読み上げる',
				viewable: { trip_before_request_back: false },
				steps: [
					['trip_open_2', true],
					'stop',
					'answer',
					['trip_before_request_back', true],
					['trip_before_request_back', false],
					'stop',
					'answer',
					{ speak: 0, requested: ['trip_open_2'] },
					['trip_before_request_back', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 1,
					requested: ['trip_open_2', 'trip_before_request_back'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否される名前を入力し、回答の前に離れる => 回答が届いても、モードの外で描き直されても読み上げない',
				viewable: { trip_during: false },
				steps: [
					['trip_open_3', true],
					'stop',
					'answer',
					['trip_during', true],
					'stop',
					['trip_during', false],
					'answer',
					['trip_during', false],
				],
				expected: {
					speak: 0,
					requested: ['trip_open_3', 'trip_during'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否される名前を入力し、回答の前に離れ、回答が届いてから戻る => 戻ったときも読み上げない',
				viewable: { trip_during_back: false },
				steps: [
					['trip_open_4', true],
					'stop',
					'answer',
					['trip_during_back', true],
					'stop',
					['trip_during_back', false],
					'answer',
					{ speak: 0 },
					['trip_during_back', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 0,
					requested: ['trip_open_4', 'trip_during_back'],
					protected: 'yes',
				},
			},
			{
				test_condition_name:
					'フィルターで拒否される名前を入力し、回答（読み上げ）の後に離れて戻る => 読み上げは 1 回のまま',
				viewable: { trip_after: false },
				steps: [
					['trip_open_5', true],
					'stop',
					'answer',
					['trip_after', true],
					'stop',
					'answer',
					{ speak: 1 },
					['trip_after', false],
					['trip_after', true],
					'stop',
					'answer',
				],
				expected: {
					speak: 1,
					requested: ['trip_open_5', 'trip_after'],
					protected: 'yes',
				},
			},
		];

		it.each(ROUND_TRIPS)(
			'$test_condition_name',
			async ({ viewable = {}, steps, expected }) => {
				Object.assign(serverViewable, viewable);
				for (const step of steps) {
					if (Array.isArray(step)) {
						render(step[0], step[1]);
					} else if (step === 'stop') {
						await act(async () => {
							jest.advanceTimersByTime(
								PROTECTED_META_KEY_CHECK_DELAY
							);
						});
					} else if (step === 'answer') {
						await act(async () => {
							undelivered
								.splice(0)
								.forEach((deliver) => deliver());
							for (let i = 0; i < 10; i++) {
								await Promise.resolve();
							}
						});
					} else {
						if (step.speak !== undefined) {
							expect(speak).toHaveBeenCalledTimes(step.speak);
						}
						if (step.requested !== undefined) {
							expect(getRequestedKeys()).toEqual(step.requested);
						}
					}
				}
				expect(speak).toHaveBeenCalledTimes(expected.speak);
				expect(getRequestedKeys()).toEqual(expected.requested);
				expect(
					container.firstChild.getAttribute('data-protected')
				).toBe(expected.protected);
			}
		);
	});

	it('描画のあとに、同じ名前の判定が（別のブロックの問い合わせで）届いたときも、描き直して反映する / re-renders when the answer for the name arrives after the render', () => {
		serverViewable.after_render_rejected = false;
		apiFetch.mockImplementation((options) =>
			settledAtOnce({
				viewable: getServerViewable(getRequestedKey([options])),
			})
		);
		// 描画のあと、effect の前に、別のブロックとして同じ名前を問い合わせる / Ask about the same name as another block, after the render and before the effect.
		const OtherBlock = ({ name }) => {
			useLayoutEffect(() => {
				fetchIsProtectedMetaKey(name);
			}, [name]);
			return null;
		};
		act(() => {
			root.render(
				<>
					<Probe id="after-render" name="after_render_rejected" />
					<OtherBlock name="after_render_rejected" />
				</>
			);
		});
		expect(getProtected('after-render')).toBe('yes');
		expect(speak).not.toHaveBeenCalled();
	});

	it('判定が届いている名前を描くときは、描き直しを増やさない / does not add re-renders for an answered name', async () => {
		serverViewable._render_count_a = true;
		serverViewable._render_count_b = true;
		render('_render_count_a');
		render('_render_count_b');
		await waitForServer();
		render('_render_count_a');
		await waitForServer();

		// 別のブロックとして、判定が届いている名前で開く / Open with an answered name as another block.
		renderCounts.answered = 0;
		act(() => {
			root.render(
				<Probe key="answered" id="answered" name="_render_count_a" />
			);
		});
		await waitForServer();
		expect(renderCounts.answered).toBe(1);
		expect(getProtected('answered')).toBe('no');

		// 判定が届いている別の名前に変える / Change to another answered name.
		act(() => {
			root.render(
				<Probe key="answered" id="answered" name="_render_count_b" />
			);
		});
		await waitForServer();
		expect(renderCounts.answered).toBe(2);
		expect(getProtected('answered')).toBe('no');
	});

	it('待っている間に、同じ名前の判定が（別のブロックの問い合わせで）届いたときは、問い合わせ直さない / does not ask again when the answer for the name arrives during the wait', async () => {
		serverViewable.wait_shared_rejected = false;
		act(() => {
			root.render(<Probe id="first" name="wait_shared_rejected" />);
		});
		await act(async () => {
			jest.advanceTimersByTime(PROTECTED_META_KEY_CHECK_DELAY - 100);
		});
		// 先のブロックの問い合わせが始まる前に、同じ名前の別のブロックを開く / Open another block with the same name before the first one asks.
		act(() => {
			root.render(
				<>
					<Probe id="first" name="wait_shared_rejected" />
					<Probe id="second" name="wait_shared_rejected" />
				</>
			);
		});
		// 先のブロックの回答が、後のブロックの待ち時間の間に届く / The first block's answer arrives during the second block's wait.
		await waitForServer(100);
		expect(getProtected('first')).toBe('yes');
		expect(getProtected('second')).toBe('no');

		await waitForServer(PROTECTED_META_KEY_CHECK_DELAY - 100);
		expect(getRequestedKeys()).toEqual(['wait_shared_rejected']);
		expect(getProtected('second')).toBe('yes');
	});
});
