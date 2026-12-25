/* eslint-disable jsdoc/check-tag-names */
/**
 * @jest-environment jsdom
 */
/* eslint-enable jsdoc/check-tag-names */

// テーブルブロックへの「先頭の列を固定する」追加で、既存の保存内容がリカバリーを求められないことを固定する。
//
// 新しい属性（stickyFirstColumn）は「横スクロールと見出し列がどちらも ON のときだけ」保存データに
// 書き出す作りのため、設定を触っていない表（設定なし・横スクロール・縦積み・見出し列だけ）の
// save の出力は 1 文字も変わらない、というのがこの機能の前提。
// それを確かめるため、deprecated を一切登録せずに保存済みの HTML を解析し、
// **現行の save だけで**検証に通ることを見る（deprecated 経由で救われているだけなら落ちる）。
// あわせて、固定の印（data-sticky-first-column）が出る条件と、出ない条件を確かめる。
//
// 保存済みの HTML は、このテストを追加する前の save（master）でも検証に通る形で書いている。

import {
	registerBlockType,
	unregisterBlockType,
	parse,
	serialize,
	createBlock,
} from '@wordpress/blocks';

jest.mock('@wordpress/i18n', () => {
	const actual = jest.requireActual('@wordpress/i18n');
	return {
		...actual,
		__: (text) => text,
		_x: (text) => text,
	};
});

// style.js を副作用込みで import して、本番と同じフィルタ（属性の追加・保存時の data 属性）を登録する。
// 属性を足すフィルタはブロックの登録時に走るため、必ずブロックを登録するより先に import する。
import '../../src/extensions/core/table/style';
import {
	metadata as tableMetadata,
	settings as tableSettings,
} from '@wordpress/block-library/build-module/table';

// 表の中身（ヘッダー + 本体 2 行）
const head = '<thead><tr><th>作物</th><th>1月</th></tr></thead>';
const plainBody =
	'<tbody><tr><td>トマト</td><td>A</td></tr><tr><td>なす</td><td>B</td></tr></tbody>';
const pastedHeaderBody =
	'<tbody><tr><th>トマト</th><td>A</td></tr><tr><th>なす</th><td>B</td></tr></tbody>';
const rowHeaderBody =
	'<tbody><tr><th scope="row">トマト</th><td>A</td></tr><tr><th scope="row">なす</th><td>B</td></tr></tbody>';

const table = (comment, figureAttributes, body) =>
	`<!-- wp:table${comment} -->\n<figure ${figureAttributes}><table class="has-fixed-layout">${head}${body}</table></figure>\n<!-- /wp:table -->`;

const SCROLLABLE =
	'class="wp-block-table is-style-vk-table-scrollable" data-scroll-breakpoint="table-scrollable-mobile"';
const STICKY = `${SCROLLABLE} data-sticky-first-column="true"`;
const VERTICAL =
	'class="wp-block-table is-style-vk-table-cell-vertical" data-cell-vertical-breakpoint="table-cell-vertical-mobile"';
const SCROLLABLE_VERTICAL =
	'class="wp-block-table is-style-vk-table-scrollable is-style-vk-table-cell-vertical" data-scroll-breakpoint="table-scrollable-mobile" data-cell-vertical-breakpoint="table-cell-vertical-mobile"';

// 設定を触っていない既存の表（このテストを追加する前の save でも検証に通る）
const EXISTING_TABLES = {
	'設定なし（通常のセルだけ）': table(
		'',
		'class="wp-block-table"',
		plainBody
	),
	'設定なし（貼り付けた scope の無い th）': table(
		'',
		'class="wp-block-table"',
		pastedHeaderBody
	),
	'設定なし（th scope="row"）': table(
		'',
		'class="wp-block-table"',
		rowHeaderBody
	),
	横スクロール: table(' {"scrollable":true}', SCROLLABLE, plainBody),
	'横スクロール + 見出し列（固定は OFF）': table(
		' {"scrollable":true}',
		SCROLLABLE,
		rowHeaderBody
	),
	縦積み: table(' {"cellVertical":true}', VERTICAL, plainBody),
	'横スクロール + 縦積み': table(
		' {"scrollable":true,"cellVertical":true}',
		SCROLLABLE_VERTICAL,
		plainBody
	),
};

// 検証に失敗したときの診断ログで jest-console が落ちないよう握りつぶす（成否は isValid で見る）
const muteParseConsole = () => {
	/* eslint-disable no-console */
	const spies = ['error', 'warn', 'info'].map((method) =>
		jest.spyOn(console, method).mockImplementation(() => {})
	);
	/* eslint-enable no-console */
	return () => spies.forEach((spy) => spy.mockRestore());
};

// HTML を解析して、先頭のブロックを返す
const parseFirstBlock = (html) => {
	const restore = muteParseConsole();
	let blocks = [];
	try {
		blocks = parse(html);
	} finally {
		restore();
	}
	return blocks[0];
};

// 保存される figure のタグ（開始タグ）を取り出す
const figureTagOf = (html) => html.match(/<figure[^>]*>/)[0];

// 3 つのセルを持つ行を作る
const bodyRows = (firstCellTag, firstCellScope) =>
	['トマト', 'なす'].map((content) => ({
		cells: [
			{
				content,
				tag: firstCellTag,
				...(firstCellScope && { scope: firstCellScope }),
			},
			{ content: 'A', tag: 'td' },
		],
	}));

describe('テーブル: 先頭の列の固定の追加後も、既存の保存内容が現行 save と一致する', () => {
	beforeAll(() => {
		// edit は不要なので最小スタブにする。deprecated は外し、現行 save だけで検証させる。
		registerBlockType(
			{ ...tableMetadata },
			{ ...tableSettings, edit: () => null, deprecated: [] }
		);
	});

	afterAll(() => {
		unregisterBlockType('core/table');
	});

	it.each(Object.entries(EXISTING_TABLES))(
		'%s はリカバリーを求められず、保存し直しても同じ HTML になる',
		(_label, html) => {
			const block = parseFirstBlock(html);
			expect(block.name).toBe('core/table');
			// false なら、固定の追加で既存の表の save 出力が変わったということ
			expect(block.isValid).toBe(true);
			// 既存の表は、固定が OFF として解釈される
			expect(block.attributes.stickyFirstColumn).toBe(false);
			// 開いて保存し直しても、HTML は 1 文字も変わらない
			expect(serialize(block)).toBe(html);
			expect(serialize(block)).not.toContain('data-sticky-first-column');
		}
	);

	it('前提: 既存の表の HTML に固定の印が含まれていない', () => {
		// HTML を固定の形式で作り直してしまうと、上の検証が意味を失うため
		Object.values(EXISTING_TABLES).forEach((html) => {
			expect(html).not.toContain('stickyFirstColumn');
			expect(html).not.toContain('data-sticky-first-column');
		});
	});

	describe('固定が効くとき', () => {
		const stickyHtml = table(
			' {"scrollable":true,"stickyFirstColumn":true}',
			STICKY,
			rowHeaderBody
		);

		it('固定の印（data-sticky-first-column）が保存され、リカバリーを求められない', () => {
			const block = parseFirstBlock(stickyHtml);
			expect(block.isValid).toBe(true);
			expect(block.attributes.stickyFirstColumn).toBe(true);
			expect(serialize(block)).toBe(stickyHtml);
		});

		it('縦積みと併用しても、固定の印は保存される', () => {
			const html = table(
				' {"scrollable":true,"cellVertical":true,"stickyFirstColumn":true}',
				'class="wp-block-table is-style-vk-table-scrollable is-style-vk-table-cell-vertical" data-scroll-breakpoint="table-scrollable-mobile" data-sticky-first-column="true" data-cell-vertical-breakpoint="table-cell-vertical-mobile"',
				rowHeaderBody
			);
			const block = parseFirstBlock(html);
			expect(block.isValid).toBe(true);
			expect(serialize(block)).toBe(html);
		});

		it('陽性対照: 固定の印が欠けた HTML は、現行 save と一致せず無効になる', () => {
			// 固定の印を出す save に変わっていなければ、この検証は通ってしまう。それを防ぐ
			const html = table(
				' {"scrollable":true,"stickyFirstColumn":true}',
				SCROLLABLE,
				rowHeaderBody
			);
			expect(parseFirstBlock(html).isValid).toBe(false);
		});
	});

	describe('固定の印を出さないとき', () => {
		// stickyFirstColumn が true でも、横スクロールと見出し列の両方がそろわなければ印は出ない
		it.each([
			[
				'横スクロールが OFF',
				{ stickyFirstColumn: true, body: bodyRows('th', 'row') },
			],
			[
				'見出し列が OFF（通常のセル）',
				{
					scrollable: true,
					stickyFirstColumn: true,
					body: bodyRows('td'),
				},
			],
			[
				'見出し列が OFF（scope の無い th）',
				{
					scrollable: true,
					stickyFirstColumn: true,
					body: bodyRows('th'),
				},
			],
			[
				'固定が OFF',
				{
					scrollable: true,
					stickyFirstColumn: false,
					body: bodyRows('th', 'row'),
				},
			],
		])('%s のときは、印を保存しない', (_label, attributes) => {
			const html = serialize(createBlock('core/table', attributes));
			expect(figureTagOf(html)).not.toContain('data-sticky-first-column');
		});

		it('3 つの条件がそろったときだけ、印を保存する', () => {
			const html = serialize(
				createBlock('core/table', {
					scrollable: true,
					stickyFirstColumn: true,
					body: bodyRows('th', 'row'),
				})
			);
			expect(figureTagOf(html)).toContain(
				'data-sticky-first-column="true"'
			);
		});

		it('固定の印が無い HTML は、現行 save と一致して有効になる', () => {
			// 見出し列が OFF のまま stickyFirstColumn だけ true になった表（行を消した後など）
			const html = table(
				' {"scrollable":true,"stickyFirstColumn":true}',
				SCROLLABLE,
				plainBody
			);
			const block = parseFirstBlock(html);
			expect(block.isValid).toBe(true);
			expect(serialize(block)).toBe(html);
		});
	});
});
