/**
 * テーブルブロックの「先頭の列」を見出しにする処理
 *
 * 新しい属性は作らず、セルごとの tag（td / th）と scope を直接書き換える。
 * ON / OFF の表示は、本体（tbody）の先頭の列のセルの状態から決める。
 * 先頭の列は「論理上の 0 列目」で決める。0 列目に縦結合（rowspan）があると、
 * 結合の下の行では 0 列目のセルが無く、各行の最初の要素は 1 列目になるため。
 *
 * @package
 */

// 行の見出しにするセルの tag と scope
const ROW_HEADER_TAG = 'th';
const ROW_HEADER_SCOPE = 'row';

// 通常のセルの tag
const DATA_CELL_TAG = 'td';

/**
 * セルの縦結合数（rowspan）の文字列を整数にする。
 * 属性は文字列で保存されるため、数値にして扱う。数字でなければ 1 とみなす。
 *
 * @param {string|number|undefined} value 結合数
 * @return {number} 整数（数字でなければ 1）
 */
const parseSpan = (value) => {
	const span = parseInt(value, 10);
	return Number.isNaN(span) ? 1 : span;
};

/**
 * 1 つの section（thead / tbody / tfoot）で、論理上の 0 列目にあるセルの位置を返す。
 * 0 列目が上の行の縦結合で埋まっている残り行数を数値 1 つで持ち、埋まっている行は飛ばす。
 * 0 列目の位置は横結合（colspan）に左右されないため、colspan は読まない。
 *
 * @param {Array} rows 行の配列（{ cells: [] } の配列）
 * @return {Array<{rowIndex: number, cellIndex: number}>} 0 列目のセルの位置（行ごとに高々 1 つ）
 */
export const getFirstColumnCellPositions = (rows) => {
	const positions = [];
	if (!Array.isArray(rows)) {
		return positions;
	}

	// 0 列目が、上の行の縦結合でこの行以降も埋まっている行数
	let remaining = 0;

	rows.forEach((row, rowIndex) => {
		const cells = Array.isArray(row?.cells) ? row.cells : [];

		// 0 列目が縦結合で埋まっている行は、0 列目のセルを持たない
		if (remaining > 0) {
			remaining--;
			return;
		}
		if (cells.length === 0) {
			return;
		}

		// 0 列目のセルは行の最初のセル。その縦結合の分を残り行数に持つ
		positions.push({ rowIndex, cellIndex: 0 });
		let rowspan = parseSpan(cells[0]?.rowspan);
		// rowspan="0" は section の最後の行まで結合する指定
		if (rowspan === 0) {
			rowspan = rows.length - rowIndex;
		}
		if (rowspan > 1) {
			remaining = rowspan - 1;
		}
	});

	return positions;
};

/**
 * セルが「行の見出し」（th かつ scope="row"）かを判定する。
 *
 * @param {Object|undefined} cell セル
 * @return {boolean} 行の見出しなら true
 */
const isRowHeaderCell = (cell) =>
	cell?.tag === ROW_HEADER_TAG && cell?.scope === ROW_HEADER_SCOPE;

/**
 * 本体の先頭の列（0 列目）にあるセルが、行の見出しかどうかを行ごとに並べて返す。
 *
 * @param {Array} body 本体（tbody）の行の配列
 * @return {boolean[]} 0 列目のセルが行の見出しかどうか（0 列目のセルを持つ行の順）
 */
const getFirstColumnHeaderFlags = (body) =>
	getFirstColumnCellPositions(body).map(({ rowIndex, cellIndex }) =>
		isRowHeaderCell(body[rowIndex].cells[cellIndex])
	);

/**
 * 本体の先頭の列が「行の見出し」になっているかを判定する。
 * いずれかの行の 0 列目が th かつ scope="row" なら true。
 * 行を足すとコアは新しい行の先頭を td で作るため、全部の行ではなく「いずれか」で判定する。
 * 他のページから貼り付けた scope の無い th は対象外（OFF として扱う）。
 *
 * @param {Array} body 本体（tbody）の行の配列
 * @return {boolean} 行の見出しになっていれば true
 */
export const isFirstColumnRowHeader = (body) =>
	getFirstColumnHeaderFlags(body).some(Boolean);

/**
 * 先頭の列が見出しになっている行と、なっていない行が混ざっているかを判定する。
 * 見出し列を ON にしたあとに行を足すと、新しい行の先頭は通常のセル（td）のままで、固定されない。
 * そのような表を見つけて、利用者に全行をそろえてもらうために使う。
 * 見出しの行が 1 つも無い（OFF の）表と、全部の行が見出しの表は、混ざっていないので false。
 *
 * @param {Array} body 本体（tbody）の行の配列
 * @return {boolean} 見出しの行と見出しでない行が混ざっていれば true
 */
export const isFirstColumnRowHeaderMixed = (body) => {
	const flags = getFirstColumnHeaderFlags(body);
	return flags.some(Boolean) && !flags.every(Boolean);
};

/**
 * セルを th + scope="row" にした新しいセルを返す。すでにそうなら同じセルをそのまま返す。
 *
 * @param {Object} cell セル
 * @return {Object} 行の見出しにしたセル
 */
const toRowHeaderCell = (cell) =>
	isRowHeaderCell(cell)
		? cell
		: { ...cell, tag: ROW_HEADER_TAG, scope: ROW_HEADER_SCOPE };

/**
 * セルを td にし、scope を消した新しいセルを返す。すでにそうなら同じセルをそのまま返す。
 *
 * @param {Object} cell セル
 * @return {Object} 通常のセルに戻したセル
 */
const toDataCell = (cell) => {
	const { scope, ...rest } = cell || {};
	return cell?.tag === DATA_CELL_TAG && scope === undefined
		? cell
		: { ...rest, tag: DATA_CELL_TAG };
};

/**
 * 本体の先頭の列を、行の見出し（th + scope="row"）にする／通常のセル（td）に戻す。
 * ヘッダー・フッターは扱わない。書き換えるセルが無ければ、渡された配列をそのまま返す。
 *
 * @param {Array}   body    本体（tbody）の行の配列
 * @param {boolean} enabled true で行の見出しにする、false で td に戻す
 * @return {Array} 書き換えた本体の行の配列
 */
export const setFirstColumnRowHeader = (body, enabled) => {
	if (!Array.isArray(body)) {
		return body;
	}

	// 行ごとの 0 列目のセルの位置
	const firstColumnIndexes = new Map(
		getFirstColumnCellPositions(body).map(({ rowIndex, cellIndex }) => [
			rowIndex,
			cellIndex,
		])
	);

	const convert = enabled ? toRowHeaderCell : toDataCell;
	let changed = false;

	const nextBody = body.map((row, rowIndex) => {
		if (!firstColumnIndexes.has(rowIndex)) {
			return row;
		}

		const cellIndex = firstColumnIndexes.get(rowIndex);
		const cell = row.cells[cellIndex];
		const nextCell = convert(cell);
		if (nextCell === cell) {
			return row;
		}

		changed = true;
		return {
			...row,
			cells: row.cells.map((c, index) =>
				index === cellIndex ? nextCell : c
			),
		};
	});

	return changed ? nextBody : body;
};

/**
 * 先頭の列の固定が効いているかを判定する。
 * 横スクロールが ON、固定が ON、先頭の列が各行の見出しの 3 つがそろったときだけ効く。
 * 固定の対象が見出し列（th scope="row"）なので、見出し列が無い表では固定しない。
 * 保存する HTML の印と編集画面の印を同じ条件で出すために、1 か所にまとめている。
 *
 * @param {Object}  args                   判定に使う値
 * @param {boolean} args.scrollable        横スクロールが ON か
 * @param {boolean} args.stickyFirstColumn 固定が ON か
 * @param {boolean} args.isRowHeader       先頭の列が各行の見出しになっているか
 * @return {boolean} 固定が効いていれば true
 */
export const isStickyFirstColumnActive = ({
	scrollable,
	stickyFirstColumn,
	isRowHeader,
}) => !!(scrollable && stickyFirstColumn && isRowHeader);
