import { useEffect } from '@wordpress/element';
import {
	isParentReusableBlock,
	hasBlockIdCollision,
	shouldUpdateBlockId,
} from './is-parent-reusable-block';

/**
 * Initialize or reassign a block ID when its editor instance mounts.
 * エディタのインスタンス生成時にブロック ID を初期化・再採番する。
 *
 * @param {Object}                       options                        Hook options. フックの設定。
 * @param {string}                       options.clientId               Editor instance ID. エディタの一時 ID。
 * @param {string|undefined}             options.blockId                Saved block ID. 保存済み ID。
 * @param {(attributes: Object) => void} options.setAttributes          Attribute updater. 属性の更新関数。
 * @param {string}                       [options.legacyClientId]       Obsolete attribute to clear. 削除する旧属性。
 * @param {Object}                       [options.additionalAttributes] Attributes to update with the ID. ID と同時に更新する属性。
 */
export function useBlockIdReassignment({
	clientId,
	blockId,
	setAttributes,
	legacyClientId,
	additionalAttributes = {},
}) {
	useEffect(() => {
		// Clear the legacy attribute before assigning the ID. 旧属性を先に削除する。
		if (legacyClientId !== undefined) {
			setAttributes({ clientId: undefined });
		}
		// Preserve saved IDs unless initialization or collision recovery is needed.
		// 初期化または衝突の解消が必要な場合に限り採番する。
		if (
			shouldUpdateBlockId({
				blockId,
				isInReusableBlock: isParentReusableBlock(clientId),
				hasCollision: hasBlockIdCollision(clientId, blockId),
			})
		) {
			setAttributes({ ...additionalAttributes, blockId: clientId });
		}
		// Run only for a new clientId: reacting to attribute changes can also reassign the duplicate's source.
		// clientId 確定時だけ実行する。属性変更にも反応すると複製元まで再採番する恐れがある。
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [clientId]);
}
