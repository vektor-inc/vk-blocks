/**
 * テーブルブロックのサイドバー「テーブルの見出し列」パネル
 *
 * 「先頭の列を各行の見出しにする」スイッチと、その直下に「先頭の列を固定する」スイッチを置く。
 * 見出し列の ON / OFF の判定と書き換えは first-column.js が行う。
 * 固定は、横スクロールと見出し列がどちらも ON のときだけスイッチを出す（無効表示にはしない）。
 * 固定のスイッチが出ていないときは、固定するための条件を案内する。
 * 見出し列を ON にしたあとに行を足すと、新しい行の先頭は見出しにならないため、
 * 見出しになっていない行があるときは注意とボタンを出し、利用者の操作で全行をそろえる。
 * 注意はパネルが閉じていると見えないため、そのような行が生じたときはパネルを自動で開く。
 *
 * @package
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import { Notice, PanelBody, ToggleControl } from '@wordpress/components';
import { VkPanelIcon } from '@vkblocks/components/vk-icon';
import { joinSentences } from '@vkblocks/utils/join-sentences';
import {
	isFirstColumnRowHeaderMixed,
	setFirstColumnRowHeader,
} from './first-column';

// 注意をスイッチの付属物として近づけるための上マージン。
// パネルは縦に並ぶスイッチへ 16px の下マージンを付けるため、そのままではスイッチ → 注意の間隔が
// グループ間（注意 → 次の項目）と同じ幅になってしまう。
// 負のマージンで詰め、グループ内（8px）< グループ間（16px）にする（注意の箱の内側の余白は変えない）。
const NOTICE_MARGIN_TOP = '-8px';

// 補足の文章（スイッチの説明文と同じ見た目にする。上の間隔は直前のスイッチ・注意の下マージンが作る）
const GUIDE_STYLE = {
	margin: 0,
	fontSize: '12px',
	color: '#757575',
};

/**
 * 「テーブルの見出し列」パネル。
 *
 * @param {Object}   props                   props
 * @param {Array}    props.body              本体（tbody）の行の配列
 * @param {boolean}  props.isRowHeader       先頭の列が各行の見出しになっているか
 * @param {boolean}  props.scrollable        横スクロールが ON か
 * @param {boolean}  props.stickyFirstColumn 先頭の列の固定が ON か
 * @param {Function} props.setAttributes     属性の更新関数
 * @return {JSX.Element|null} パネル（表を作る前は null）
 */
export default function TableHeaderColumnControl({
	body,
	isRowHeader,
	scrollable,
	stickyFirstColumn,
	setAttributes,
}) {
	// 見出しの行と見出しでない行が混ざっているか（本体が変わったときだけ判定し直す）
	const isMixed = useMemo(() => isFirstColumnRowHeaderMixed(body), [body]);

	// 全行をそろえたあとにフォーカスを戻すため、見出し列のスイッチ（チェックボックス）を持つ
	const rowHeaderToggleRef = useRef(null);

	// パネルの開閉。混ざっていない表では、利用者が開閉するまで閉じたままにする。
	// 混ざった状態で表が選ばれたとき（初回表示）は、閉じた状態を一瞬も描かないよう最初から開く
	const [isPanelOpen, setIsPanelOpen] = useState(isMixed);

	// 行を足すなどで混ざりが生じたときに、注意が見えるようパネルを開く。
	// isMixed が変わったときだけ動くため、利用者が閉じたあとは、混ざりがそのままの間は開き直さない
	useEffect(() => {
		if (isMixed) {
			setIsPanelOpen(true);
		}
	}, [isMixed]);

	// 本体に行が無い（表を作る前）ときは、書き換える対象が無いのでパネルごと出さない
	if (!Array.isArray(body) || body.length === 0) {
		return null;
	}

	// 本体の先頭の列を書き換える。見出し列を OFF にしたら、固定も OFF に戻す
	const handleRowHeaderChange = (checked) => {
		const nextBody = setFirstColumnRowHeader(body, checked);
		const updates = {
			...(nextBody !== body && { body: nextBody }),
			...(!checked && { stickyFirstColumn: false }),
		};
		if (Object.keys(updates).length > 0) {
			setAttributes(updates);
		}
	};

	// 見出しになっていない行も、先頭のセルを見出しにしてそろえる。
	// 押したボタンは消えるため、フォーカスが失われないよう見出し列のスイッチへ戻す
	const handleApplyToAllRows = () => {
		setAttributes({ body: setFirstColumnRowHeader(body, true) });
		rowHeaderToggleRef.current?.focus();
	};

	// 固定のスイッチは、見出し列と横スクロールがどちらも ON のときだけ出す。
	// 出ていないときの案内は、見出し列が ON なら足りない横スクロールだけを、OFF ならこの設定との両方を伝える
	const showStickyToggle = isRowHeader && scrollable;
	const scrollPanelName = __('Table Horizontal Scroll', 'vk-blocks');

	return (
		<PanelBody
			title={__('Table Header Column', 'vk-blocks')}
			icon={<VkPanelIcon isActive={isRowHeader} />}
			opened={isPanelOpen}
			onToggle={setIsPanelOpen}
		>
			<ToggleControl
				ref={rowHeaderToggleRef}
				label={__('Use the first column as row headers', 'vk-blocks')}
				help={joinSentences(
					__(
						'Use this when the first column lists the name of each row.',
						'vk-blocks'
					),
					__(
						'Screen readers can then tell which row each cell belongs to.',
						'vk-blocks'
					)
				)}
				checked={isRowHeader}
				onChange={handleRowHeaderChange}
			/>
			{isMixed && (
				<div style={{ marginTop: NOTICE_MARGIN_TOP }}>
					<Notice
						className="vk-table-header-column-notice"
						status="warning"
						isDismissible={false}
						actions={[
							{
								label: __(
									'Make the first cell of every row a header',
									'vk-blocks'
								),
								onClick: handleApplyToAllRows,
							},
						]}
					>
						{__(
							'Some rows do not have a header in the first column.',
							'vk-blocks'
						)}
					</Notice>
				</div>
			)}
			{showStickyToggle ? (
				<ToggleControl
					label={__('Freeze the first column', 'vk-blocks')}
					help={joinSentences(
						__(
							'The first column stays in place while scrolling.',
							'vk-blocks'
						),
						__(
							'The frozen column uses the table background color (white if none is set).',
							'vk-blocks'
						)
					)}
					checked={!!stickyFirstColumn}
					onChange={(checked) =>
						setAttributes({ stickyFirstColumn: checked })
					}
				/>
			) : (
				<p style={GUIDE_STYLE}>
					{isRowHeader
						? sprintf(
								/* translators: %s: name of the "Table Horizontal Scroll" panel */
								__(
									'To freeze the first column, also turn on "%s".',
									'vk-blocks'
								),
								scrollPanelName
							)
						: sprintf(
								/* translators: %s: name of the "Table Horizontal Scroll" panel */
								__(
									'Turn this on together with "%s" to freeze the first column.',
									'vk-blocks'
								),
								scrollPanelName
							)}
				</p>
			)}
		</PanelBody>
	);
}
