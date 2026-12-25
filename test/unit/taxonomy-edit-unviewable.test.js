/**
 * @jest-environment jsdom
 */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TaxonomyEdit from '../../src/blocks/_pro/taxonomy/edit';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@wordpress/i18n', () => ({
	__: (text) => text,
	sprintf: (format, ...args) => {
		let index = 0;
		return format.replace(/%s/g, () => args[index++]);
	},
}));

// 選択肢だけを素直に描く / Render only the choices plainly.
jest.mock('@wordpress/components', () => ({
	PanelBody: ({ children }) => <div>{children}</div>,
	SelectControl: ({ options }) => (
		<ul data-testid="taxonomy-options">
			{options.map((option) => (
				<li key={option.value} data-value={option.value}>
					{option.label}
				</li>
			))}
		</ul>
	),
	ToggleControl: () => null,
}));

jest.mock('@wordpress/block-editor', () => ({
	InspectorControls: ({ children }) => <div>{children}</div>,
	useBlockProps: (props) => props,
}));

jest.mock('@wordpress/server-side-render', () => ({
	__esModule: true,
	default: () => <div data-testid="server-side-render" />,
}));

const NOTE = '(not shown on the public page)';

const OBJECT_PROPERTY_NAMES = [
	'constructor',
	'__proto__',
	'hasOwnProperty',
	'toString',
	'valueOf',
];

// 出せないタクソノミー（名前と表示名） / Taxonomies that may not be shown ( name and label ).
const UNVIEWABLE_TAXONOMIES = [
	{ name: 'vkb_hidden_tax', label: 'Hidden Tax' },
	{ name: 'constructor', label: 'Constructor Tax' },
	{ name: '__proto__', label: 'Proto Tax' },
];

// wp_localize_script と同じく、PHP の値を JSON にして、JS のオブジェクトリテラルとして読む
// Like wp_localize_script, encode the PHP value as JSON and read it as a JS object literal.
const localize = (data) =>
	// eslint-disable-next-line no-new-func
	new Function(`return ${JSON.stringify(data)};`)();

describe('TaxonomyEdit: 公開ページに出せないタクソノミーが保存されているとき / when a taxonomy that may not be shown is saved', () => {
	let container;
	let root;

	beforeEach(() => {
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(() => {
		act(() => {
			root.unmount();
		});
		container.remove();
		delete global.vkTaxonomy;
	});

	const render = (isSelectedTaxonomy, editThemes, unviewableTaxonomies) => {
		global.vkTaxonomy = localize({
			taxonomyOption: [
				{ label: 'Please select taxonomy', value: '' },
				{ label: 'Categories', value: 'category' },
			],
			unviewableTaxonomyLabels: unviewableTaxonomies,
			editThemes,
		});
		act(() => {
			root.render(
				<TaxonomyEdit
					attributes={{ isSelectedTaxonomy }}
					setAttributes={() => {}}
				/>
			);
		});
	};

	const getOptionLabels = () =>
		Array.from(
			container.querySelectorAll('[data-testid="taxonomy-options"] li')
		).map((item) => item.textContent);

	const hasMissingWarning = () =>
		container.textContent.includes('Specified taxonomy does not exist.');

	it.each([
		{
			test_condition_name: '通常の名前の、出せないタクソノミー',
			selected: 'vkb_hidden_tax',
			label: `Hidden Tax ${NOTE}`,
		},
		{
			test_condition_name:
				'名前が「constructor」の、出せないタクソノミー',
			selected: 'constructor',
			label: `Constructor Tax ${NOTE}`,
		},
		{
			test_condition_name: '名前が「__proto__」の、出せないタクソノミー',
			selected: '__proto__',
			label: `Proto Tax ${NOTE}`,
		},
	])(
		'$test_condition_name => 注記付きの選択肢を足す',
		({ selected, label }) => {
			render(selected, false, UNVIEWABLE_TAXONOMIES);
			expect(getOptionLabels()).toEqual([
				'Please select taxonomy',
				'Categories',
				label,
			]);
			expect(hasMissingWarning()).toBe(false);
		}
	);

	it.each([
		{
			test_condition_name: '選択肢にあるタクソノミー',
			selected: 'category',
			editThemes: false,
			warning: false,
		},
		{
			test_condition_name:
				'登録されていない、通常の名前（テーマを編集できない人）',
			selected: 'vkb_missing_tax',
			editThemes: false,
			warning: true,
		},
		...OBJECT_PROPERTY_NAMES.map((selected) => ({
			test_condition_name: `出せないタクソノミーの一覧に無い「${selected}」（テーマを編集できない人）`,
			selected,
			editThemes: false,
			warning: true,
		})),
		{
			test_condition_name:
				'登録されていない、通常の名前（テーマを編集できる人）',
			selected: 'vkb_missing_tax',
			editThemes: true,
			warning: false,
		},
	])(
		'$test_condition_name => 選択肢を足さない',
		({ selected, editThemes, warning }) => {
			render(
				selected,
				editThemes,
				UNVIEWABLE_TAXONOMIES.filter(
					(taxonomy) => taxonomy.name !== selected
				)
			);
			expect(getOptionLabels()).toEqual([
				'Please select taxonomy',
				'Categories',
			]);
			expect(hasMissingWarning()).toBe(warning);
		}
	);

	it('出せないタクソノミーが無いときの値（空の一覧） / an empty list when there is none', () => {
		render('vkb_missing_tax', false, []);
		expect(getOptionLabels()).toEqual([
			'Please select taxonomy',
			'Categories',
		]);
		expect(hasMissingWarning()).toBe(true);
	});
});
