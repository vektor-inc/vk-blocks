import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const optionsPath = '/vk-blocks/v1/update_vk_blocks_options';
const storeNames = ['vk-blocks/block-editor', 'vk-blocks/term-color'];

// @title 設定画面とエディターのストア初期化
test.describe('Admin store registration', () => {
	for (const loadSeparate of [false, true]) {
		// @title 分割読み込みの切り替え後も設定の保存とブロック編集ができる
		test(`stores register once with separate loading ${loadSeparate}`, async ({
			admin,
			editor,
			page,
			requestUtils,
		}) => {
			const originalOptions = await requestUtils.rest({
				path: optionsPath,
			});
			const duplicateErrors: string[] = [];
			const recordDuplicateError = (message: string) => {
				if (
					storeNames.some((name) =>
						message.includes(
							`Store "${name}" is already registered.`
						)
					)
				) {
					duplicateErrors.push(message);
				}
			};
			page.on('console', (message) =>
				recordDuplicateError(message.text())
			);
			page.on('pageerror', (error) =>
				recordDuplicateError(error.message)
			);

			try {
				// @step 分割読み込みを切り替え、VK Blocks 設定を開く
				await requestUtils.rest({
					path: optionsPath,
					method: 'POST',
					data: {
						vkBlocksOption: {
							...originalOptions.vkBlocksOption,
							load_separate_option: loadSeparate,
						},
					},
				});
				await admin.visitAdminPage(
					'options-general.php',
					'page=vk_blocks_options'
				);
				// @check UI 操作が失敗しても、両方のストアの重複を個別に記録する
				for (const name of storeNames) {
					expect
						.soft(
							duplicateErrors.filter((error) =>
								error.includes(name)
							),
							name
						)
						.toEqual([]);
				}
				await page.waitForFunction(
					'Boolean(window.wp?.data?.select("vk-blocks/block-editor")?.getOptions()?.vkBlocksOption)'
				);

				// @check 両方のストアが使え、ブロック管理の一覧が表示される
				await expect(
					page.locator('#block-manager-setting')
				).toBeVisible();
				expect(
					await page.evaluate(() => {
						return (
							Boolean(
								window.wp.blocks.getBlockType(
									'vk-blocks/balloon'
								)
							) &&
							typeof window.wp.data.select('vk-blocks/term-color')
								.getTermColors === 'function'
						);
					})
				).toBe(true);
				const separateOption = page.locator(
					'input[name="vk_blocks_options[load_separate_option]"]'
				);
				await expect(separateOption).toBeChecked({
					checked: loadSeparate,
				});

				// @step 吹き出しの枠線幅を変更して保存し、ページを再読込する
				const widthSelect = page.locator(
					'#balloon-border-width-selector'
				);
				const chosenWidth =
					(await widthSelect.inputValue()) === '2' ? '3' : '2';
				await widthSelect.selectOption(chosenWidth);
				const savedResponse = page.waitForResponse(
					(response) =>
						response.request().method() === 'POST' &&
						response.url().includes('update_vk_blocks_options')
				);
				await page
					.getByRole('button', { name: 'Save setting' })
					.click();
				expect((await savedResponse).ok()).toBe(true);
				// @check 保存された値をサーバーから取得して確かめる
				const savedOptions = await requestUtils.rest({
					path: optionsPath,
				});
				expect(
					String(savedOptions.vkBlocksOption.balloon_border_width)
				).toBe(chosenWidth);
				await page.reload();
				await expect(widthSelect).toHaveValue(chosenWidth);
				await expect(separateOption).toBeChecked({
					checked: loadSeparate,
				});

				// @check 初回表示と再読込のいずれも、対象の二重登録エラーが出ない
				for (const name of storeNames) {
					expect
						.soft(
							duplicateErrors.filter((error) =>
								error.includes(name)
							),
							name
						)
						.toEqual([]);
				}

				// @step 投稿エディターで VK ボタンを挿入して文字を入力する
				duplicateErrors.length = 0;
				await admin.createNewPost();
				await editor.insertBlock({ name: 'vk-blocks/button' });
				const buttonText = editor.canvas.locator('.vk_button_link_txt');
				await buttonText.fill('Store registration regression');
				// @check 編集内容が保存用の HTML に入り、二重登録エラーが出ない
				expect(await editor.getEditedPostContent()).toContain(
					'Store registration regression'
				);
				expect(duplicateErrors).toEqual([]);
			} finally {
				// Do not carry settings over to other tests.
				// 他のテストへ設定を持ち越さない。
				await requestUtils.rest({
					path: optionsPath,
					method: 'POST',
					data: { vkBlocksOption: originalOptions.vkBlocksOption },
				});
			}
		});
	}
});
