/**
 * External dependencies
 */
import path from 'path';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test('import option', async ({ admin, page }) => {
	// 設定画面は表示後に GET で保存済みの設定を読み込む。
	// 読み込み完了前に取り込むと画面が古い設定へ戻る既知の不具合が製品側にあり、
	// このテストの対象外のため、読み込みの完了を待ってから取り込む。
	// 応答の取りこぼしを防ぐため、画面を開く前に待ち受けを用意する。
	const loadedOptions = page.waitForResponse(
		(response) =>
			response.request().method() === 'GET' &&
			decodeURIComponent(response.url()).includes(
				'vk-blocks/v1/update_vk_blocks_options'
			)
	);
	await admin.visitAdminPage('options-general.php?page=vk_blocks_options');
	await loadedOptions;
	// 応答を受け取った直後は画面側へ未反映のことがあるため、ストアに入るまで待つ。
	await page.waitForFunction(
		'Boolean(window.wp?.data?.select("vk-blocks/block-editor")?.getOptions()?.vkBlocksOption)'
	);

	const originalEntries = await page.locator('.balloonIconList li').count();

	// Select the file to upload.
	const testReusableBlockFile = path.join(__dirname, 'import-export.json');
	await page.setInputFiles('input[type="file"]', testReusableBlockFile);

	// 画面の「Import」ボタンを押すと、確認モーダル（Import data confirmation）が開く。
	// Click the page's Import button; it opens the confirmation modal.
	await page.getByRole('button', { name: 'Import', exact: true }).click();

	// 確認モーダルの中の「Import」を押して取り込みを確定する。
	// 以前は同じセレクターで 2 回押していたが、モーダルが開いている間は画面側の
	// 「Import」ボタン（DOM 上で先に見つかる）がモーダルに覆われて押せず、
	// タイミングによってはタイムアウトしていた。モーダルの中に絞って押す。
	// Click Import inside the modal to confirm. Clicking the same page-level selector twice
	// hit the page's Import button, which the open modal covers, and timed out depending on timing.
	const confirmDialog = page.getByRole('dialog', {
		name: 'Import data confirmation',
	});
	await confirmDialog
		.getByRole('button', { name: 'Import', exact: true })
		.click();

	await expect(page.locator('.balloonIconList li')).toHaveCount(
		originalEntries + 1
	);
});
