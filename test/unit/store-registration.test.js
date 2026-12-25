import {
	afterEach,
	beforeEach,
	describe,
	expect,
	jest,
	test,
} from '@jest/globals';
import * as data from '@wordpress/data';

describe('バンドルをまたぐストアの初期化', () => {
	let registry;
	let consoleError;

	beforeEach(() => {
		// Reproduce each bundle's module execution and the shared WordPress data registry.
		// バンドルごとのモジュール実行と、共通の WordPress レジストリを再現する。
		jest.resetModules();
		registry = data.createRegistry();
		jest.spyOn(registry, 'register');
		jest.doMock('@wordpress/data', () => ({
			...data,
			register: registry.register,
			select: registry.select,
		}));
		consoleError = jest
			.spyOn(console, 'error')
			.mockImplementation(() => {});
	});

	afterEach(() => {
		consoleError.mockRestore();
		jest.dontMock('@wordpress/data');
	});

	test('設定のストアを再度初期化しても保存済みの状態を保つ', () => {
		jest.isolateModules(() => require('../../src/utils/store'));
		const name = 'vk-blocks/block-editor';
		const options = { vkBlocksOption: { balloon_border_width: '3' } };
		registry.dispatch(name).setOptions(options);
		registry.dispatch(name).finishResolution('getOptions', []);
		const selectors = registry.select(name);

		// A later bundle execution still uses the same store.
		// 後から別のバンドルが実行されても、同じストアを使う。
		jest.isolateModules(() => require('../../src/utils/store'));
		expect(registry.select(name)).toBe(selectors);
		expect(registry.select(name).getOptions()).toEqual(options);
		expect(registry.register).toHaveBeenCalledTimes(1);
		expect(consoleError).not.toHaveBeenCalled();
	});

	test('ターム色のストアを再度初期化しても取得済みの色を保つ', () => {
		jest.isolateModules(() => require('../../src/utils/store/termColor'));
		const name = 'vk-blocks/term-color';
		const values = { 2: { color: '#123456' } };
		registry
			.dispatch(name)
			.setTermColors({ postId: 1, taxonomy: 'category', values });
		registry
			.dispatch(name)
			.finishResolution('getTermColors', [1, 'category']);
		const selectors = registry.select(name);

		jest.isolateModules(() => require('../../src/utils/store/termColor'));
		expect(registry.select(name)).toBe(selectors);
		expect(registry.select(name).getTermColors(1, 'category')).toEqual({
			values,
			isLoading: false,
		});
		expect(registry.register).toHaveBeenCalledTimes(1);
		expect(consoleError).not.toHaveBeenCalled();
	});
});
