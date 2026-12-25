import { findLabelByName } from '../../src/utils/find-label-by-name';

// PHP から受け取る組の一覧（名前と表示名） / Pairs of a name and a label, as received from PHP.
const LIST = JSON.parse(
	JSON.stringify([
		{ name: 'vkb_hidden', label: 'Hidden' },
		{ name: 'constructor', label: 'Constructor Label' },
		{ name: '__proto__', label: 'Proto Label' },
		{ name: 'hasOwnProperty', label: 'Own Label' },
		{ name: 'toString', label: 'String Label' },
		{ name: 'valueOf', label: 'Value Label' },
		{ name: '123', label: 'Number Label' },
		{ name: 'vkb_empty_label', label: '' },
	])
);

describe('findLabelByName', () => {
	// 名前の形 × 一覧にある・ない / Shape of the name x in the list or not.
	it.each([
		{
			test_condition_name: '通常の名前で、一覧にある',
			list: LIST,
			name: 'vkb_hidden',
			expected: 'Hidden',
		},
		{
			test_condition_name: '「constructor」で、一覧にある',
			list: LIST,
			name: 'constructor',
			expected: 'Constructor Label',
		},
		{
			test_condition_name: '「__proto__」で、一覧にある',
			list: LIST,
			name: '__proto__',
			expected: 'Proto Label',
		},
		{
			test_condition_name: '「hasOwnProperty」で、一覧にある',
			list: LIST,
			name: 'hasOwnProperty',
			expected: 'Own Label',
		},
		{
			test_condition_name: '「toString」で、一覧にある',
			list: LIST,
			name: 'toString',
			expected: 'String Label',
		},
		{
			test_condition_name: '「valueOf」で、一覧にある',
			list: LIST,
			name: 'valueOf',
			expected: 'Value Label',
		},
		{
			test_condition_name: '数字だけの名前で、一覧にある',
			list: LIST,
			name: '123',
			expected: 'Number Label',
		},
		{
			test_condition_name: '表示名が空の文字列の組 => 空の文字列を返す',
			list: LIST,
			name: 'vkb_empty_label',
			expected: '',
		},
		{
			test_condition_name: '通常の名前で、一覧に無い',
			list: LIST,
			name: 'category',
			expected: undefined,
		},
		...[
			'constructor',
			'__proto__',
			'hasOwnProperty',
			'toString',
			'valueOf',
		].map((name) => ({
			test_condition_name: `「${name}」で、一覧に無い`,
			list: [{ name: 'vkb_hidden', label: 'Hidden' }],
			name,
			expected: undefined,
		})),
		{
			test_condition_name: '数字だけの名前で、一覧に無い',
			list: [{ name: 'vkb_hidden', label: 'Hidden' }],
			name: '123',
			expected: undefined,
		},
		{
			test_condition_name: '数値で探す（文字列の名前とは別物）',
			list: LIST,
			name: 123,
			expected: undefined,
		},
		{
			test_condition_name: '空の名前',
			list: [{ name: '', label: 'Empty' }],
			name: '',
			expected: undefined,
		},
		{
			test_condition_name: 'null の名前',
			list: LIST,
			name: null,
			expected: undefined,
		},
		{
			test_condition_name: 'undefined の名前',
			list: LIST,
			name: undefined,
			expected: undefined,
		},
		{
			test_condition_name: '一覧が無い（undefined）',
			list: undefined,
			name: 'vkb_hidden',
			expected: undefined,
		},
		{
			test_condition_name: '一覧が null',
			list: null,
			name: 'vkb_hidden',
			expected: undefined,
		},
		{
			test_condition_name:
				'一覧が、名前をキーにしたオブジェクト（組の一覧ではない）',
			list: { vkb_hidden: 'Hidden' },
			name: 'vkb_hidden',
			expected: undefined,
		},
		{
			test_condition_name: '組の形でない要素は飛ばす',
			list: [
				null,
				'vkb_hidden',
				{ name: 'vkb_hidden' },
				{ name: 'vkb_hidden', label: 1 },
				{ name: 'vkb_hidden', label: 'Hidden' },
			],
			name: 'vkb_hidden',
			expected: 'Hidden',
		},
	])('$test_condition_name', ({ list, name, expected }) => {
		expect(findLabelByName(list, name)).toBe(expected);
	});
});
