/* global jest, describe, beforeEach, test, expect */
import CardEdit from '../../src/blocks/_pro/card/edit';
import GridcolcardEdit from '../../src/blocks/_pro/gridcolcard/edit';
import GridcolcardItemEdit from '../../src/blocks/_pro/gridcolcard-item/edit';
import cardMetadata from '../../src/blocks/_pro/card/block.json';
import cardItemMetadata from '../../src/blocks/_pro/card-item/block.json';
import gridMetadata from '../../src/blocks/_pro/gridcolcard/block.json';
import gridItemMetadata from '../../src/blocks/_pro/gridcolcard-item/block.json';
import headerMetadata from '../../src/blocks/_pro/gridcolcard-item-header/block.json';
import bodyMetadata from '../../src/blocks/_pro/gridcolcard-item-body/block.json';
import footerMetadata from '../../src/blocks/_pro/gridcolcard-item-footer/block.json';
import { getInheritedBlockAttributeUpdates } from '../../src/utils/get-inherited-block-attribute-updates';
import gridItemDeprecated from '../../src/blocks/_pro/gridcolcard-item/deprecated';

const mockEffects = [];
const mockBlocks = {};
const mockUpdateBlockAttributes = jest.fn();
const mockTypes = {};
const mockStore = {
	getBlock: (id) => mockBlocks[id],
	getBlocksByClientId: (id) => [mockBlocks[id]],
	getBlockParents: () => [],
	getBlockParentsByBlockName: () => [],
};

jest.mock('@wordpress/element', () => ({
	...jest.requireActual('@wordpress/element'),
	useEffect: (effect) => mockEffects.push(effect),
}));
jest.mock('@wordpress/data', () => ({
	select: () => mockStore,
	useSelect: (callback) => callback(() => mockStore),
	dispatch: () => ({ updateBlockAttributes: mockUpdateBlockAttributes }),
	useDispatch: () => ({ updateBlockAttributes: mockUpdateBlockAttributes }),
}));
jest.mock('@wordpress/blocks', () => ({
	getBlockType: (name) => mockTypes[name],
}));
jest.mock('@wordpress/block-editor', () => ({
	useBlockProps: () => ({}),
	InnerBlocks: () => null,
	InspectorControls: () => null,
	BlockControls: () => null,
}));
jest.mock('@wordpress/components', () => ({
	PanelBody: () => null,
	BaseControl: () => null,
	TextControl: () => null,
	CheckboxControl: () => null,
	ToggleControl: () => null,
	ToolbarGroup: () => null,
	__experimentalUnitControl: () => null,
}));
jest.mock('@vkblocks/components/column-layout-control', () => ({
	ColumnLayoutControl: () => null,
}));
jest.mock('@vkblocks/components/card-align-control', () => ({
	CardAlignControls: () => null,
}));
jest.mock('@vkblocks/components/advanced-viewport-control', () => () => null);
jest.mock('@vkblocks/components/advanced-unit-control', () => () => null);
jest.mock('@vkblocks/components/link-toolbar', () => () => null);
jest.mock('../../src/blocks/_pro/gridcolcard/edit-common', () => () => null);
jest.mock('@vkblocks/utils/use-block-id-reassignment', () => ({
	useBlockIdReassignment: () => {},
}));

function createSavedBlock(metadata, clientId, innerBlocks = []) {
	// 実際のブロック定義から保存済みブロックの既定値を組み立てる。
	const attributes = Object.fromEntries(
		Object.entries(metadata.attributes)
			.filter(([, schema]) => schema.default !== undefined)
			.map(([key, schema]) => [key, schema.default])
	);
	const block = { name: metadata.name, clientId, attributes, innerBlocks };
	mockBlocks[clientId] = block;
	return block;
}

function runPropagation(Edit, block) {
	// 表示用の UI を切り離し、各 edit.js の属性継承処理を実行する。
	Edit({
		name: block.name,
		clientId: block.clientId,
		attributes: block.attributes,
		setAttributes: jest.fn(),
	});
	mockEffects.forEach((effect) => effect());
}

describe('カード系の親子間の属性継承（#3432）', () => {
	beforeEach(() => {
		mockEffects.length = 0;
		mockUpdateBlockAttributes.mockClear();
		Object.keys(mockBlocks).forEach((id) => delete mockBlocks[id]);
		[
			cardMetadata,
			cardItemMetadata,
			gridMetadata,
			gridItemMetadata,
			headerMetadata,
			bodyMetadata,
			footerMetadata,
		].forEach((metadata) => {
			mockTypes[metadata.name] = metadata;
		});
	});

	test('カードは子に未登録の blockId や親専用の属性を渡さない', () => {
		const child = createSavedBlock(cardItemMetadata, 'item');
		const parent = createSavedBlock(cardMetadata, 'card', [child]);
		parent.attributes.blockId = 'saved-card';
		parent.attributes.className = 'parent-only';
		parent.attributes.display_title = false;
		runPropagation(CardEdit, parent);
		const [, updated] = mockUpdateBlockAttributes.mock.calls[0];
		expect(updated.display_title).toBe(false);
		expect(updated).not.toHaveProperty('blockId');
		expect(updated).not.toHaveProperty('name');
		expect(updated).not.toHaveProperty('className');
	});

	test('グリッドカラムカードは子に未登録の editMode を渡さない', () => {
		const child = createSavedBlock(gridItemMetadata, 'item');
		const parent = createSavedBlock(gridMetadata, 'grid', [child]);
		parent.attributes.old_1_31_0 = true;
		parent.attributes.borderColor = '#123456';
		runPropagation(GridcolcardEdit, parent);
		const [, updated] = mockUpdateBlockAttributes.mock.calls[0];
		expect(updated.borderColor).toBe('#123456');
		expect(updated).not.toHaveProperty('editMode');
	});

	test('保存済みの余白と同じ値ならオブジェクトの参照を置き換えない', () => {
		const child = createSavedBlock(gridItemMetadata, 'item');
		const parent = createSavedBlock(gridMetadata, 'grid', [child]);
		parent.attributes.old_1_31_0 = true;
		child.attributes.containerSpace = {
			...parent.attributes.containerSpace,
		};
		runPropagation(GridcolcardEdit, parent);
		const [, updated] = mockUpdateBlockAttributes.mock.calls[0];
		expect(updated).not.toHaveProperty('containerSpace');
		const changedSpace = {
			...parent.attributes.containerSpace,
			top: '20px',
		};
		expect(
			getInheritedBlockAttributeUpdates(child, {
				containerSpace: changedSpace,
			})
		).toEqual({ containerSpace: changedSpace });
	});

	test('グリッドカラムカードアイテムは各部位に登録済みの属性だけを渡す', () => {
		const children = [headerMetadata, bodyMetadata, footerMetadata].map(
			(metadata, index) => createSavedBlock(metadata, `part-${index}`)
		);
		const item = createSavedBlock(gridItemMetadata, 'item', children);
		item.attributes.headerImageFit = false;
		item.attributes.headerDisplay = 'delete';
		runPropagation(GridcolcardItemEdit, item);
		for (const [id, updated] of mockUpdateBlockAttributes.mock.calls) {
			const schema = mockTypes[mockBlocks[id].name].attributes;
			expect(Object.keys(updated).filter((key) => !schema[key])).toEqual(
				[]
			);
		}
		expect(mockUpdateBlockAttributes.mock.calls[0][1]).toMatchObject({
			headerImageFit: false,
			headerDisplay: 'delete',
		});
	});

	test('拡張で登録した属性は継承し、未設定への変更も渡す', () => {
		mockTypes['extended-child'] = {
			attributes: { extensionColor: { type: 'string' } },
		};
		expect(
			getInheritedBlockAttributeUpdates(
				{
					name: 'extended-child',
					attributes: { extensionColor: 'old' },
				},
				{
					extensionColor: '#123456',
					blockId: 'parent-id',
				}
			)
		).toEqual({ extensionColor: '#123456' });
		expect(
			getInheritedBlockAttributeUpdates(
				{
					name: 'extended-child',
					attributes: { extensionColor: 'old' },
				},
				{
					extensionColor: undefined,
				}
			)
		).toEqual({ extensionColor: undefined });
	});

	test.each(gridItemDeprecated)(
		'旧形式 %# は読み込み時に既定値を補い、描画後の補完を発生させない',
		(entry) => {
			const child = createSavedBlock(
				{ ...gridItemMetadata, attributes: entry.attributes },
				'item'
			);
			child.attributes = entry.migrate
				? entry.migrate(child.attributes)
				: child.attributes;
			const parent = createSavedBlock(gridMetadata, 'grid', [child]);
			parent.attributes.headerDisplay = child.attributes.headerDisplay;
			parent.attributes.footerDisplay = child.attributes.footerDisplay;
			runPropagation(GridcolcardEdit, parent);
			expect(mockUpdateBlockAttributes.mock.calls[0][1]).toEqual({});
			expect(child.attributes.borderStyle).toBe('solid');
			expect(child.attributes.borderWidth).toBe('1px');
		}
	);

	test.each(gridItemDeprecated)(
		'旧形式 %# の移行で保存済みの設定を上書きしない',
		(entry) => {
			expect(
				entry.migrate({
					borderWidth: '3px',
					borderStyle: 'dashed',
					headerDisplay: 'delete',
					editLock: true,
				})
			).toMatchObject({
				borderWidth: '3px',
				borderStyle: 'dashed',
				headerDisplay: 'delete',
				editLock: true,
			});
		}
	);
});
