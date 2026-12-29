/* eslint-disable jsdoc/check-tag-names -- Jest の実行環境指定に必要なタグ。 */
/**
 * @jest-environment jsdom
 */
import {
	jest,
	describe,
	beforeEach,
	afterEach,
	it,
	expect,
} from '@jest/globals';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useSelect } from '@wordpress/data';
import DynamicTextEdit from '../../src/blocks/_pro/dynamic-text/edit';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@wordpress/data', () => ({ useSelect: jest.fn() }));
jest.mock('@wordpress/i18n', () => ({
	__: (text) => text,
	_x: (text) => text,
	sprintf: (text) => text,
}));
jest.mock('@wordpress/components', () => ({
	PanelBody: () => null,
	SelectControl: () => null,
	BaseControl: () => null,
	CheckboxControl: () => null,
	TextControl: () => null,
	ToggleControl: () => null,
	__experimentalNumberControl: () => null,
}));
jest.mock('@wordpress/block-editor', () => ({
	useBlockProps: () => ({}),
	BlockControls: () => null,
	AlignmentControl: () => null,
	InspectorControls: () => null,
}));
jest.mock('@wordpress/server-side-render', () => ({
	__esModule: true,
	default: () => <div data-testid="server-side-render" />,
}));
jest.mock('@vkblocks/utils/disable-links', () => ({
	useDisableLinks: () => jest.fn(),
}));
jest.mock('@vkblocks/utils/protected-meta-key', () => ({
	useProtectedMetaKeyNotice: () => false,
	getProtectedMetaKeyNotice: () => '',
}));

const PASSWORD_NOTICE =
	'This custom field is hidden until the post password is entered.';

describe('DynamicTextEdit: カスタムフィールドのパスワード案内（#3431）', () => {
	let container;
	let root;

	beforeEach(() => {
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(() => {
		act(() => root.unmount());
		container.remove();
	});

	it.each([
		{
			name: 'パスワードを付ける',
			initialPassword: '',
			nextPassword: 'secret',
		},
		{
			name: 'パスワードを外す',
			initialPassword: 'secret',
			nextPassword: '',
		},
	])(
		'$nameと保存後にプレビューを読み直す（U-5）',
		({ initialPassword, nextPassword }) => {
			const savedPost = {
				password: initialPassword,
				modified: '2026-12-28T10:00:00',
			};
			let editedPassword = initialPassword;
			useSelect.mockImplementation((callback) =>
				callback((store) =>
					store === 'core/editor'
						? {
								getCurrentPostType: () => 'post',
								getCurrentPostAttribute: (key) =>
									savedPost[key] ?? '',
								getEditedPostAttribute: (key) =>
									key === 'password' ? editedPassword : '',
							}
						: { getCurrentUser: () => null }
				)
			);
			const attributes = {
				displayElement: 'custom-field',
				customFieldName: 'price',
				tagName: 'div',
			};
			const renderBlock = () =>
				act(() => {
					root.render(
						<DynamicTextEdit
							attributes={attributes}
							context={{ postId: 123 }}
							clientId="password-save-test"
							setAttributes={jest.fn()}
						/>
					);
				});

			// 保存前のパスワード変更ではプレビューと案内を切り替えない。
			// Keep the preview and notice unchanged until the password is saved.
			renderBlock();
			const initialPreview = container.querySelector(
				'[data-testid="server-side-render"]'
			);
			expect(initialPreview).not.toBeNull();
			editedPassword = nextPassword;
			renderBlock();
			expect(
				container.querySelector('[data-testid="server-side-render"]')
			).toBe(initialPreview);
			expect(container.textContent.includes(PASSWORD_NOTICE)).toBe(
				Boolean(initialPassword)
			);

			// 属性と投稿 ID が同じでも、保存後には再マウントして値を取り直す。
			// Remount after saving even when the block attributes and post ID stay the same.
			savedPost.password = nextPassword;
			savedPost.modified = '2026-12-28T10:01:00';
			renderBlock();
			expect(
				container.querySelector('[data-testid="server-side-render"]')
			).not.toBe(initialPreview);
			expect(container.textContent.includes(PASSWORD_NOTICE)).toBe(
				Boolean(nextPassword)
			);
		}
	);

	// 更新日時は秒単位なので、同じ秒に続けて保存すると値が変わらない。
	// The modified date has second precision, so it stays the same for saves within one second.
	it.each([
		{
			name: 'カスタムフィールド: パスワードを付ける',
			displayElement: 'custom-field',
			before: { password: '' },
			after: { password: 'secret' },
		},
		{
			name: 'カスタムフィールド: パスワードを外す',
			displayElement: 'custom-field',
			before: { password: 'secret' },
			after: { password: '' },
		},
		{
			name: 'カスタムフィールド: 別のパスワードに変える',
			displayElement: 'custom-field',
			before: { password: 'secret' },
			after: { password: 'another' },
		},
		{
			name: '抜粋: パスワードを外す',
			displayElement: 'post-excerpt',
			before: { password: 'secret', excerpt: 'A' },
			after: { password: '', excerpt: 'A' },
		},
		{
			name: '抜粋: 抜粋を変える',
			displayElement: 'post-excerpt',
			before: { password: '', excerpt: 'A' },
			after: { password: '', excerpt: 'B' },
		},
	])(
		'同じ秒に保存してもプレビューを読み直す: $name',
		({ displayElement, before, after }) => {
			let savedPost = { ...before, modified: '2026-12-28T10:00:00' };
			useSelect.mockImplementation((callback) =>
				callback((store) =>
					store === 'core/editor'
						? {
								getCurrentPostType: () => 'post',
								getCurrentPostAttribute: (key) =>
									savedPost[key] ?? '',
								getEditedPostAttribute: (key) =>
									savedPost[key] ?? '',
							}
						: { getCurrentUser: () => null }
				)
			);
			const attributes = {
				displayElement,
				customFieldName: 'price',
				tagName: 'div',
			};
			const renderPreview = () => {
				act(() => {
					root.render(
						<DynamicTextEdit
							attributes={attributes}
							context={{ postId: 123 }}
							clientId="same-second-test"
							setAttributes={jest.fn()}
						/>
					);
				});
				return container.querySelector(
					'[data-testid="server-side-render"]'
				);
			};

			const initialPreview = renderPreview();
			expect(initialPreview).not.toBeNull();
			// 保存内容が同じ間は読み直さない。
			// Do not reload while the saved post stays the same.
			expect(renderPreview()).toBe(initialPreview);

			savedPost = { ...savedPost, ...after };
			const nextPreview = renderPreview();
			expect(nextPreview).not.toBeNull();
			expect(nextPreview).not.toBe(initialPreview);
		}
	);

	it.each([
		{
			name: '保存済みの投稿パスワードあり',
			password: 'secret',
			notice: true,
		},
		{
			name: '保存済みの固定ページパスワードあり',
			postType: 'page',
			password: 'secret',
			notice: true,
		},
		{ name: 'パスワードなし', password: '', notice: false },
		{
			name: '未保存のパスワードだけあり',
			password: '',
			editedPassword: 'secret',
			notice: false,
		},
		{
			name: '保存済みのパスワードを未保存で解除',
			password: 'secret',
			editedPassword: '',
			notice: true,
		},
		{
			name: 'クエリーループ内',
			password: 'secret',
			context: { queryId: 0 },
			notice: false,
		},
		{
			name: '投稿タイプが未取得',
			postType: null,
			password: 'secret',
			notice: false,
		},
		{
			name: 'テンプレート編集中',
			postType: 'wp_template',
			password: 'secret',
			notice: false,
		},
		{
			name: 'テンプレートパーツ編集中',
			postType: 'wp_template_part',
			password: 'secret',
			notice: false,
		},
		{
			name: 'ナビゲーション編集中',
			postType: 'wp_navigation',
			password: 'secret',
			notice: false,
		},
		{
			name: 'フィールド名なし',
			customFieldName: '',
			password: 'secret',
			notice: false,
		},
		{
			name: '別の表示要素',
			displayElement: 'post-slug',
			password: 'secret',
			notice: false,
		},
	])(
		'$name',
		({
			password,
			editedPassword,
			notice,
			postType = 'post',
			context = {},
			customFieldName = 'price',
			displayElement = 'custom-field',
		}) => {
			// 保存済みと編集中の属性を分け、保存前の変更では案内が切り替わらないことを確かめる。
			// Keep saved and edited attributes separate to check unsaved password changes.
			useSelect.mockImplementation((callback) =>
				callback((store) =>
					store === 'core/editor'
						? {
								getCurrentPostType: () => postType,
								getCurrentPostAttribute: (key) =>
									key === 'password' ? password : '',
								getEditedPostAttribute: (key) =>
									key === 'password' ? editedPassword : '',
							}
						: { getCurrentUser: () => null }
				)
			);
			act(() => {
				root.render(
					<DynamicTextEdit
						attributes={{
							displayElement,
							customFieldName,
							tagName: 'div',
						}}
						context={context}
						clientId="password-test"
						setAttributes={jest.fn()}
					/>
				);
			});
			expect(container.textContent.includes(PASSWORD_NOTICE)).toBe(
				notice
			);
			expect(
				Array.from(
					container.querySelectorAll(
						'.alert.alert-warning.text-center.vk_dynamicText_passwordNotice'
					)
				).filter((element) => element.textContent === PASSWORD_NOTICE)
			).toHaveLength(notice ? 1 : 0);
		}
	);
});
