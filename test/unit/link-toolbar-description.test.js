import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import apiFetch from '@wordpress/api-fetch';
import LinkToolbar from '@vkblocks/components/link-toolbar';
import { useLinkTargetName } from '@vkblocks/components/link-toolbar/link-target-name';

// ポップオーバーの開閉は、テストごとに mockIsOpen で切り替える。
let mockIsOpen = false;

jest.mock('@wordpress/api-fetch', () => jest.fn());
jest.mock('@vkblocks/components/link-toolbar/link-target-name', () => ({
	useLinkTargetName: jest.fn(),
}));
jest.mock('@wordpress/block-editor', () => ({
	URLInput: () => <input aria-label="URL" />,
}));
jest.mock('@wordpress/components', () => ({
	TextControl: jest.requireActual('@wordpress/components').TextControl,
	ToolbarButton: ({ label, className }) => (
		<button aria-label={label} className={className} />
	),
	CheckboxControl: () => <input type="checkbox" />,
	Button: ({ children }) => <button>{children}</button>,
	Tooltip: ({ children }) => <>{children}</>,
	RadioControl: () => null,
	Dropdown: ({ renderToggle, renderContent }) => (
		<>
			{renderToggle({ isOpen: mockIsOpen, onToggle: () => {} })}
			{renderContent({ onClose: () => {} })}
		</>
	),
}));

const baseProps = {
	linkUrl: '/about',
	setLinkUrl: () => {},
	linkTarget: '',
	setLinkTarget: () => {},
	linkDescription: '',
	setLinkDescription: () => {},
};
const renderToolbar = (overrides = {}) => {
	const html = renderToStaticMarkup(
		<LinkToolbar {...baseProps} {...overrides} />
	);
	return new DOMParser().parseFromString(html, 'text/html');
};

describe('リンクの説明の表示', () => {
	beforeEach(() => {
		mockIsOpen = false;
		useLinkTargetName.mockReturnValue(null);
	});
	test('空欄の既存リンクに名前の見本を出し、入力欄から説明を参照する', () => {
		useLinkTargetName.mockReturnValue({ name: '会社概要 <テスト>' });
		const doc = renderToolbar();
		const input = doc.querySelector('input[type="text"]');
		const help = doc.getElementById(input.getAttribute('aria-describedby'));
		expect(help.textContent).toContain('会社概要 <テスト>');
		expect(help.textContent).toContain('If the title alone');
		expect(help.querySelector('[aria-live]')).toBeNull();
		expect(doc.querySelector('.has-missing-description')).toBeNull();
		const sections = [...doc.querySelector('form').children].map(
			(el) => el.className
		);
		expect(sections[0]).toContain('section-url');
		expect(sections[1]).toContain('section-description');
		expect(sections[2]).toContain('section-options');
	});
	test('名前なし・空白のみは点、注意アイコン、ボタンの名前で知らせる', () => {
		useLinkTargetName.mockReturnValue({ name: null });
		const doc = renderToolbar({ linkDescription: ' 　\n ' });
		const button = doc.querySelector('.has-missing-description');
		expect(button.getAttribute('aria-label')).toBe(
			'Input Link URL (link description not entered)'
		);
		expect(
			doc.querySelector('.vk-block-editor-link-description-warning')
				.textContent
		).toContain('Not entered yet.');
		expect(
			doc
				.querySelector('.vk-block-editor-link-description-warning svg')
				.getAttribute('aria-hidden')
		).toBe('true');
	});
	test('開いている間は、ボタンをリンクの解除の名前のままにし、点を付けない', () => {
		mockIsOpen = true;
		useLinkTargetName.mockReturnValue({ name: null });
		const doc = renderToolbar();
		const button = doc.querySelector(
			'.vk-block-editor-link-toolbar-button'
		);
		expect(button.getAttribute('aria-label')).toBe('Unlink');
		expect(doc.querySelector('.has-missing-description')).toBeNull();
		// 注意はポップオーバーの中に出る。
		expect(
			doc.querySelector('.vk-block-editor-link-description-warning')
				.textContent
		).toContain('Not entered yet.');
	});
	test.each([
		['確認中または失敗', {}, null],
		['入力済み', { linkDescription: '企業情報' }, { name: null }],
	])('%s は説明文1と4だけを表示する', (_label, props, result) => {
		useLinkTargetName.mockReturnValue(result);
		const doc = renderToolbar(props);
		const help = doc.querySelector('.components-base-control__help');
		expect(help.textContent).toContain('Screen readers read this text');
		expect(help.textContent).toContain('Enter words that tell');
		expect(help.textContent).not.toContain('Not entered yet.');
		expect(help.textContent).not.toContain('If this is left blank');
		expect(doc.querySelector('.has-missing-description')).toBeNull();
	});
	test.each(['', '   '])(
		'URL が空（%j）のときは説明文1と4だけを出し、問い合わせを有効にしない',
		(linkUrl) => {
			const doc = renderToolbar({ linkUrl });
			const help = doc.querySelector('.components-base-control__help');
			expect(help.textContent).toContain('Screen readers read this text');
			expect(help.textContent).toContain('Enter words that tell');
			expect(help.textContent).not.toContain('Not entered yet.');
			expect(help.textContent).not.toContain('If this is left blank');
			expect(doc.querySelector('.has-missing-description')).toBeNull();
			expect(useLinkTargetName.mock.calls.at(-1)[1]).toBe(false);
		}
	);
	test.each([
		['動的投稿リンク', { linkToPost: true }],
		['動的カスタムフィールド', { linkToCustomField: true }],
		[
			'ボタンとカード',
			{ linkDescription: undefined, setLinkDescription: undefined },
		],
	])('%s は案内を出さず問い合わせを有効にしない', (_label, props) => {
		const doc = renderToolbar(props);
		expect(
			doc.querySelector('.vk-block-editor-link-description-help')
		).toBeNull();
		expect(doc.querySelector('.has-missing-description')).toBeNull();
		expect(useLinkTargetName.mock.calls.at(-1)[1]).toBe(false);
	});
});

describe('URL 欄に入力している間の点と注意', () => {
	let root;
	let container;
	let oldActEnvironment;
	let oldParams;
	const typeUrl = async (linkUrl) => {
		await act(async () =>
			root.render(<LinkToolbar {...baseProps} linkUrl={linkUrl} />)
		);
	};
	const wait = async () => {
		await act(async () => {
			jest.advanceTimersByTime(300);
		});
	};
	const hasDot = () => !!container.querySelector('.has-missing-description');
	const hasWarning = () =>
		!!container.querySelector('.vk-block-editor-link-description-warning');
	beforeEach(() => {
		mockIsOpen = false;
		// この節だけは、実際の判定（待ち・URL の形・外部サイト）を通す。
		useLinkTargetName.mockImplementation(
			jest.requireActual(
				'@vkblocks/components/link-toolbar/link-target-name'
			).useLinkTargetName
		);
		oldActEnvironment = global.IS_REACT_ACT_ENVIRONMENT;
		global.IS_REACT_ACT_ENVIRONMENT = true;
		oldParams = window.vk_blocks_params;
		window.vk_blocks_params = { home_url: 'https://example.com/' };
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
		window.vk_blocks_params = oldParams;
		global.IS_REACT_ACT_ENVIRONMENT = oldActEnvironment;
		useLinkTargetName.mockReset();
	});
	test.each([
		['検索語', ['会', '会社', 'about', 'ver1.0', 'Note: about']],
		['打ち始めのスキーム', ['h', 'http', 'https:', 'https://']],
	])(
		'%s は待っても点も注意も出さず、問い合わせない',
		async (_label, values) => {
			for (const value of values) {
				await typeUrl(value);
				expect(hasDot()).toBe(false);
				expect(hasWarning()).toBe(false);
			}
			await wait();
			await wait();
			expect(hasDot()).toBe(false);
			expect(hasWarning()).toBe(false);
			expect(apiFetch).not.toHaveBeenCalled();
		}
	);
	test('自サイトの URL を打っている途中（ホスト名の途中を含む）は点も注意も出さない', async () => {
		apiFetch.mockResolvedValue({ name: '会社概要' });
		for (const value of [
			'https://e',
			'https://exam',
			'https://example.com',
			'https://example.com/about',
		]) {
			await typeUrl(value);
			expect(hasDot()).toBe(false);
			expect(hasWarning()).toBe(false);
		}
		await wait();
		expect(apiFetch).toHaveBeenCalledTimes(1);
		expect(hasDot()).toBe(false);
		expect(hasWarning()).toBe(false);
		expect(container.textContent).toContain('会社概要');
	});
	test.each([
		['Enter なしで確定したドメインの形の値', 'example.com/about'],
		['http・https 以外のスキームの値', 'sms:09012345678'],
	])('%s は、待ちのあとに点と注意を出す', async (_label, linkUrl) => {
		apiFetch.mockResolvedValue({ name: null });
		await typeUrl(linkUrl);
		expect(hasDot()).toBe(false);
		expect(hasWarning()).toBe(false);
		await wait();
		// 公開ページと同じ答えにするため、http:// を補わずに問い合わせる。
		const { path } = apiFetch.mock.calls[0][0];
		expect(new URLSearchParams(path.split('?')[1]).get('url')).toBe(
			linkUrl
		);
		expect(hasDot()).toBe(true);
		expect(hasWarning()).toBe(true);
	});
	test('確定した外部サイトの URL は、待ちのあとに点と注意を出す', async () => {
		await typeUrl('https://other.example/about');
		expect(hasDot()).toBe(false);
		expect(hasWarning()).toBe(false);
		await wait();
		expect(hasDot()).toBe(true);
		expect(hasWarning()).toBe(true);
		expect(apiFetch).not.toHaveBeenCalled();
	});
});
