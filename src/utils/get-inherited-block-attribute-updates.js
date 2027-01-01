import { getBlockType } from '@wordpress/blocks';
import { isEqual } from 'lodash';

/**
 * 子ブロックに登録済みで、現在の値と異なる継承属性を取り出す。
 *
 * @param {Object} block      継承先のブロック。
 * @param {Object} attributes 親から渡す属性。
 * @return {Object} 更新が必要な登録済み属性。
 */
export function getInheritedBlockAttributeUpdates(block, attributes) {
	const schema = getBlockType(block.name)?.attributes ?? {};
	// 未登録属性は保存されず、開き直すたびの補完で未保存扱いになる（#3432）。
	// 同じ値のオブジェクトも、参照を置き換えるだけで変更扱いになるため除く。
	return Object.fromEntries(
		Object.entries(attributes).filter(
			([key, value]) =>
				Object.prototype.hasOwnProperty.call(schema, key) &&
				!isEqual(block.attributes[key], value)
		)
	);
}
