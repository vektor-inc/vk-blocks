// テーブルブロックの「先頭の列を各行の見出しにする」処理（first-column.js）の単体テスト。
//
// 観点:
// - 0 列目は「論理上の列」で決める。縦結合（rowspan）の下の行では、各行の最初のセルは 0 列目ではない
// - ON の判定は「いずれかの行の 0 列目が th かつ scope="row"」（行を足すと新しい行は td で始まるため）
// - 書き換えは 0 列目のセルだけ。ほかのセルと、セルのほかの属性（内容・結合数・配置）は変えない
// - 渡した配列は書き換えず、書き換えるセルが無ければ同じ配列をそのまま返す

import {
	getFirstColumnCellPositions,
	isFirstColumnRowHeader,
	isFirstColumnRowHeaderMixed,
	setFirstColumnRowHeader,
} from '../../src/extensions/core/table/first-column';

// テスト対象が引数を書き換えていないことを確かめるため、入力を再帰的に凍結する
const deepFreeze = (value) => {
	if (value && typeof value === 'object' && !Object.isFrozen(value)) {
		Object.freeze(value);
		Object.values(value).forEach(deepFreeze);
	}
	return value;
};

const td = (content, extra = {}) => ({ content, tag: 'td', ...extra });
const th = (content, extra = {}) => ({ content, tag: 'th', ...extra });
const row = (...cells) => ({ cells });

// 行を足したあとの表を再現する（1 行目は th scope="row"、足した 2 行目は td）
const mixedBody = () => [
	row(th('A', { scope: 'row' }), td('1')),
	row(td('B'), td('2')),
];

describe('getFirstColumnCellPositions', () => {
	test.each([
		['行が無い', [], []],
		['配列でない', undefined, []],
		['セルが無い行', [row()], []],
		[
			'単純な表は各行の先頭',
			[row(td('a'), td('b')), row(td('c'), td('d'))],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 1, cellIndex: 0 },
			],
		],
		[
			'0 列目の縦結合の下の行には 0 列目のセルが無い',
			[
				row(td('a', { rowspan: '2' }), td('b')),
				row(td('c')),
				row(td('d'), td('e')),
			],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 2, cellIndex: 0 },
			],
		],
		[
			'縦結合の値は数値でも数える',
			[
				row(td('a', { rowspan: 3 }), td('b')),
				row(td('c')),
				row(td('d')),
				row(td('e'), td('f')),
			],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 3, cellIndex: 0 },
			],
		],
		[
			'rowspan="0" は最後の行まで結合する',
			[
				row(td('a', { rowspan: '0' }), td('b')),
				row(td('c')),
				row(td('d')),
			],
			[{ rowIndex: 0, cellIndex: 0 }],
		],
		[
			'0 列目が横結合でも 0 列目のセルは先頭のまま',
			[
				row(td('a', { colspan: '2' }), td('b')),
				row(td('c'), td('d'), td('e')),
			],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 1, cellIndex: 0 },
			],
		],
		[
			'横結合と縦結合を併せた結合セルの下では 2 列ぶん右へずれる',
			[
				row(td('a', { rowspan: '2', colspan: '2' }), td('b')),
				row(td('c')),
				row(td('d'), td('e'), td('f')),
			],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 2, cellIndex: 0 },
			],
		],
		[
			'0 列目以外の縦結合は 0 列目の数え方に影響しない',
			[row(td('a'), td('b', { rowspan: '2' })), row(td('c'))],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 1, cellIndex: 0 },
			],
		],
		[
			'数字でない結合数は 1 とみなす',
			[row(td('a', { rowspan: 'x', colspan: '' })), row(td('b'))],
			[
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 1, cellIndex: 0 },
			],
		],
		[
			'colspan が 0 のセルでも、縦結合の下の行の先頭は 0 列目にならない',
			[
				row(td('a', { colspan: '0', rowspan: '2' }), td('b')),
				row(td('c'), td('d')),
			],
			[{ rowIndex: 0, cellIndex: 0 }],
		],
		[
			'colspan が負の値のセルでも、縦結合の下の行の先頭は 0 列目にならない',
			[
				row(td('a', { colspan: '-3', rowspan: '2' }), td('b')),
				row(td('c'), td('d')),
			],
			[{ rowIndex: 0, cellIndex: 0 }],
		],
	])('%s', (_label, rows, expected) => {
		expect(getFirstColumnCellPositions(deepFreeze(rows))).toEqual(expected);
	});
});

describe('isFirstColumnRowHeader', () => {
	test.each([
		['行が無い', [], false],
		['通常のセルだけ（既存の表）', [row(td('a'), td('b'))], false],
		[
			'他のページから貼り付けた scope の無い th は OFF',
			[row(th('a'), td('b'))],
			false,
		],
		[
			'0 列目の全行が th scope="row"',
			[
				row(th('a', { scope: 'row' }), td('b')),
				row(th('c', { scope: 'row' }), td('d')),
			],
			true,
		],
		['行を足した直後の混在でも ON のまま', mixedBody(), true],
		[
			'0 列目以外にある th scope="row" は数えない',
			[row(td('a'), th('b', { scope: 'row' }))],
			false,
		],
		[
			'scope="col" の th は行の見出しではない',
			[row(th('a', { scope: 'col' }), td('b'))],
			false,
		],
		[
			'縦結合の下の行の最初のセルは 0 列目ではないので数えない',
			[
				row(td('a', { rowspan: '2' }), td('b')),
				row(th('c', { scope: 'row' })),
			],
			false,
		],
	])('%s', (_label, body, expected) => {
		expect(isFirstColumnRowHeader(deepFreeze(body))).toBe(expected);
	});

	test('配列でなければ false', () => {
		expect(isFirstColumnRowHeader(undefined)).toBe(false);
		expect(isFirstColumnRowHeader(null)).toBe(false);
	});
});

describe('setFirstColumnRowHeader', () => {
	test('ON で 0 列目のセルを th scope="row" にし、内容や配置は残す', () => {
		const body = deepFreeze([
			row(td('a', { align: 'center' }), td('b')),
			row(td('c'), td('d')),
		]);
		const result = setFirstColumnRowHeader(body, true);

		expect(result).toEqual([
			row(
				{ content: 'a', tag: 'th', scope: 'row', align: 'center' },
				td('b')
			),
			row({ content: 'c', tag: 'th', scope: 'row' }, td('d')),
		]);
		expect(isFirstColumnRowHeader(result)).toBe(true);
	});

	test('OFF で 0 列目のセルを td に戻し、scope を消す', () => {
		const body = deepFreeze([
			row(th('a', { scope: 'row', align: 'right' }), td('b')),
			row(th('c', { scope: 'row' }), td('d')),
		]);
		const result = setFirstColumnRowHeader(body, false);

		expect(result).toEqual([
			row({ content: 'a', tag: 'td', align: 'right' }, td('b')),
			row(td('c'), td('d')),
		]);
		expect(result[0].cells[0]).not.toHaveProperty('scope');
		expect(isFirstColumnRowHeader(result)).toBe(false);
	});

	test('ON → OFF で、元の通常のセルの表に戻る', () => {
		const original = deepFreeze([
			row(td('a'), td('b')),
			row(td('c'), td('d')),
		]);
		const result = setFirstColumnRowHeader(
			setFirstColumnRowHeader(original, true),
			false
		);
		expect(result).toEqual(original);
	});

	test('行を足したあとの混在から ON にすると、全行がそろう', () => {
		const body = deepFreeze(mixedBody());
		const result = setFirstColumnRowHeader(body, true);
		expect(result[0].cells[0]).toEqual(th('A', { scope: 'row' }));
		expect(result[1].cells[0]).toEqual(th('B', { scope: 'row' }));
		// 変える必要の無かった行は同じオブジェクトのまま
		expect(result[0]).toBe(body[0]);
	});

	test('貼り付けた scope の無い th は、ON で scope="row" が足されるだけ', () => {
		const result = setFirstColumnRowHeader(
			deepFreeze([row(th('a'), td('b'))]),
			true
		);
		expect(result).toEqual([row(th('a', { scope: 'row' }), td('b'))]);
	});

	test('0 列目が縦結合の表では、結合したセルだけを書き換える', () => {
		const body = deepFreeze([
			row(td('a', { rowspan: '2' }), td('b')),
			row(td('c')),
			row(td('d'), td('e')),
		]);
		const result = setFirstColumnRowHeader(body, true);

		expect(result[0].cells[0]).toEqual(
			th('a', { rowspan: '2', scope: 'row' })
		);
		// 結合の下の行の最初のセルは 1 列目なので、td のまま
		expect(result[1].cells[0]).toEqual(td('c'));
		expect(result[2].cells[0]).toEqual(th('d', { scope: 'row' }));
		// 0 列目以外のセルは変えない
		expect(result[0].cells[1]).toEqual(td('b'));
		expect(result[2].cells[1]).toEqual(td('e'));
	});

	test('OFF でも 0 列目以外の th は変えない', () => {
		const body = deepFreeze([
			row(th('a', { scope: 'row' }), th('b', { scope: 'col' })),
		]);
		const result = setFirstColumnRowHeader(body, false);
		expect(result[0].cells[0]).toEqual(td('a'));
		expect(result[0].cells[1]).toEqual(th('b', { scope: 'col' }));
	});

	test('書き換えるセルが無ければ、渡した配列をそのまま返す', () => {
		const alreadyOn = deepFreeze([row(th('a', { scope: 'row' }), td('b'))]);
		expect(setFirstColumnRowHeader(alreadyOn, true)).toBe(alreadyOn);

		const alreadyOff = deepFreeze([row(td('a'), td('b'))]);
		expect(setFirstColumnRowHeader(alreadyOff, false)).toBe(alreadyOff);

		const empty = deepFreeze([]);
		expect(setFirstColumnRowHeader(empty, true)).toBe(empty);
	});

	test('配列でなければそのまま返す', () => {
		expect(setFirstColumnRowHeader(undefined, true)).toBeUndefined();
	});
});

describe('colspan の大きさに左右されない', () => {
	test.each(['1', '2', '1001', '2000000000'])(
		'colspan が %s でも、0 列目の位置は同じ',
		(colspan) => {
			const rows = deepFreeze([
				row(td('a', { colspan, rowspan: '2' }), td('b')),
				row(td('c'), td('d')),
				row(td('e'), td('f')),
			]);

			// 1 行目の結合セルが 2 行ぶん 0 列目を占めるので、2 行目の先頭は 0 列目ではない
			expect(getFirstColumnCellPositions(rows)).toEqual([
				{ rowIndex: 0, cellIndex: 0 },
				{ rowIndex: 2, cellIndex: 0 },
			]);
		}
	);

	test('colspan が非常に大きくても、書き換えの結果は同じ', () => {
		const body = deepFreeze([
			row(td('a', { colspan: '2000000000', rowspan: '2' }), td('b')),
			row(td('c')),
		]);
		const result = setFirstColumnRowHeader(body, true);

		expect(result[0].cells[0]).toEqual(
			th('a', { colspan: '2000000000', rowspan: '2', scope: 'row' })
		);
		expect(result[1].cells[0]).toEqual(td('c'));
	});
});

// 結合数の文字列を整数にする（数字でなければ 1）
const parseSpanForReference = (value) =>
	Number.isNaN(parseInt(value, 10)) ? 1 : parseInt(value, 10);

// 旧方式（列ごとに「縦結合で残っている行数」の配列を持って数える素朴な実装）。
// 現行の実装と結果が一致することを確かめるための参照用で、小さい表だけに使う。
const getFirstColumnCellPositionsReference = (rows) => {
	const positions = [];
	let pending = [];

	rows.forEach((tableRow, rowIndex) => {
		// 次の行へ持ち越す残り行数（現在の行の分を 1 減らす）
		const nextPending = pending.map((count) => Math.max(count - 1, 0));

		let column = 0;
		tableRow.cells.forEach((cell, cellIndex) => {
			// 上の行の縦結合で埋まっている列は飛ばす
			while ((pending[column] || 0) > 0) {
				column++;
			}
			if (column === 0) {
				positions.push({ rowIndex, cellIndex });
			}

			const colspan = Math.max(parseSpanForReference(cell.colspan), 1);
			let rowspan = parseSpanForReference(cell.rowspan);
			// rowspan="0" は section の最後の行まで結合する指定
			if (rowspan === 0) {
				rowspan = rows.length - rowIndex;
			}
			if (rowspan > 1) {
				for (let c = column; c < column + colspan; c++) {
					nextPending[c] = Math.max(nextPending[c] || 0, rowspan - 1);
				}
			}
			column += colspan;
		});

		pending = nextPending;
	});

	return positions;
};

// 乱数の種を固定した疑似乱数（Park-Miller 法）。毎回同じ表が作られる
const createRandom = (seed) => {
	let state = seed;
	return () => {
		state = (state * 48271) % 2147483647;
		return state / 2147483647;
	};
};

describe('getFirstColumnCellPositions: 旧方式との一致', () => {
	// 未設定・空・数字でない・0・負・文字列・数値・大きめの値を混ぜる
	const SPANS = [
		undefined,
		'',
		'x',
		'0',
		'-2',
		'1',
		'2',
		'3',
		0,
		1,
		2,
		4,
		'7',
		'40',
		'1500',
	];

	test('結合数をばらばらにした 3000 件の表で、旧方式と同じ結果になる', () => {
		const random = createRandom(20261029);
		const pick = () => SPANS[Math.floor(random() * SPANS.length)];

		let tablesWithVerticalMerge = 0;
		for (let i = 0; i < 3000; i++) {
			// 1〜7 行、行ごとに 0〜4 セル
			const rows = Array.from(
				{ length: 1 + Math.floor(random() * 7) },
				() =>
					row(
						...Array.from(
							{ length: Math.floor(random() * 5) },
							() => td('a', { colspan: pick(), rowspan: pick() })
						)
					)
			);

			const expected = getFirstColumnCellPositionsReference(rows);
			expect(getFirstColumnCellPositions(rows)).toEqual(expected);

			// 縦結合で 0 列目のセルが飛ばされた表の数を数える
			const nonEmptyRows = rows.filter(
				(tableRow) => tableRow.cells.length > 0
			).length;
			if (expected.length < nonEmptyRows) {
				tablesWithVerticalMerge++;
			}
		}

		// 縦結合が効いた表が十分に含まれていないと、比較の意味が薄れる
		expect(tablesWithVerticalMerge).toBeGreaterThan(300);
	});
});

describe('先頭の列の判定: 表が大きくても処理量が増えない', () => {
	// 結合数が大きいセルを 300 個並べた 1 行目に、300 行の縦結合を続けた表。
	// 旧方式では、この表で 1 秒を超える（Node 単体の測定で約 2 秒）
	const createWideMergedBody = () => [
		row(
			...Array.from({ length: 300 }, (_, i) =>
				td(`x${i}`, { colspan: '1000', rowspan: '0' })
			)
		),
		...Array.from({ length: 300 }, (_, i) => row(td(`y${i}`))),
	];

	// 判定の中心の関数と、編集画面で描画のたびに呼ぶ関数
	test.each([
		['getFirstColumnCellPositions', getFirstColumnCellPositions],
		['isFirstColumnRowHeaderMixed', isFirstColumnRowHeaderMixed],
	])('%s は 1 秒未満で終わる', (_name, run) => {
		const body = deepFreeze(createWideMergedBody());

		const start = Date.now();
		run(body);
		const elapsed = Date.now() - start;

		expect(elapsed).toBeLessThan(1000);
	});

	test('0 列目が最後の行まで縦結合されているので、先頭の列のセルは 1 つだけ', () => {
		expect(
			getFirstColumnCellPositions(deepFreeze(createWideMergedBody()))
		).toEqual([{ rowIndex: 0, cellIndex: 0 }]);
	});
});

describe('isFirstColumnRowHeaderMixed', () => {
	test.each([
		['行が無い', [], false],
		['配列でない', undefined, false],
		['通常のセルだけ（OFF の表）', [row(td('a')), row(td('b'))], false],
		[
			'貼り付けた scope の無い th だけ（OFF の表）',
			[row(th('a')), row(th('b'))],
			false,
		],
		[
			'全行が th scope="row"（そろっている）',
			[
				row(th('a', { scope: 'row' }), td('x')),
				row(th('b', { scope: 'row' }), td('y')),
			],
			false,
		],
		['行を足した直後（見出しの行と td の行が混ざる）', mixedBody(), true],
		[
			'scope の無い th の行が混ざる',
			[row(th('a', { scope: 'row' })), row(th('b'))],
			true,
		],
		[
			'0 列目以外のセルは、見出しでなくても混ざりとは数えない',
			[
				row(th('a', { scope: 'row' }), td('x')),
				row(th('b', { scope: 'row' }), th('y')),
			],
			false,
		],
		[
			'縦結合の下の行の最初のセルは 0 列目ではないので、見出しでなくても混ざりとは数えない',
			[
				row(th('a', { scope: 'row', rowspan: '2' }), td('x')),
				row(td('y')),
				row(th('c', { scope: 'row' }), td('z')),
			],
			false,
		],
		[
			'縦結合の表でも、0 列目の見出しでない行があれば混ざり',
			[
				row(th('a', { scope: 'row', rowspan: '2' }), td('x')),
				row(td('y')),
				row(td('c'), td('z')),
			],
			true,
		],
	])('%s', (_label, body, expected) => {
		expect(isFirstColumnRowHeaderMixed(deepFreeze(body))).toBe(expected);
	});

	test('混ざった表を「すべての行の先頭を見出しにする」と、混ざりが解消する', () => {
		const result = setFirstColumnRowHeader(deepFreeze(mixedBody()), true);
		expect(isFirstColumnRowHeaderMixed(result)).toBe(false);
		expect(isFirstColumnRowHeader(result)).toBe(true);
	});
});
