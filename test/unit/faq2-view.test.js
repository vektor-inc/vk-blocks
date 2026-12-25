/* eslint-disable jsdoc/check-tag-names */
/**
 * @jest-environment jsdom
 */
/* eslint-enable jsdoc/check-tag-names */

// よくある質問ブロックのフロント用スクリプト（view.js）の単体テスト。
// Unit tests for the FAQ block frontend script (view.js).

const VIEW_SCRIPT_PATH = '../../src/blocks/faq2/view.js';

/**
 * 公開ページに出力される新ブロック（faq2）の HTML を返す。
 * Return the front-end HTML of the current FAQ block (faq2).
 *
 * @param {string} accordionClass アコーディオンのクラス / accordion classes
 * @return {string} HTML
 */
const newBlockHtml = (accordionClass) => `
<div class="wp-block-vk-blocks-faq2 vk_faq ${accordionClass}">
	<div class="vk_faq-header"></div>
	<dl class="vk_faq-body">
		<dt class="wp-block-vk-blocks-faq2-q vk_faq_title" aria-label="Question"><p>Can I <strong>cancel</strong>?</p><p>Second line</p></dt>
		<dd class="wp-block-vk-blocks-faq2-a vk_faq_content" aria-label="Answer"><p>Yes.</p></dd>
	</dl>
	<div class="vk_faq-footer"></div>
</div>`;

/**
 * 公開ページに出力される旧ブロック（faq）の HTML を返す。
 * Return the front-end HTML of the legacy FAQ block (faq).
 *
 * @param {string} accordionClass アコーディオンのクラス / accordion classes
 * @return {string} HTML
 */
const oldBlockHtml = (accordionClass) => `
<dl class="wp-block-vk-blocks-faq vk_faq ${accordionClass}">
	<dt class="vk_faq_title" aria-label="Question">Can I <strong>cancel</strong>?</dt>
	<dd class="vk_faq_content" aria-label="Answer"><p>Yes.</p></dd>
</dl>`;

/**
 * body に HTML を置いてから view.js を読み込む。
 * Put the HTML into body, then load view.js.
 *
 * @param {string} html 公開ページの HTML / front-end HTML
 */
const loadView = (html) => {
	document.body.innerHTML = html;
	jest.isolateModules(() => require(VIEW_SCRIPT_PATH));
};

/**
 * キーを押して、既定の動作が止められたかを返す。
 * Press a key and return whether the default action was prevented.
 *
 * @param {Element} target 押す要素 / target element
 * @param {string}  key    キー / key
 * @return {boolean} 既定の動作が止められたら true / true when prevented
 */
const pressKey = (target, key) =>
	!target.dispatchEvent(
		new window.KeyboardEvent('keydown', {
			key,
			bubbles: true,
			cancelable: true,
		})
	);

afterEach(() => {
	document.body.innerHTML = '';
});

describe.each([
	['faq2', newBlockHtml],
	['faq (legacy)', oldBlockHtml],
])('FAQ accordion: %s', (blockName, html) => {
	const getElements = () => ({
		block: document.querySelector('.vk_faq'),
		title: document.querySelector('.vk_faq_title'),
		button: document.querySelector('[role="button"]'),
		content: document.querySelector('.vk_faq_content'),
	});

	it('puts the button inside dt and names it with the question text', () => {
		document.body.innerHTML = html('');
		const questionHtml = document.querySelector('dt').innerHTML;

		loadView(html('vk_faq-accordion vk_faq-accordion-close'));
		const { title, button, content } = getElements();

		// dt stays a dt and the inner element is the button / dt は dt のまま、ボタンは中の要素が受け持つ
		expect(title.tagName).toBe('DT');
		['role', 'aria-label', 'aria-expanded'].forEach((name) =>
			expect(title.hasAttribute(name)).toBe(false)
		);
		// Focusable by click only, not a Tab stop / クリックでだけフォーカスでき、Tab では止まらない
		expect(title.getAttribute('tabindex')).toBe('-1');
		expect(title.hasAttribute('aria-controls')).toBe(false);
		expect(button.parentElement).toBe(title);
		expect(title.childNodes).toHaveLength(1);

		// The question content moves into the button as is / 質問の中身はそのままボタンの中へ移る
		expect(button.innerHTML).toBe(questionHtml);
		expect(button.hasAttribute('aria-label')).toBe(false);
		expect(button.getAttribute('tabindex')).toBe('0');
		expect(button.getAttribute('aria-controls')).toBe(content.id);
	});

	it.each([
		['close', 'false', 'true'],
		['open', 'true', 'false'],
	])(
		'toggles once per operation from the %s state',
		(state, before, after) => {
			loadView(html(`vk_faq-accordion vk_faq-accordion-${state}`));
			const { block, title, button } = getElements();
			const expanded = () => button.getAttribute('aria-expanded');

			expect(expanded()).toBe(before);

			// Clicking the row padding (dt) or the question text toggles once / 行の余白（dt）と質問文（ボタンの中）のどちらを押しても1回だけ切り替わる
			title.click();
			expect(expanded()).toBe(after);
			button.querySelector('strong').click();
			expect(expanded()).toBe(before);
			button.click();
			expect(expanded()).toBe(after);

			// Enter / Space toggle once and Space does not scroll / Enter / Space は1回だけ切り替え、Space のスクロールを止める
			expect(pressKey(button, 'Enter')).toBe(true);
			expect(expanded()).toBe(before);
			expect(pressKey(button, ' ')).toBe(true);
			expect(expanded()).toBe(after);
			expect(pressKey(button, 'Tab')).toBe(false);
			expect(expanded()).toBe(after);

			// Keys also work while the row has focus / 行にフォーカスがあるときもキーが効く
			expect(pressKey(title, ' ')).toBe(true);
			expect(expanded()).toBe(before);
			expect(pressKey(title, 'Enter')).toBe(true);
			expect(expanded()).toBe(after);

			// Classes follow the state / クラスも状態に合わせて切り替わる
			const isOpen = after === 'true';
			expect(block.classList.contains('vk_faq-accordion-open')).toBe(
				isOpen
			);
			expect(block.classList.contains('vk_faq-accordion-close')).toBe(
				!isOpen
			);
		}
	);

	it('moves focus to the button when the row padding or arrow is clicked', () => {
		loadView(html('vk_faq-accordion vk_faq-accordion-close'));
		const { title, button } = getElements();
		const focus = jest.spyOn(button, 'focus');

		// Clicking inside the button leaves focusing to the browser / ボタンの中を押したときはブラウザの標準の動きに任せる
		button.querySelector('strong').click();
		expect(focus).not.toHaveBeenCalled();

		// Focus moves to the button without scrolling the page / ページをスクロールさせずにフォーカスをボタンへ移す
		title.click();
		expect(document.activeElement).toBe(button);
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it('leaves a non-accordion FAQ untouched', () => {
		document.body.innerHTML = html('');
		const before = document.body.innerHTML;

		loadView(before);

		expect(document.body.innerHTML).toBe(before);
	});
});
