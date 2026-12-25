/**
 * @jest-environment jsdom
 */
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DisplayCondition } from '../../src/components/display-condition';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@wordpress/i18n', () => ({
	__: (text) => text,
	sprintf: (format, ...args) => {
		let index = 0;
		return format.replace(/%s/g, () => args[index++]);
	},
}));

// チェックボックスと、その説明（help）だけを素直に描く / Render only the checkboxes and their help plainly.
jest.mock('@wordpress/components', () => ({
	PanelBody: ({ children }) => <div>{children}</div>,
	BaseControl: ({ id, help, children }) => (
		<div data-testid={id}>
			{children}
			{help && <p data-testid={`${id}-help`}>{help}</p>}
		</div>
	),
	CheckboxControl: ({ label, checked, onChange }) => (
		<li>
			<input
				type="checkbox"
				aria-label={label}
				checked={!!checked}
				onChange={(event) => onChange(event.target.checked)}
			/>
		</li>
	),
	RangeControl: () => null,
	SelectControl: () => null,
	TextControl: () => null,
	FormTokenField: ({ label }) => <p data-testid="token-field">{label}</p>,
	__experimentalToggleGroupControl: () => null,
	__experimentalToggleGroupControlOption: () => null,
}));

// エディタが持っているタクソノミーの一覧（テストごとに差し替える） / Taxonomies the editor has ( replaced per test ).
let mockTaxonomies = [];
jest.mock('@wordpress/data', () => ({
	useSelect: (callback) =>
		callback(() => ({ getTaxonomies: () => mockTaxonomies })),
}));

jest.mock(
	'../../src/components/display-condition/parent-filter-control',
	() => ({
		ParentFilterControl: () => null,
	})
);

jest.mock('@vkblocks/components/post-exclusion-control', () => ({
	PostExclusionControl: () => null,
}));

const POST_TYPES = [
	{ slug: 'post', label: 'Posts' },
	{ slug: 'page', label: 'Pages' },
];

const HIDDEN_NOTE =
	'“Hidden Docs” is not shown on the public page because site visitors cannot view this post type. Uncheck it.';

// Object のプロパティと同じ名前 / Names equal to Object properties.
const OBJECT_PROPERTY_NAMES = [
	'constructor',
	'__proto__',
	'toString',
	'hasOwnProperty',
	'valueOf',
];

// wp_localize_script と同じく、PHP の値を JSON にして、JS のオブジェクトリテラルとして読む
// Like wp_localize_script, encode the PHP value as JSON and read it as a JS object literal.
const localize = (data) =>
	// eslint-disable-next-line no-new-func
	new Function(`return ${JSON.stringify(data)};`)();

// ブロックの属性を持ち、変更を受けて描き直す親 / Parent that holds the block attributes and re-renders on changes.
const Wrapper = ({
	isCheckedPostType,
	labels,
	onSetAttributes,
	termsByTaxonomyName = {},
	isCheckedTerms = '[]',
	exclusionTerms = '[]',
	postTypes = POST_TYPES,
}) => {
	const [attributes, setAttributesState] = useState({
		numberPosts: 6,
		isCheckedPostType,
		taxQueryRelation: 'OR',
		isCheckedTerms,
		exclusionTerms,
		offset: 0,
		targetPeriod: 'all',
		order: 'DESC',
		orderby: 'date',
		selfIgnore: false,
		pagedlock: false,
		stickyPosts: 'include',
		searchKeyword: '',
		postParent: -1,
	});
	return (
		<DisplayCondition
			attributes={attributes}
			setAttributes={(updated) => {
				onSetAttributes(updated);
				setAttributesState((previous) => ({ ...previous, ...updated }));
			}}
			postTypesProps={postTypes}
			termsByTaxonomyName={termsByTaxonomyName}
			unviewablePostTypeLabels={labels}
		/>
	);
};

describe('DisplayCondition の訪問者が見られない投稿タイプ / post types that site visitors cannot view', () => {
	let container;
	let root;
	let onSetAttributes;

	const render = (
		isCheckedPostType,
		labels = [{ name: 'vkb_hidden', label: 'Hidden Docs' }],
		options = {}
	) => {
		act(() => {
			root.render(
				<Wrapper
					isCheckedPostType={isCheckedPostType}
					labels={labels}
					onSetAttributes={onSetAttributes}
					{...options}
				/>
			);
		});
	};
	// 投稿タイプの選択肢のラベル（ほかのチェックボックスは含めない） / Labels of the post type choices ( other checkboxes are excluded ).
	const getLabels = () =>
		Array.from(
			container.querySelectorAll(
				'[data-testid="vk_postList-postTypes"] > ul input[type="checkbox"]'
			)
		).map((input) => input.getAttribute('aria-label'));
	const getHelp = () =>
		container.querySelector('[data-testid="vk_postList-postTypes-help"]')
			?.textContent;

	beforeEach(() => {
		mockTaxonomies = [];
		onSetAttributes = jest.fn();
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(() => {
		act(() => {
			root.unmount();
		});
		container.remove();
	});

	it('保存済みの値は、名前を添えて末尾に残し、注記を出す / keeps a saved value at the end with its name and shows the note', () => {
		render('["post","vkb_hidden"]');
		expect(getLabels()).toEqual(['Posts', 'Pages', 'Hidden Docs']);
		expect(
			container.querySelector('[aria-label="Hidden Docs"]').checked
		).toBe(true);
		expect(getHelp()).toBe(HIDDEN_NOTE);
	});

	it('チェックを外しても同じ位置に残り、フォーカスが動かない。注記はチェックがあるときだけ / stays in place with the focus after being unchecked; the note shows only while checked', () => {
		render('["post","vkb_hidden"]');
		const hidden = container.querySelector('[aria-label="Hidden Docs"]');
		hidden.focus();
		expect(document.activeElement).toBe(hidden);

		// キーボードの Space と同じく click で外す / Uncheck with click, as the Space key does.
		act(() => {
			hidden.click();
		});

		// 同じ要素が、同じ位置に、未チェックで残る / The same element stays in the same place, unchecked.
		expect(container.querySelector('[aria-label="Hidden Docs"]')).toBe(
			hidden
		);
		expect(getLabels()).toEqual(['Posts', 'Pages', 'Hidden Docs']);
		expect(hidden.checked).toBe(false);
		expect(document.activeElement).toBe(hidden);
		expect(getHelp()).toBeUndefined();
		expect(onSetAttributes).toHaveBeenLastCalledWith(
			expect.objectContaining({ isCheckedPostType: '["post"]' })
		);

		// もう一度チェックすると、注記が戻る / Checking it again brings the note back.
		act(() => {
			hidden.click();
		});
		expect(container.querySelector('[aria-label="Hidden Docs"]')).toBe(
			hidden
		);
		expect(hidden.checked).toBe(true);
		expect(document.activeElement).toBe(hidden);
		expect(getHelp()).toBe(HIDDEN_NOTE);
	});

	it('名前の一覧に無い投稿タイプは、投稿タイプ名で出す。重複は 1 つにまとめる / shows the post type name when it is not in the labels, and merges duplicates', () => {
		render('["vkb_hidden","vkb_hidden","constructor"]', []);
		expect(getLabels()).toEqual([
			'Posts',
			'Pages',
			'vkb_hidden',
			'constructor',
		]);
	});

	it('名前が Object のプロパティと同じ投稿タイプも、名前の一覧から名前を出す / shows the label from the labels for a name equal to an Object property', () => {
		render(
			JSON.stringify(['post', ...OBJECT_PROPERTY_NAMES]),
			localize(
				OBJECT_PROPERTY_NAMES.map((name) => ({
					name,
					label: `${name} Docs`,
				}))
			)
		);
		expect(getLabels()).toEqual([
			'Posts',
			'Pages',
			...OBJECT_PROPERTY_NAMES.map((name) => `${name} Docs`),
		]);
	});

	it('選択肢にある投稿タイプだけなら、注記を出さない / shows no note when only offered post types are selected', () => {
		render('["post"]');
		expect(getLabels()).toEqual(['Posts', 'Pages']);
		expect(getHelp()).toBeUndefined();
	});

	describe('投稿タイプの名前と、チェックを外したときの選択 / post type names and the selection after unchecking', () => {
		// 投稿の「カテゴリー」と、対象の投稿タイプだけに付いた「VKB Cats」 / "Categories" of posts and "VKB Cats" attached only to the target post type.
		// チェックを外す操作は AdvancedCheckboxControl が選択から直接外すため、ターム・除外タームの選択は残る。
		// Unchecking is done by AdvancedCheckboxControl removing the name directly, so the selected terms and excluded terms stay.
		const TERMS = {
			termsByTaxonomyName: {
				category: [{ term_id: 1, name: 'News' }],
				vkb_cat: [{ term_id: 11, name: 'Guide' }],
			},
			isCheckedTerms: '[1,11]',
			exclusionTerms: '[1,11]',
		};
		const setTaxonomies = (postType) => {
			mockTaxonomies = [
				{
					slug: 'category',
					types: ['post'],
					hierarchical: true,
					labels: { name: 'Categories' },
				},
				{
					slug: 'vkb_cat',
					types: [postType],
					hierarchical: true,
					labels: { name: 'VKB Cats' },
				},
			];
		};

		// 投稿タイプのチェックボックスを押し、チェックの状態と、保存された属性の最新の値を返す / Click the post type checkbox and return its state and the latest saved attributes.
		const clickPostType = (label) => {
			const checkbox = Array.from(
				container.querySelectorAll(
					'[data-testid="vk_postList-postTypes"] > ul input[type="checkbox"]'
				)
			).find((input) => input.getAttribute('aria-label') === label);
			act(() => {
				checkbox.click();
			});
			return {
				checked: checkbox.checked,
				...onSetAttributes.mock.calls.reduce(
					(saved, [updated]) => ({ ...saved, ...updated }),
					{}
				),
			};
		};

		it.each(OBJECT_PROPERTY_NAMES)(
			'保存済みの %s は、チェックを外すと選択から外れる / a saved name equal to an Object property leaves the selection when unchecked',
			(name) => {
				render(JSON.stringify(['post', name]), []);
				expect(getLabels()).toEqual(['Posts', 'Pages', name]);

				const saved = clickPostType(name);
				expect(saved.checked).toBe(false);
				expect(saved.isCheckedPostType).toBe('["post"]');
				expect(getLabels()).toEqual(['Posts', 'Pages', name]);
			}
		);

		it.each(OBJECT_PROPERTY_NAMES)(
			'タクソノミーが付いた %s も、設定を開けて、チェックを外すと選択から外れ、もう一度付けられる / a name equal to an Object property with a taxonomy opens, leaves the selection when unchecked, and can be checked again',
			(name) => {
				setTaxonomies(name);
				render(JSON.stringify(['post', name]), [], TERMS);
				expect(getLabels()).toEqual(['Posts', 'Pages', name]);

				const saved = clickPostType(name);
				expect(saved.checked).toBe(false);
				expect(saved).toEqual(
					expect.objectContaining({
						isCheckedPostType: '["post"]',
						isCheckedTerms: '[1,11]',
						exclusionTerms: '[1,11]',
					})
				);

				const savedAgain = clickPostType(name);
				expect(savedAgain.checked).toBe(true);
				expect(savedAgain.isCheckedPostType).toBe(
					JSON.stringify(['post', name])
				);
			}
		);

		it.each(OBJECT_PROPERTY_NAMES)(
			'選択肢にある %s（タクソノミー付き）も、設定を開けて、チェックを外すと選択から外れる / an offered name equal to an Object property with a taxonomy opens and leaves the selection when unchecked',
			(name) => {
				setTaxonomies(name);
				render(JSON.stringify(['post', name]), [], {
					...TERMS,
					postTypes: [...POST_TYPES, { slug: name, label: 'Docs' }],
				});
				expect(getLabels()).toEqual(['Posts', 'Pages', 'Docs']);
				expect(getHelp()).toBeUndefined();

				const saved = clickPostType('Docs');
				expect(saved.checked).toBe(false);
				expect(saved).toEqual(
					expect.objectContaining({
						isCheckedPostType: '["post"]',
						isCheckedTerms: '[1,11]',
						exclusionTerms: '[1,11]',
					})
				);
			}
		);

		// 通常の名前（選択肢にあるもの・無いもの、タクソノミーの有無） / Normal names ( offered or not, with or without a taxonomy ).
		it.each([
			['page', 'Pages', false, '["post"]'],
			['page', 'Pages', true, '["post"]'],
			['vkb_normal', 'vkb_normal', true, '["post"]'],
		])(
			'通常の名前 %s（%s・タクソノミー %s）は、チェックを外すと %s になる / a normal name leaves the selection when unchecked',
			(name, label, hasTaxonomy, expectedPostTypes) => {
				if (hasTaxonomy) {
					setTaxonomies(name);
				}
				render(JSON.stringify(['post', name]), [], TERMS);

				const saved = clickPostType(label);
				expect(saved.checked).toBe(false);
				expect(saved).toEqual(
					expect.objectContaining({
						isCheckedPostType: expectedPostTypes,
						isCheckedTerms: '[1,11]',
						exclusionTerms: '[1,11]',
					})
				);
			}
		);
	});

	describe('タクソノミーの名前と、ターム辞書 / taxonomy names and the term dictionary', () => {
		// 投稿に付いた「カテゴリー」と、名前を変えて確かめるタクソノミー「Target Terms」 / "Categories" and "Target Terms" ( the taxonomy whose name is checked ), both attached to posts.
		const setTaxonomies = (name, hierarchical) => {
			mockTaxonomies = [
				{
					slug: 'category',
					types: ['post'],
					hierarchical: true,
					labels: { name: 'Categories' },
				},
				{
					slug: name,
					types: ['post'],
					hierarchical,
					labels: { name: 'Target Terms' },
				},
			];
		};

		// ターム辞書。inDictionary のときは、自分のキーとして確かめる名前のターム一覧を持つ / The term dictionary. With inDictionary, it has the terms of the name as an own key.
		const getTermsByTaxonomyName = (name, inDictionary) =>
			JSON.parse(
				`{"category":[{"term_id":1,"name":"News"}]${
					inDictionary
						? `,${JSON.stringify(name)}:[{"term_id":21,"name":"Target"}]`
						: ''
				}}`
			);

		// ターム欄に出ている、チェックボックスのターム名と、入力欄の見出し / Term names of the checkboxes and labels of the token fields in the term fields.
		const getTermFields = (baseControlId) => ({
			checkBoxes: Array.from(
				container.querySelectorAll(
					`[data-testid="${baseControlId}"] input[type="checkbox"]`
				)
			).map((input) => input.getAttribute('aria-label')),
			tokenFields: Array.from(
				container.querySelectorAll('[data-testid="token-field"]')
			)
				.map((field) => field.textContent)
				.filter((label) =>
					label.startsWith(
						baseControlId === 'vk_postList-terms'
							? 'Filter by'
							: 'Exclude by'
					)
				),
		});

		const NAMES = ['vkb_tax', '123', ...OBJECT_PROPERTY_NAMES];
		const CASES = NAMES.flatMap((name) =>
			[true, false].flatMap((hierarchical) =>
				[true, false].map((inDictionary) => {
					let expected = { checkBoxes: ['News'], tokenFields: [] };
					if (inDictionary && hierarchical) {
						expected = {
							checkBoxes: ['News', 'Target'],
							tokenFields: [],
						};
					} else if (inDictionary) {
						expected = {
							checkBoxes: ['News'],
							tokenFields: ['Target Terms'],
						};
					}
					return {
						test_condition_name: `「${name}」（${
							hierarchical ? '階層あり' : '階層なし'
						}）が、ターム辞書に${
							inDictionary
								? 'ある => 欄を出す'
								: '無い => 欄を出さない'
						}`,
						name,
						hierarchical,
						inDictionary,
						expected,
					};
				})
			)
		);

		it.each(CASES)(
			'$test_condition_name。保存済みのタームは消えない',
			({ name, hierarchical, inDictionary, expected }) => {
				setTaxonomies(name, hierarchical);
				render('["post"]', [], {
					termsByTaxonomyName: getTermsByTaxonomyName(
						name,
						inDictionary
					),
					isCheckedTerms: '[1,21]',
					exclusionTerms: '[1,21]',
				});

				expect(getTermFields('vk_postList-terms')).toEqual({
					checkBoxes: expected.checkBoxes,
					tokenFields: expected.tokenFields.map(
						(label) => `Filter by ${label}`
					),
				});
				expect(getTermFields('vk_postList-excludeTerms')).toEqual({
					checkBoxes: expected.checkBoxes,
					tokenFields: expected.tokenFields.map(
						(label) => `Exclude by ${label}`
					),
				});
				expect(onSetAttributes).toHaveBeenLastCalledWith(
					expect.objectContaining({
						isCheckedTerms: '[1,21]',
						exclusionTerms: '[1,21]',
					})
				);
			}
		);

		it('ターム辞書が空の配列（PHP の空の配列）のときは、欄を出さず、保存済みのタームは消えない / shows no term fields and keeps the saved terms when the term dictionary is an empty array', () => {
			setTaxonomies('vkb_tax', true);
			render('["post"]', [], {
				termsByTaxonomyName: [],
				isCheckedTerms: '[1,21]',
				exclusionTerms: '[1,21]',
			});
			expect(getTermFields('vk_postList-terms')).toEqual({
				checkBoxes: [],
				tokenFields: [],
			});
			expect(onSetAttributes).toHaveBeenLastCalledWith(
				expect.objectContaining({
					isCheckedTerms: '[1,21]',
					exclusionTerms: '[1,21]',
				})
			);
		});
	});
});
