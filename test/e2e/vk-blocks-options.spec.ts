/**
 * VK Blocks オプション設定ページ（options-general.php?page=vk_blocks_options）の e2e テスト。
 *
 * 旧 jest-puppeteer テスト（test/e2e-tests/specs/vk_blocks_options.test.js）からの移行版。
 *
 * 注意:
 * - 「Test Balloon Setting」はメディアアップロード（吹き出しアイコン画像）に依存する。
 *   テスト画像 test/e2e-tests/assets/10x10_e2e_test_image_z9T8jK.png を WordPress の
 *   メディアフレーム経由でアップロードするため、メディアライブラリの権限・動作に依存する。
 * - 各テストはライセンスキーやオプション値を変更するため、beforeEach でオプションページに
 *   遷移して独立性を保つ。ただし保存系テストは DB に値を永続化する点に留意（下記レポート参照）。
 */

/**
 * External dependencies
 */
import path from 'path';
import fs from 'fs';
import os from 'os';
import { v4 as uuid } from 'uuid';
import type { Locator, Page } from '@playwright/test';

/**
 * WordPress dependencies
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

/**
 * Internal dependencies
 */
import { escapeRegExp } from '../utils';

test.describe('Options', () => {
	// 一部のテストで作成する一時ファイルのパス（afterEach で確実に削除するため保持する）
	let tmpFileName: string | undefined;

	// 各テストの前に VK Blocks オプション設定ページへ遷移する
	test.beforeEach(async ({ admin, page }) => {
		tmpFileName = undefined;
		await admin.visitAdminPage(
			'options-general.php',
			'page=vk_blocks_options'
		);
		// 保存済み設定がストアに入ってから、各入力欄を操作する。
		await page.waitForFunction(
			'Boolean(window.wp?.data?.select("vk-blocks/block-editor")?.getOptions()?.vkBlocksOption)'
		);
	});

	async function saveAndReload(page: Page, saveButton: Locator) {
		// 保存ボタンのクリックより先に POST の応答待ちを登録する。
		const savedResponse = page.waitForResponse(
			(response) =>
				response.request().method() === 'POST' &&
				response.url().includes('update_vk_blocks_options')
		);
		await saveButton.click();
		await savedResponse;
		await page.reload();
		await page.waitForFunction(
			'Boolean(window.wp?.data?.select("vk-blocks/block-editor")?.getOptions()?.vkBlocksOption)'
		);
	}

	test.afterEach(() => {
		// setInputFiles 用に作成した一時ファイルを削除する
		if (tmpFileName) {
			fs.rmSync(tmpFileName, { force: true });
			tmpFileName = undefined;
		}
	});

	test('Test License Key Space', async ({ page }) => {
		// 前後（全角スペース含む）にスペースを付けた文字列を入力する
		// fill() は既存の値をクリアしてから入力するため、全選択操作は不要
		const licenseKey = page.locator('#vk-blocks-pro-license-key');
		await licenseKey.fill(' test-license-key　');

		// フォーカスを外す（blur）ことで前後のスペースがトリムされる
		await licenseKey.blur();

		// トリムされて 'test-license-key' になっているか確認する
		await expect(licenseKey).toHaveValue('test-license-key');
	});

	test('Test License key', async ({ page }) => {
		// ライセンスキーを入力する
		// React の制御コンポーネント（TextControl）では fill() だと onChange が
		// 発火せず保存ボタンが有効化されないため、pressSequentially でキー入力する
		// 前回実行時の値が DB に残っている可能性があるので一度クリアしてから入力する
		const licenseKey = page.locator('#vk-blocks-pro-license-key');
		await licenseKey.click();
		await licenseKey.fill('');
		await licenseKey.pressSequentially('test-license-key');

		// 保存ボタンが有効化されるのを待ってから押す
		// ライセンスキー保存時は SaveButton 側で reloadFlag により location.reload() が
		// 走るため、テスト側からの reload() は行わず、自動リロード完了を待つ
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		// 保存時にライセンス処理が同一 URL（オプションページ）へ location.reload() するため、
		// 非推奨の waitForNavigation ではなく waitForURL でそのリロード完了を待つ。
		// リロード先は VK Blocks オプションページ（options-general.php?page=vk_blocks_options）に
		// 限定する。`/options-general\.php/` だけだと他の設定ページにもマッチしてしまうため、
		// page クエリまで含めて照合しリロード先を厳密に検証する。
		await Promise.all([
			page.waitForURL(/options-general\.php\?page=vk_blocks_options/, {
				waitUntil: 'load',
			}),
			saveButton.click(),
		]);

		// 保存した値が永続化されているか確認する
		await expect(page.locator('#vk-blocks-pro-license-key')).toHaveValue(
			'test-license-key'
		);
	});

	test('Test Balloon Width Setting', async ({ page }) => {
		// 吹き出しの枠線幅を 2px に変更する
		await page.selectOption(
			'select[name="vk_blocks_options[balloon_border_width]"]',
			'2'
		);

		// 保存ボタンが有効化されるのを待ってから押す（selectOption 後の有効化待ちで flaky を防ぐ）
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		await saveAndReload(page, saveButton);

		// 保存した値（2）が反映されているか確認する
		await expect(
			page.locator('#balloon-border-width-selector')
		).toHaveValue('2');
	});

	test('Test Balloon Width Setting Before Options Load', async ({ page }) => {
		// 初回の設定取得だけを操作後まで保留し、通信中に枠線の太さを変更する。
		const optionRequest = (url: URL) =>
			url.pathname.includes('/vk-blocks/v1/update_vk_blocks_options') ||
			url.searchParams.get('rest_route') ===
				'/vk-blocks/v1/update_vk_blocks_options';
		let releaseOptions: () => void = () => {};
		const optionsReleased = new Promise<void>((resolve) => {
			releaseOptions = resolve;
		});
		await page.route(
			(url) => optionRequest(url),
			async (route) => {
				if (route.request().method() !== 'GET') {
					await route.continue();
					return;
				}
				const response = await route.fetch();
				await optionsReleased;
				await route.fulfill({ response });
			}
		);

		const widthSelect = page.locator('#balloon-border-width-selector');
		const originalWidth = await widthSelect.inputValue();
		const chosenWidth = originalWidth === '2' ? '3' : '2';
		const loadedOptions = page.waitForResponse(
			(response) =>
				optionRequest(new URL(response.url())) &&
				response.request().method() === 'GET'
		);
		try {
			await page.reload();
			await widthSelect.selectOption(chosenWidth);
			await expect(widthSelect).toHaveValue(chosenWidth);
		} finally {
			releaseOptions();
		}

		// 遅れて届く保存済み設定の後でも、利用者が選んだ値を送信する。
		await loadedOptions;
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		const savedResponse = page.waitForResponse(
			(response) =>
				optionRequest(new URL(response.url())) &&
				response.request().method() === 'POST'
		);
		await saveButton.click();
		const sentOptions = (await savedResponse).request().postDataJSON();
		expect(String(sentOptions.vkBlocksOption.balloon_border_width)).toBe(
			chosenWidth
		);
	});

	test('Test Text Inputs During Delayed Options Load', async ({ page }) => {
		// 取得を止めた状態で吹き出し名と共通マージンを入力し、文字の重複を調べる。
		let releaseOptions: () => void = () => {};
		const optionsReleased = new Promise<void>((resolve) => {
			releaseOptions = resolve;
		});
		await page.route('**/*update_vk_blocks_options*', async (route) => {
			if (route.request().method() !== 'GET') {
				await route.continue();
				return;
			}
			const response = await route.fetch();
			await optionsReleased;
			await route.fulfill({ response });
		});
		const loadedOptions = page.waitForResponse(
			(response) =>
				response.request().method() === 'GET' &&
				response.url().includes('update_vk_blocks_options')
		);
		const marginInput = page.locator(
			'input[name="vk_blocks_options[margin_size][sm][pc]"]'
		);
		const originalMargin = await marginInput.inputValue();
		const chosenMargin = originalMargin === '1' ? '2' : '1';
		try {
			await page.reload();
			await page
				.getByRole('button', { name: 'Added balloon image setting' })
				.click();
			const iconTitle = page.locator('#icon_title_0');
			await iconTitle.fill('');
			await iconTitle.pressSequentially('test-name');
			await marginInput.fill('');
			await marginInput.pressSequentially(chosenMargin);
			await expect(iconTitle).toHaveValue('test-name');
			await expect(marginInput).toHaveValue(chosenMargin);
		} finally {
			releaseOptions();
		}
		await loadedOptions;
		await page.waitForTimeout(200);
		const iconTitle = page.locator('#icon_title_0');
		const observedTitle = (await iconTitle.count())
			? await iconTitle.inputValue()
			: '<missing>';
		const observedMargin = await marginInput.inputValue();
		expect.soft(observedTitle).toBe('test-name');
		expect.soft(observedMargin).toBe(chosenMargin);
	});

	test('Test Balloon Setting', async ({ page }) => {
		// このテストは 2 番目（index=1）の吹き出しアイコン項目を対象にするため、
		// 少なくとも 2 項目が存在する状態を保証する。
		// 保存済みオプションの balloon_meta_lists が空の場合は項目が存在しないため、
		// 「Added balloon image setting」ボタンで必要数まで項目を追加する。
		const balloonItems = page.locator('ul.balloonIconList > li');
		const addButton = page.getByRole('button', {
			name: 'Added balloon image setting',
		});
		// クリックしても項目が増えない場合に無限ループしないよう、最大試行回数で打ち切る。
		const MAX_ADD_ATTEMPTS = 5;
		let addAttempts = 0;
		while ((await balloonItems.count()) < 2) {
			if (addAttempts >= MAX_ADD_ATTEMPTS) {
				throw new Error(
					`balloonIconList の項目を 2 件に増やせませんでした（${MAX_ADD_ATTEMPTS} 回試行）。"Added balloon image setting" ボタン（addButton）の動作を確認してください。`
				);
			}
			const prevCount = await balloonItems.count();
			await addButton.click();
			// クリック後の DOM 反映（li の追加）を確定的に待ってから再評価する。
			// 即座に count() すると更新前を読みうるため flaky になる。
			await expect(balloonItems).toHaveCount(prevCount + 1, {
				timeout: 5000,
			});
			addAttempts++;
		}

		// 吹き出しアイコンリストの 2 番目（index=1）の項目を対象にする
		const balloonItem = balloonItems.nth(1);

		// 前回実行時に画像が DB に保存されていると「Select」ボタン（.button-select）が
		// 画像クリア用の「Delete」ボタン（.button-delete）に置き換わっているため、
		// まず画像クリアボタンを押して未設定状態にリセットする
		// （項目自体を削除する .delete-item-button とは別物なのでクラスで明示的に指定する）
		const clearImageButton = balloonItem.locator('.button-delete');
		if (await clearImageButton.isVisible()) {
			await clearImageButton.click();
		}

		// 「Select」ボタンを押してメディアフレームを開く
		const selectButton = balloonItem.locator('.button-select');
		await expect(selectButton).toBeVisible();
		await selectButton.click();
		await page.locator('.media-frame').waitFor();

		// テスト画像を一意なファイル名でテンポラリにコピーしてアップロードする
		// （アップロード後の URL に含まれるファイル名で検証するため一意にする）
		const testImagePath = path.join(
			__dirname,
			'../e2e-tests/assets/10x10_e2e_test_image_z9T8jK.png'
		);
		const filename = uuid();
		tmpFileName = path.join(os.tmpdir(), filename + '.png');
		fs.copyFileSync(testImagePath, tmpFileName);

		// アップロード通信の完了待ちを、ファイルをセットするより先に登録する
		// （セット後に登録すると、応答が先に返った場合に取りこぼす）。
		// メディアフレームの「Select」ボタンは、アップロード中の画像が選択に含まれている間
		// disabled のままで、アップロードが終わるまで押せない。完了までの時間は環境の負荷で
		// 変わるため、固定の待ち時間ではなく、アップロード応答と「Select」ボタンの
		// 有効化という状態を待つ。
		// 待ち時間の上限は既定（10 秒）では負荷の高い環境で足りないため、明示的に長くする。
		// Register the wait for the upload response before setting the file
		// (registering after could miss a response that returns first).
		// The media frame's "Select" button stays disabled while an uploading image is part of
		// the selection, so it cannot be clicked until the upload finishes. The time to finish
		// varies with environment load, so wait for states (the upload response and the
		// "Select" button becoming enabled) instead of a fixed delay.
		// The default timeout (10 s) is too short on a loaded environment, so raise it explicitly.
		const uploadResponse = page.waitForResponse(
			(response) =>
				response.request().method() === 'POST' &&
				response.url().includes('async-upload.php'),
			{ timeout: 60_000 }
		);

		// メディアフレーム内の file input にファイルをセットする
		await page
			.locator('.media-frame input[type="file"]')
			.setInputFiles(tmpFileName);

		// アップロードが成功したことを確認する
		// async-upload.php は失敗時も HTTP 200 で {"success":false,...} を返すため、
		// ステータスに加えて本文の success も確認する。
		// Confirm the upload succeeded.
		// async-upload.php returns HTTP 200 with {"success":false,...} on failure as well,
		// so check `success` in the body in addition to the status.
		const uploaded = await uploadResponse;
		expect(uploaded.ok()).toBe(true);
		expect((await uploaded.json()).success).toBe(true);

		// メディアフレームのツールバーの選択ボタンが有効になってから押す
		// Click the media frame toolbar's select button only after it becomes enabled
		const mediaSelectButton = page.locator(
			'.media-frame-toolbar button.media-button'
		);
		await expect(mediaSelectButton).toBeEnabled();
		await mediaSelectButton.click();

		// 画像が選択され保存ボタンが有効化されるのを待ってから押す
		const saveButton1 = page.getByRole('button', {
			name: 'Save setting',
		});
		await expect(saveButton1).toBeEnabled();
		await saveAndReload(page, saveButton1);

		// ホームの URL を取得する（/wp-admin より前の部分）。
		// '/wp-admin' が見つからない場合は空文字になってしまうため、その場合は origin にフォールバックする。
		const url = page.url();
		const adminIndex = url.indexOf('/wp-admin');
		const homeUrl =
			adminIndex !== -1
				? url.substring(0, adminIndex)
				: new URL(url).origin;

		// アップロードした画像の URL が src に設定されているか確認する。
		// 年/月ディレクトリは WordPress サーバー側のタイムゾーンで決まり、テスト実行側と
		// 一致しない場合があるため、日時から組み立てず \d{4}/\d{2} で照合する。
		await expect(
			page.locator('#balloonIconList_iconFrame_src_1')
		).toHaveAttribute(
			'src',
			new RegExp(
				`${escapeRegExp(
					homeUrl
				)}/wp-content/uploads/\\d{4}/\\d{2}/${escapeRegExp(
					filename
				)}\\.png$`
			)
		);

		// アイコンのタイトルを入力する（React の制御コンポーネントなのでキー入力する）
		// 前回実行時の値が残っている可能性があるので一度クリアしてから入力する
		const iconTitle = page.locator('#icon_title_1');
		await iconTitle.click();
		await iconTitle.fill('');
		await iconTitle.pressSequentially('test-name');

		// 保存ボタンが有効化されるのを待ってから押す
		const saveButton2 = page.getByRole('button', {
			name: 'Save setting',
		});
		await expect(saveButton2).toBeEnabled();
		await saveAndReload(page, saveButton2);

		// 保存したアイコンタイトルが反映されているか確認する
		await expect(page.locator('#icon_title_1')).toHaveValue('test-name');
	});

	test('Test Common Margin Setting', async ({ page }) => {
		// 共通マージン（sm の pc 値）を 1 に変更する
		// React の制御コンポーネントなので fill() ではなくキー入力で onChange を発火させる
		const marginInput = page.locator(
			'input[name="vk_blocks_options[margin_size][sm][pc]"]'
		);
		await marginInput.click();
		await marginInput.fill('');
		await marginInput.pressSequentially('1');

		// 保存ボタンが有効化されるのを待ってから押す
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		await saveAndReload(page, saveButton);

		// 保存した値（1）が反映されているか確認する
		await expect(
			page.locator('input[name="vk_blocks_options[margin_size][sm][pc]"]')
		).toHaveValue('1');
	});

	test('Test Load Separate Setting', async ({ page }) => {
		// CSS の分割読み込みオプションを ON にする。
		// click() だと前回実行時の状態によってトグルされてしまうため、
		// 冪等な check() で常に ON にしてから保存・検証する。
		const loadSeparate = page.locator(
			'input[name="vk_blocks_options[load_separate_option]"]'
		);
		await loadSeparate.check();

		// 保存ボタンを押す。既に ON 済み（前回実行の状態が残存）だと変更が無く
		// Save ボタンが無効のままになるため、有効な場合のみ押下して再読み込みする。
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		if (await saveButton.isEnabled()) {
			await saveAndReload(page, saveButton);
		}

		// 設定が ON（チェック済み）で反映されていることを確認する
		await expect(loadSeparate).toBeChecked();
	});

	test('FAQ Block Setting', async ({ page }) => {
		// FAQ ブロックのアコーディオン初期状態を open に変更する
		await page.selectOption(
			'select[name="vk_blocks_options[new_faq_accordion]"]',
			'open'
		);

		// 保存ボタンが有効化されるのを待ってから押す（selectOption 後の有効化待ちで flaky を防ぐ）
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		await saveAndReload(page, saveButton);

		// 保存した値（open）が反映されているか確認する
		await expect(
			page.locator('select[name="vk_blocks_options[new_faq_accordion]"]')
		).toHaveValue('open');
	});

	test('Custom Format Setting', async ({ page }) => {
		// カスタムフォーマットのタイトルを入力する
		// React の制御コンポーネントなので fill() ではなくキー入力で onChange を発火させる
		// 前回実行時の値が DB に残っている可能性があるので一度クリアしてから入力する
		const formatTitle = page.locator('#vk_blocks_custom_format_0_title');
		await formatTitle.click();
		await formatTitle.fill('');
		await formatTitle.pressSequentially('Test Custom Format');

		// 保存ボタンが有効化されるのを待ってから押す
		const saveButton = page.getByRole('button', { name: 'Save setting' });
		await expect(saveButton).toBeEnabled();
		await saveAndReload(page, saveButton);

		// 保存したカスタムフォーマットのタイトルが反映されているか確認する
		// 入力時と同じロケータ（formatTitle）で検証して対象 DOM を一致させる。
		await expect(formatTitle).toHaveValue('Test Custom Format');
	});
});
