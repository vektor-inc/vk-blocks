/* global jest, describe, beforeEach, afterEach, test, expect */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { select } from '@wordpress/data';
import { useBlockIdReassignment } from '../../src/utils/use-block-id-reassignment';

jest.mock('@wordpress/data', () => ({ select: jest.fn() }));

function Probe(props) {
	useBlockIdReassignment(props);
	return null;
}

describe('blockId の初期化と再採番（#3422）', () => {
	let root;
	let container;
	let oldActEnvironment;
	let setAttributes;
	let store;
	let ids;
	let parents;

	const render = async (props = {}) => {
		await act(async () => {
			root.render(
				<Probe
					clientId="source"
					blockId="saved"
					setAttributes={setAttributes}
					{...props}
				/>
			);
		});
	};

	beforeEach(() => {
		oldActEnvironment = global.IS_REACT_ACT_ENVIRONMENT;
		global.IS_REACT_ACT_ENVIRONMENT = true;
		container = document.createElement('div');
		root = createRoot(container);
		setAttributes = jest.fn();
		ids = { source: 'saved' };
		parents = [];
		// 判定関数は実物を使い、エディタの属性と祖先だけを差し替える。
		store = {
			getBlockParentsByBlockName: jest.fn((id, names) =>
				parents.filter((parent) => names.includes(parent))
			),
			getClientIdsWithDescendants: jest.fn(() => Object.keys(ids)),
			getBlockAttributes: jest.fn((id) => ({ blockId: ids[id] })),
		};
		select.mockReturnValue(store);
	});

	afterEach(async () => {
		await act(async () => root.unmount());
		container.remove();
		global.IS_REACT_ACT_ENVIRONMENT = oldActEnvironment;
		jest.clearAllMocks();
	});

	test('一意な保存済み ID では属性を更新しない', async () => {
		await render();
		expect(setAttributes).not.toHaveBeenCalled();
	});

	test('複製先のマウントだけ採番し、複製元は再描画しても維持する', async () => {
		await render();
		ids.copy = 'saved';
		await render({ additionalAttributes: { changed: true } });
		expect(store.getClientIdsWithDescendants).toHaveBeenCalledTimes(1);
		expect(setAttributes).not.toHaveBeenCalled();
		await render({ clientId: 'copy' });
		expect(setAttributes).toHaveBeenCalledTimes(1);
		expect(setAttributes).toHaveBeenCalledWith({ blockId: 'copy' });
	});

	test.each(['core/block', 'core/template-part'])(
		'%s の中では衝突しても保存済み ID を維持する',
		async (parent) => {
			parents = [parent];
			ids.other = 'saved';
			await render();
			expect(setAttributes).not.toHaveBeenCalled();
		}
	);

	test.each([[[]], [['core/block']], [['core/template-part']]])(
		'祖先 %j で ID が未設定なら初期化する',
		async (ancestors) => {
			parents = ancestors;
			await render({ blockId: undefined });
			expect(setAttributes).toHaveBeenCalledWith({ blockId: 'source' });
		}
	);

	test('渡された旧 clientId を先に削除してから採番する', async () => {
		await render({ blockId: undefined, legacyClientId: 'legacy' });
		expect(setAttributes.mock.calls).toEqual([
			[{ clientId: undefined }],
			[{ blockId: 'source' }],
		]);
	});

	test('旧 clientId を渡さなければ削除しない', async () => {
		await render({ blockId: undefined });
		expect(setAttributes.mock.calls).toEqual([[{ blockId: 'source' }]]);
	});

	test('採番しない場合でも旧 clientId は削除する', async () => {
		await render({ legacyClientId: 'legacy' });
		expect(setAttributes.mock.calls).toEqual([[{ clientId: undefined }]]);
	});

	test('追加属性は採番と一度に更新し、blockId はフック側を優先する', async () => {
		await render({
			blockId: undefined,
			additionalAttributes: {
				showActualSlideCount: true,
				blockId: 'ignored',
			},
		});
		expect(setAttributes.mock.calls).toEqual([
			[{ blockId: 'source', showActualSlideCount: true }],
		]);
	});

	test('採番不要なら追加属性も更新しない', async () => {
		await render({ additionalAttributes: { showActualSlideCount: true } });
		expect(setAttributes).not.toHaveBeenCalled();
	});

	test('blockId・追加属性・更新関数の変更では再実行せず、clientId 変更時に最新値を使う', async () => {
		await render();
		const nextSetAttributes = jest.fn();
		const props = {
			blockId: undefined,
			legacyClientId: 'legacy',
			additionalAttributes: { showActualSlideCount: true },
			setAttributes: nextSetAttributes,
		};
		await render(props);
		expect(store.getClientIdsWithDescendants).toHaveBeenCalledTimes(1);
		expect(nextSetAttributes).not.toHaveBeenCalled();
		await render({ ...props, clientId: 'next' });
		expect(nextSetAttributes.mock.calls).toEqual([
			[{ clientId: undefined }],
			[{ blockId: 'next', showActualSlideCount: true }],
		]);
	});
});
