/**
 * 名前と表示名の組の一覧から、名前が一致する組の表示名を返す。
 * PHP から名前をキーにしたオブジェクトで渡すと、「__proto__」のような名前が JS で自分のキーにならないため、組の一覧で受け取る。
 * Returns the label of the pair whose name matches, from a list of pairs of a name and a label.
 * Received as a list of pairs, because when PHP passes an object keyed by name, a name such as "__proto__" does not become an own key in JS.
 *
 * @param {Array<{name: string, label: string}>|undefined} list 名前と表示名の組の一覧 / List of pairs of a name and a label.
 * @param {string|undefined}                               name 探す名前 / Name to look for.
 * @return {string|undefined} 表示名。見つからないときは undefined / The label, or undefined when not found.
 */
export const findLabelByName = (list, name) => {
	if (!Array.isArray(list) || typeof name !== 'string' || name === '') {
		return undefined;
	}
	const found = list.find(
		(item) =>
			item !== null &&
			typeof item === 'object' &&
			item.name === name &&
			typeof item.label === 'string'
	);
	return found ? found.label : undefined;
};
