/* eslint-env jest */
/**
 * 子ブロックの初期配置（template）の渡し先を、WordPress のバージョンで出し分けるヘルパーのテスト。
 * Tests for the helpers that switch where the initial inner blocks (template) are passed depending on the WordPress version.
 */
import {
	isBlockTypeTemplateSupported,
	getInnerBlocksTemplate,
	getBlockTypeTemplateSettings,
} from '@vkblocks/utils/inner-blocks-template';

const TEMPLATE = [['core/paragraph']];

// PHP の wp_localize_script() は真偽値を文字列（true は '1'、false は ''）にして渡す
// wp_localize_script() in PHP passes booleans as strings (true as '1', false as '').
const cases = [
	{
		name: '7.2 以降（PHP から "1" が渡される）',
		params: { is_block_type_template_supported: '1' },
		supported: true,
	},
	{
		name: '7.1 以前（PHP から "" が渡される）',
		params: { is_block_type_template_supported: '' },
		supported: false,
	},
	{
		name: '判定の値が無い（古い PHP 側と組み合わさった場合など）',
		params: {},
		supported: false,
	},
	{
		name: 'vk_blocks_params 自体が無い',
		params: undefined,
		supported: false,
	},
];

describe('inner-blocks-template', () => {
	afterEach(() => {
		delete window.vk_blocks_params;
	});

	cases.forEach(({ name, params, supported }) => {
		describe(name, () => {
			beforeEach(() => {
				if (params === undefined) {
					delete window.vk_blocks_params;
				} else {
					window.vk_blocks_params = params;
				}
			});

			it('isBlockTypeTemplateSupported() が判定結果を真偽値で返す', () => {
				expect(isBlockTypeTemplateSupported()).toBe(supported);
			});

			it('getInnerBlocksTemplate() は 7.1 以前だけ template を返す', () => {
				expect(getInnerBlocksTemplate(TEMPLATE)).toBe(
					supported ? undefined : TEMPLATE
				);
			});

			it('getBlockTypeTemplateSettings() は 7.2 以降だけ template を含める', () => {
				expect(getBlockTypeTemplateSettings(TEMPLATE)).toEqual(
					supported ? { template: TEMPLATE } : {}
				);
			});
		});
	});
});
